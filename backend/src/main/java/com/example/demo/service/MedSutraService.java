package com.example.demo.service;

import com.example.demo.dto.ExtractedDocumentDTO;
import com.example.demo.model.*;
import com.example.demo.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MimeTypeUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class MedSutraService {

    private final UserRepository userRepository;
    private final MedicalDocumentRepository documentRepository;
    private final MedicalEventRepository eventRepository;
    private final SafetyAlertRepository alertRepository;
    private final DocumentExtractionService extractionService;
    private final SaltNormalizerService saltNormalizer;
    private final ConflictDetectionService conflictService;
    private final ChatClient chatClient;

    public MedSutraService(
            UserRepository userRepository,
            MedicalDocumentRepository documentRepository,
            MedicalEventRepository eventRepository,
            SafetyAlertRepository alertRepository,
            DocumentExtractionService extractionService,
            SaltNormalizerService saltNormalizer,
            ConflictDetectionService conflictService,
            ChatClient.Builder chatClientBuilder) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.eventRepository = eventRepository;
        this.alertRepository = alertRepository;
        this.extractionService = extractionService;
        this.saltNormalizer = saltNormalizer;
        this.conflictService = conflictService;
        this.chatClient = chatClientBuilder.build();
    }

    @Transactional
    public Map<String, Object> processUploadedDocument(UUID patientId, MultipartFile file) throws IOException {
        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> new RuntimeException("Patient not found"));

        // 1. Save file locally under backend/uploads/
        Path uploadDir = Paths.get("uploads");
        Files.createDirectories(uploadDir);
        String storedFileName = UUID.randomUUID() + "_" + file.getOriginalFilename();
        Path filePath = uploadDir.resolve(storedFileName);
        Files.write(filePath, file.getBytes());

        // 2. Call Gemini Vision to extract structured medical entities + bounding boxes
        ByteArrayResource imageResource = new ByteArrayResource(file.getBytes());
        String contentType = file.getContentType() != null ? file.getContentType() : "image/jpeg";
        ExtractedDocumentDTO extracted = extractionService.extractFromImage(
                imageResource, MimeTypeUtils.parseMimeType(contentType));

        // 3. Save Document Metadata
        MedicalDocument doc = MedicalDocument.builder()
                .patient(patient)
                .fileName(file.getOriginalFilename())
                .fileUrl("/uploads/" + storedFileName)
                .documentType(extracted.documentType() != null ? extracted.documentType() : "PRESCRIPTION")
                .build();
        doc = documentRepository.save(doc);

        // 4. Update patient allergies if newly detected
        if (extracted.detectedAllergies() != null && !extracted.detectedAllergies().isEmpty()) {
            for (String allergy : extracted.detectedAllergies()) {
                if (!patient.getKnownAllergies().contains(allergy)) {
                    patient.getKnownAllergies().add(allergy);
                }
            }
            userRepository.save(patient);
        }

        // 5. Parse Date & Save Normalized Medical Events
        LocalDate eventDate = parseDateOrDefault(extracted.documentDate());
        List<MedicalEvent> savedEvents = new ArrayList<>();

        if (extracted.items() != null) {
            for (ExtractedDocumentDTO.ExtractedItem item : extracted.items()) {
                String salt = "MEDICATION".equalsIgnoreCase(item.category())
                        ? saltNormalizer.normalizeToSalt(item.rawName())
                        : null;

                List<Integer> box = item.boundingBox();
                MedicalEvent event = MedicalEvent.builder()
                        .patient(patient)
                        .document(doc)
                        .eventDate(eventDate)
                        .category(item.category())
                        .rawName(item.rawName())
                        .normalizedSalt(salt)
                        .valueOrDosage(item.valueOrDosage())
                        .boxYMin(box != null && box.size() == 4 ? box.get(0) : null)
                        .boxXMin(box != null && box.size() == 4 ? box.get(1) : null)
                        .boxYMax(box != null && box.size() == 4 ? box.get(2) : null)
                        .boxXMax(box != null && box.size() == 4 ? box.get(3) : null)
                        .build();

                savedEvents.add(eventRepository.save(event));
            }
        }

        // 6. Run Deterministic Conflict & Allergy Sentinel
        List<SafetyAlert> newAlerts = conflictService.evaluateNewMedications(patient, savedEvents);

        return Map.of(
                "document", doc,
                "extractedEvents", savedEvents,
                "triggeredAlerts", newAlerts
        );
    }

    public String askMedicalAssistant(UUID patientId, String question, String language) {
        List<MedicalEvent> events = eventRepository.findByPatientIdOrderByEventDateDesc(patientId);

        String recordsContext = events.stream()
                .map(e -> String.format("- [%s] (%s) %s | Salt: %s | Value/Dose: %s | Source Doc: %s | Verified: %s",
                        e.getEventDate(), e.getCategory(), e.getRawName(),
                        e.getNormalizedSalt() != null ? e.getNormalizedSalt() : "N/A",
                        e.getValueOrDosage(),
                        e.getDocument().getFileName(),
                        e.isVerifiedByDoctor() ? "Yes" : "Pending"))
                .collect(Collectors.joining("\n"));

        String systemPrompt = """
                You are MedSutra, a clinical medical history assistant.
                Answer the patient's question in %s using ONLY the verified and extracted medical records below.
                Rules:
                1. Always cite the exact Date and Source Document name for every medical fact you mention.
                2. If the answer is not present in the records, clearly say you do not have that record and advise consulting a doctor.
                3. Never diagnose or prescribe new medication.
                
                Patient Medical Records:
                %s
                """.formatted(language != null ? language : "English", recordsContext);

        return chatClient.prompt()
                .system(systemPrompt)
                .user(question)
                .call()
                .content();
    }

    private LocalDate parseDateOrDefault(String dateStr) {
        try {
            return (dateStr != null && !dateStr.isBlank()) ? LocalDate.parse(dateStr) : LocalDate.now();
        } catch (Exception e) {
            return LocalDate.now();
        }
    }
}
