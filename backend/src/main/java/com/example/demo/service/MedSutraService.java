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
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class MedSutraService {

    @Value("${GEMINI_API_KEY:}")
    private String geminiApiKey;

    private final UserRepository userRepository;
    private final MedicalDocumentRepository documentRepository;
    private final MedicalEventRepository eventRepository;
    private final SafetyAlertRepository alertRepository;
    private final DocumentExtractionService extractionService;
    private final SafetyEngine safety;
    private final SaltNormalizerService normalizer;

    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public MedSutraService(
            UserRepository userRepository,
            MedicalDocumentRepository documentRepository,
            MedicalEventRepository eventRepository,
            SafetyAlertRepository alertRepository,
            DocumentExtractionService extractionService,
            SafetyEngine safety,
            SaltNormalizerService normalizer) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.eventRepository = eventRepository;
        this.alertRepository = alertRepository;
        this.extractionService = extractionService;
        this.safety = safety;
        this.normalizer = normalizer;
    }

    private String saltFor(ExtractedDocumentDTO.ExtractedItem i) {
        String raw = i.getRawName().trim();
        String known = normalizer.normalizeToSalt(raw);
        return known.equals(raw) ? i.getNormalizedSalt() : known;
    }

    public Map<String, Object> processUploadedDocument(UUID patientId, MultipartFile file) throws IOException {
        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> new RuntimeException("Patient not found"));

        ExtractedDocumentDTO extracted = extractionService.extractFromDocument(file);
        String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "Medical_Record";

        // 1. Validate clarity & safety rules BEFORE adding to patient timeline
        List<String> rejectionReasons = new ArrayList<>();
        List<MedicalEvent> existingEvents = eventRepository.findByPatientIdOrderByEventDateDesc(patientId);

        if (extracted.getItems() == null || extracted.getItems().isEmpty()) {
            rejectionReasons.add("No readable medicines or clinical details could be extracted from " + originalName + ".");
        } else {
            for (ExtractedDocumentDTO.ExtractedItem item : extracted.getItems()) {
                String rawName = item.getRawName() != null ? item.getRawName().trim() : "";
                String category = item.getCategory() != null ? item.getCategory().toUpperCase() : "MEDICATION";
                String dosage = item.getValueOrDosage() != null ? item.getValueOrDosage().trim() : "";

                // Check 1: Illegible name or missing/unclear dosage
                if (item.isUnclear() || rawName.isBlank() || ("MEDICATION".equals(category) && dosage.isBlank())) {
                    String reason = item.getUnclearReason() != null && !item.getUnclearReason().isBlank()
                            ? item.getUnclearReason()
                            : "Illegible medicine name or missing dosage";
                    rejectionReasons.add("Unclear entry (" + (rawName.isBlank() ? "Unreadable text" : rawName) + "): " + reason);
                }
            }

            // SafetyEngine checks (allergies, duplicate salts, drug interactions)
            var incoming = extracted.getItems().stream()
                    .filter(i -> !i.isUnclear() && i.getRawName() != null && !i.getRawName().isBlank())
                    .filter(i -> i.getCategory() == null || i.getCategory().equalsIgnoreCase("MEDICATION"))
                    .map(i -> new SafetyEngine.Med(i.getRawName().trim(), saltFor(i)))
                    .toList();
            var active = existingEvents.stream()
                    .filter(e -> "MEDICATION".equals(e.getCategory()))
                    .map(e -> new SafetyEngine.Med(e.getRawName(), e.getNormalizedSalt()))
                    .toList();
            rejectionReasons.addAll(safety.check(incoming, active, patient.getKnownAllergies()));
        }

        // 2. GATEKEEPER: If any ambiguity or conflict occurred, reject timeline addition & raise SafetyAlert
        if (!rejectionReasons.isEmpty()) {
            String combinedDetails = String.join(" | ", rejectionReasons);
            String fullAlertMsg = "This is not clear, consult your doctor again. (" + combinedDetails + ")";
            if (fullAlertMsg.length() > 500) {
                fullAlertMsg = fullAlertMsg.substring(0, 497) + "...";
            }

            SafetyAlert alert = new SafetyAlert();
            alert.setPatient(patient);
            alert.setAlertType("PRESCRIPTION_REJECTED");
            alert.setSeverity("CRITICAL");
            alert.setMessage(fullAlertMsg);
            alert.setResolved(false);
            alert.setCreatedAt(LocalDateTime.now());
            alertRepository.save(alert);

            return Map.of(
                    "accepted", false,
                    "message", "This is not clear, consult your doctor again",
                    "reasons", rejectionReasons,
                    "extractedCount", 0,
                    "events", List.of()
            );
        }

        // 3. Passed all checks -> Save document, medicines, and precautions to patient timeline & history
        MedicalDocument doc = new MedicalDocument();
        doc.setPatient(patient);
        doc.setFileName(originalName);
        doc.setFileUrl("/uploads/" + UUID.randomUUID() + "_" + originalName);
        doc.setDocumentType(extracted.getDocumentType() != null ? extracted.getDocumentType() : "PRESCRIPTION");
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

        List<MedicalEvent> newlyCreatedEvents = new ArrayList<>();

        for (ExtractedDocumentDTO.ExtractedItem item : extracted.getItems()) {
            String rawName = item.getRawName().trim();
            String category = item.getCategory() != null ? item.getCategory().toUpperCase() : "MEDICATION";
            String salt = "MEDICATION".equals(category) ? saltFor(item) : item.getNormalizedSalt();

            MedicalEvent event = new MedicalEvent();
            event.setPatient(patient);
            event.setDocument(savedDoc);
            event.setEventDate(parsedDate);
            event.setCategory(category);
            event.setRawName(rawName);
            event.setNormalizedSalt(salt);
            event.setValueOrDosage(item.getValueOrDosage());
            event.setVerifiedByDoctor(false);

            newlyCreatedEvents.add(eventRepository.save(event));
        }

        if (extracted.getPrecautions() != null) {
            for (String precaution : extracted.getPrecautions()) {
                if (precaution == null || precaution.isBlank()) continue;
                MedicalEvent precautionEvent = new MedicalEvent();
                precautionEvent.setPatient(patient);
                precautionEvent.setDocument(savedDoc);
                precautionEvent.setEventDate(parsedDate);
                precautionEvent.setCategory("PRECAUTION");
                precautionEvent.setRawName(precaution.trim());
                precautionEvent.setValueOrDosage("Prescription Precaution");
                precautionEvent.setVerifiedByDoctor(false);

                newlyCreatedEvents.add(eventRepository.save(precautionEvent));
            }
        }

        return Map.of(
                "accepted", true,
                "message", "Document verified for clarity and added to patient timeline.",
                "document", savedDoc,
                "precautions", extracted.getPrecautions() != null ? extracted.getPrecautions() : List.of(),
                "extractedCount", newlyCreatedEvents.size(),
                "events", newlyCreatedEvents
        );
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
        recordContext.append("Clinical Timeline & Precautions:\n");

        if (timeline.isEmpty()) {
            recordContext.append("- No accepted medical documents or timeline entries yet.\n");
        } else {
            for (MedicalEvent ev : timeline) {
                recordContext.append(String.format("- [%s] %s: %s (Salt: %s, Details/Dosage: %s)\n",
                        ev.getEventDate(),
                        ev.getCategory(),
                        ev.getRawName(),
                        ev.getNormalizedSalt() != null ? ev.getNormalizedSalt() : "N/A",
                        ev.getValueOrDosage() != null ? ev.getValueOrDosage() : "N/A"));
            }
        }

        String prompt = "You are MedSutra, a compassionate and accurate clinical record assistant.\n" +
                "Respond strictly in " + language + ".\n" +
                "Include any recorded precautions when explaining medications.\n" +
                "If the user asks about an unclear or rejected prescription, respond: 'This is not clear, consult your doctor again.'\n\n" +
                recordContext + "\n" +
                "User Request: " + question;

        try {
            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt))))
            );
            String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + geminiApiKey;
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            ResponseEntity<String> res = restTemplate.postForEntity(url, new HttpEntity<>(body, headers), String.class);
            JsonNode root = objectMapper.readTree(res.getBody());
            return root.path("candidates").get(0).path("content").path("parts").get(0).path("text").asText();
        } catch (Exception e) {
            return "Unable to generate AI response right now: " + e.getMessage();
        }
    }
}