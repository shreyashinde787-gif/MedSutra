package com.example.demo.controller;

import com.example.demo.model.MedicalDocument;
import com.example.demo.model.MedicalEvent;
import com.example.demo.model.SafetyAlert;
import com.example.demo.model.User;
import com.example.demo.repository.MedicalDocumentRepository;
import com.example.demo.repository.MedicalEventRepository;
import com.example.demo.repository.SafetyAlertRepository;
import com.example.demo.repository.UserRepository;
import com.example.demo.service.MedSutraService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class MedSutraController {

    private final UserRepository userRepository;
    private final MedicalDocumentRepository documentRepository;
    private final MedicalEventRepository eventRepository;
    private final SafetyAlertRepository alertRepository;
    private final MedSutraService medSutraService;

    public MedSutraController(
            UserRepository userRepository,
            MedicalDocumentRepository documentRepository,
            MedicalEventRepository eventRepository,
            SafetyAlertRepository alertRepository,
            MedSutraService medSutraService) {
        this.userRepository = userRepository;
        this.documentRepository = documentRepository;
        this.eventRepository = eventRepository;
        this.alertRepository = alertRepository;
        this.medSutraService = medSutraService;
    }

    @GetMapping("/users")
    public ResponseEntity<List<User>> getAllUsers() {
        return ResponseEntity.ok(userRepository.findAll());
    }

    @PostMapping("/users")
    public ResponseEntity<User> createUser(@RequestBody User user) {
        return ResponseEntity.ok(userRepository.save(user));
    }

    @PostMapping("/patients/{patientId}/documents")
    public ResponseEntity<?> uploadDocument(
            @PathVariable UUID patientId,
            @RequestParam("file") MultipartFile file) throws IOException {
        return ResponseEntity.ok(medSutraService.processUploadedDocument(patientId, file));
    }

    @GetMapping("/patients/{patientId}/summary")
    public ResponseEntity<?> getPatientSummary(@PathVariable UUID patientId) {
        User patient = userRepository.findById(patientId)
                .orElseThrow(() -> new RuntimeException("Patient not found"));
        List<MedicalEvent> timeline = eventRepository.findByPatientIdOrderByEventDateDesc(patientId);
        List<SafetyAlert> alerts = alertRepository.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(patientId);
        List<MedicalDocument> docs = documentRepository.findByPatientIdOrderByUploadedAtDesc(patientId);

        return ResponseEntity.ok(Map.of(
                "patient", patient,
                "timeline", timeline,
                "alerts", alerts,
                "documents", docs
        ));
    }

    // Feature 5: Doctor Verify & Confirm
    @PatchMapping("/events/{eventId}/verify")
    public ResponseEntity<MedicalEvent> verifyMedicalEvent(@PathVariable UUID eventId) {
        MedicalEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Event not found"));
        event.setVerifiedByDoctor(true);
        return ResponseEntity.ok(eventRepository.save(event));
    }

    // Feature 5: Doctor Edit & Confirm Extracted Record
    @PutMapping("/events/{eventId}")
    public ResponseEntity<MedicalEvent> updateMedicalEvent(
            @PathVariable UUID eventId,
            @RequestBody Map<String, Object> updates) {
        MedicalEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new RuntimeException("Event not found"));
        if (updates.containsKey("rawName")) event.setRawName((String) updates.get("rawName"));
        if (updates.containsKey("normalizedSalt")) event.setNormalizedSalt((String) updates.get("normalizedSalt"));
        if (updates.containsKey("valueOrDosage")) event.setValueOrDosage((String) updates.get("valueOrDosage"));
        if (updates.containsKey("category")) event.setCategory((String) updates.get("category"));
        if (updates.containsKey("verifiedByDoctor")) {
            event.setVerifiedByDoctor(Boolean.TRUE.equals(updates.get("verifiedByDoctor")));
        }
        return ResponseEntity.ok(eventRepository.save(event));
    }

    @PatchMapping("/alerts/{alertId}/resolve")
    public ResponseEntity<SafetyAlert> resolveSafetyAlert(@PathVariable UUID alertId) {
        SafetyAlert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new RuntimeException("Alert not found"));
        alert.setResolved(true);
        return ResponseEntity.ok(alertRepository.save(alert));
    }

    // Feature 4: AI Doctor-Ready Summary
    @GetMapping("/patients/{patientId}/doctor-summary")
    public ResponseEntity<?> getDoctorReadySummary(@PathVariable UUID patientId) {
        List<SafetyAlert> alerts = alertRepository.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(patientId);
        String prompt = "Generate a structured, doctor-ready clinical summary based on the patient's records. " +
                "Include: 1) Chief Conditions/Diagnoses, 2) Active Medications & Normalized Salts, " +
                "3) Key Lab/Vital Findings, and 4) Items Pending Doctor Confirmation. Keep it concise and clinical.";
        String summaryText = medSutraService.askMedicalAssistant(patientId, prompt, "English");
        return ResponseEntity.ok(Map.of(
                "summary", summaryText,
                "conflictDetected", !alerts.isEmpty(),
                "alerts", alerts
        ));
    }

    // Feature 7: Daily Diet, Energy & Vitamin Suggestions
    @GetMapping("/patients/{patientId}/wellness-plan")
    public ResponseEntity<?> getWellnessPlan(
            @PathVariable UUID patientId,
            @RequestParam(defaultValue = "English") String language) {
        List<SafetyAlert> alerts = alertRepository.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(patientId);
        if (!alerts.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "conflictDetected", true,
                    "plan", "Medication or allergy conflict detected. AI dietary and supplement suggestions are paused. Please consult your doctor immediately."
            ));
        }
        String prompt = "Based on this patient's timeline and recent health conditions, suggest: " +
                "1) Daily Diet & Nutrition Needs, 2) Energy & Fatigue-Recovery Foods, " +
                "3) Key Vitamins & Minerals to discuss with their doctor, and 4) Daily Hydration & Lifestyle Tips. " +
                "Format cleanly with short bullet points.";
        String plan = medSutraService.askMedicalAssistant(patientId, prompt, language);
        return ResponseEntity.ok(Map.of(
                "conflictDetected", false,
                "plan", plan
        ));
    }

    // Features 1, 6 & 8: Multilingual Natural Voice/Text Chat + Strict Conflict Guardrail
    @PostMapping("/patients/{patientId}/chat")
    public ResponseEntity<?> chatWithRecords(
            @PathVariable UUID patientId,
            @RequestBody Map<String, String> payload) {
        List<SafetyAlert> alerts = alertRepository.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(patientId);
        if (!alerts.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "conflictDetected", true,
                    "answer", "⚠️ CONFLICT DETECTED: MedSutra does not provide AI commentary when an active drug or allergy conflict is present. Please consult your doctor immediately."
            ));
        }

        String question = payload.get("question");
        String language = payload.getOrDefault("language", "English");
        String answer = medSutraService.askMedicalAssistant(patientId, question, language);
        return ResponseEntity.ok(Map.of(
                "conflictDetected", false,
                "answer", answer
        ));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<?> handleErrors(Exception ex) {
        String message = ex.getMessage() != null ? ex.getMessage() : "Unexpected server error";
        return ResponseEntity.badRequest().body(Map.of("error", message));
    }
}