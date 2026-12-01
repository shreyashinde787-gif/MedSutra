package com.example.demo.service;

import com.example.demo.dto.ExtractedDocumentDTO;
import com.example.demo.model.MedicalDocument;
import com.example.demo.model.MedicalEvent;
import com.example.demo.model.SafetyAlert;
import com.example.demo.model.User;
import com.example.demo.repository.MedicalDocumentRepository;
import com.example.demo.repository.MedicalEventRepository;
import com.example.demo.repository.SafetyAlertRepository;
import com.example.demo.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class MedSutraService {

    @Value("${GEMINI_API_KEY:}")
    private String geminiApiKey;

    private final UserRepository userRepository;
    private final MedicalDocumentRepository documentRepository;
    private final MedicalEventRepository eventRepository;
    private final SafetyAlertRepository alertRepository;
    private final DocumentExtractionService extractionService;

    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final Map<String, String> COMMON_BRAND_SALTS = Map.ofEntries(
            Map.entry("dolo", "Paracetamol"),
            Map.entry("crocin", "Paracetamol"),
            Map.entry("calpol", "Paracetamol"),
            Map.entry("augmentin", "Amoxicillin + Clavulanic Acid"),
            Map.entry("mox", "Amoxicillin"),
            Map.entry("azithral", "Azithromycin"),
            Map.entry("combiflam", "Ibuprofen + Paracetamol"),
            Map.entry("brufen", "Ibuprofen"),
            Map.entry("pan", "Pantoprazole"),
            Map.entry("ecosprin", "Aspirin")
    );

    public MedSutraService(
            UserRepository userRepository,
            MedicalDocumentRepository documentRepository,
            MedicalEventRepository eventRepository,
            SafetyAlertRepository alertRepository,
            DocumentExtractionService extractionService) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.eventRepository = eventRepository;
        this.alertRepository = alertRepository;
        this.extractionService = extractionService;
    }

    public Map<String, Object> processUploadedDocument(UUID patientId, MultipartFile file) throws IOException {
        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> new RuntimeException("Patient not found"));

        ExtractedDocumentDTO extracted = extractionService.extractFromDocument(file);
        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "Medical_Record";

        MedicalDocument doc = new MedicalDocument();
        doc.setPatient(patient);
        doc.setFileName(originalName);
        doc.setFileUrl("/uploads/" + UUID.randomUUID() + "_" + originalName);
        doc.setDocumentType(extracted.getDocumentType() != null ? extracted.getDocumentType() : "RECORD");
        doc.setUploadedAt(LocalDateTime.now());
        MedicalDocument savedDoc = documentRepository.save(doc);

        LocalDate parsedDate = LocalDate.now();
        if (extracted.getEventDate() != null && !extracted.getEventDate().isBlank()) {
            try {
                parsedDate = LocalDate.parse(extracted.getEventDate().trim());
            } catch (Exception ignored) {
                parsedDate = LocalDate.now();
            }
        }

        List<MedicalEvent> existingEvents = eventRepository.findByPatientIdOrderByEventDateDesc(patientId);
        List<MedicalEvent> newlyCreatedEvents = new ArrayList<>();

        if (extracted.getItems() != null) {
            for (ExtractedDocumentDTO.ExtractedItem item : extracted.getItems()) {
                String rawName = item.getRawName() != null ? item.getRawName() : "Clinical Entry";
                String category = item.getCategory() != null ? item.getCategory().toUpperCase() : "MEDICATION";

                String salt = item.getNormalizedSalt();
                if (salt == null || salt.isBlank()) {
                    salt = resolveCommonSalt(rawName);
                }

                MedicalEvent event = new MedicalEvent();
                event.setPatient(patient);
                event.setDocument(savedDoc);
                event.setEventDate(parsedDate);
                event.setCategory(category);
                event.setRawName(rawName);
                event.setNormalizedSalt(salt);
                event.setValueOrDosage(item.getValueOrDosage());
                event.setVerifiedByDoctor(false);

                MedicalEvent savedEvent = eventRepository.save(event);
                newlyCreatedEvents.add(savedEvent);

                runSafetyChecks(patient, savedEvent, existingEvents);
                existingEvents.add(savedEvent);
            }
        }

        return Map.of(
                "document", savedDoc,
                "extractedCount", newlyCreatedEvents.size(),
                "events", newlyCreatedEvents
        );
    }

    private String resolveCommonSalt(String rawName) {
        if (rawName == null) return null;
        String lower = rawName.toLowerCase();
        for (var entry : COMMON_BRAND_SALTS.entrySet()) {
            if (lower.contains(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    private void runSafetyChecks(User patient, MedicalEvent newEvent, List<MedicalEvent> existingEvents) {
        String medName = newEvent.getRawName() != null ? newEvent.getRawName().toLowerCase() : "";
        String saltName = newEvent.getNormalizedSalt() != null ? newEvent.getNormalizedSalt().toLowerCase() : "";

        if (patient.getKnownAllergies() != null) {
            for (String allergy : patient.getKnownAllergies()) {
                if (allergy == null || allergy.isBlank()) continue;
                String a = allergy.trim().toLowerCase();
                boolean penicillinCrossMatch = a.contains("penicillin")
                        && (medName.contains("amoxicillin") || saltName.contains("amoxicillin"));

                if (medName.contains(a) || saltName.contains(a) || penicillinCrossMatch) {
                    SafetyAlert alert = new SafetyAlert();
                    alert.setPatient(patient);
                    alert.setAlertType("ALLERGY_CONFLICT");
                    alert.setSeverity("CRITICAL");
                    alert.setMessage("Allergy conflict: " + newEvent.getRawName() +
                            (newEvent.getNormalizedSalt() != null ? " (" + newEvent.getNormalizedSalt() + ")" : "") +
                            " conflicts with recorded allergy to " + allergy + ".");
                    alert.setResolved(false);
                    alert.setCreatedAt(LocalDateTime.now());
                    alertRepository.save(alert);
                }
            }
        }

        if (!saltName.isBlank()) {
            for (MedicalEvent existing : existingEvents) {
                if (existing.getNormalizedSalt() != null
                        && existing.getNormalizedSalt().equalsIgnoreCase(newEvent.getNormalizedSalt())
                        && !existing.getRawName().equalsIgnoreCase(newEvent.getRawName())) {
                    SafetyAlert alert = new SafetyAlert();
                    alert.setPatient(patient);
                    alert.setAlertType("DUPLICATE_SALT");
                    alert.setSeverity("HIGH");
                    alert.setMessage("Duplicate active ingredient (" + newEvent.getNormalizedSalt() +
                            ") found in both " + existing.getRawName() + " and " + newEvent.getRawName() + ".");
                    alert.setResolved(false);
                    alert.setCreatedAt(LocalDateTime.now());
                    alertRepository.save(alert);
                    break;
                }
            }
        }
    }

    public String askMedicalAssistant(UUID patientId, String question, String language) {
        if (geminiApiKey == null || geminiApiKey.isBlank()) {
            return "GEMINI_API_KEY is missing on the server. Please configure it and restart the backend.";
        }

        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> new RuntimeException("Patient not found"));
        List<MedicalEvent> timeline = eventRepository.findByPatientIdOrderByEventDateDesc(patientId);

        StringBuilder recordContext = new StringBuilder();
        recordContext.append("Patient Name: ").append(patient.getFullName()).append("\n");
        recordContext.append("Known Allergies: ").append(patient.getKnownAllergies()).append("\n");
        recordContext.append("Clinical Timeline Records:\n");

        if (timeline.isEmpty()) {
            recordContext.append("- No medical documents or timeline entries uploaded yet.\n");
        } else {
            for (MedicalEvent ev : timeline) {
                recordContext.append(String.format("- [%s] %s: %s (Salt: %s, Dosage/Value: %s)\n",
                        ev.getEventDate(),
                        ev.getCategory(),
                        ev.getRawName(),
                        ev.getNormalizedSalt() != null ? ev.getNormalizedSalt() : "N/A",
                        ev.getValueOrDosage() != null ? ev.getValueOrDosage() : "N/A"));
            }
        }

        String prompt = "You are MedSutra, a compassionate and accurate clinical record assistant.\n" +
                "Respond strictly in " + language + ".\n" +
                "Use the patient's medical timeline below to answer clearly and concisely.\n\n" +
                recordContext + "\n" +
                "User Request: " + question;

        try {
            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt))))
            );
            String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + geminiApiKey;
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            var entity = new HttpEntity<>(body, headers);
            ResponseEntity<String> res = restTemplate.postForEntity(url, entity, String.class);
            JsonNode root = objectMapper.readTree(res.getBody());
            return root.path("candidates").get(0).path("content").path("parts").get(0).path("text").asText();
        } catch (Exception e) {
            return "Unable to generate AI response right now: " + e.getMessage();
        }
    }
}