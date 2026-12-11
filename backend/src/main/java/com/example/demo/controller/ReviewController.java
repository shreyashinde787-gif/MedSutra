
package com.example.demo.controller;

import com.example.demo.dto.ExtractedDocumentDTO;
import com.example.demo.dto.ExtractedDocumentDTO.ExtractedItem;
import com.example.demo.model.*;
import com.example.demo.repository.*;
import com.example.demo.service.DocumentExtractionService;
import com.example.demo.service.SaltNormalizerService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class ReviewController {
    private final UserRepository users;
    private final MedicalDocumentRepository docs;
    private final MedicalEventRepository events;
    private final SafetyAlertRepository alerts;
    private final DocumentExtractionService extractor;
    private final SaltNormalizerService saltNormalizer;
    private final ObjectMapper json = new ObjectMapper();

    public ReviewController(UserRepository u, MedicalDocumentRepository d, MedicalEventRepository e,
                            SafetyAlertRepository a, DocumentExtractionService x,
                            SaltNormalizerService s) {
        users = u;
        docs = d;
        events = e;
        alerts = a;
        extractor = x;
        saltNormalizer = s;
    }

    @PostMapping("/patients/{patientId}/documents")
    public Map<String, Object> upload(@PathVariable UUID patientId,
                                      @RequestParam("file") MultipartFile file) throws Exception {
        User patient = users.findById(patientId).orElseThrow();
        ExtractedDocumentDTO first = extractor.extractFromDocument(file);
        ExtractedDocumentDTO second = extractor.extractFromDocument(file); // independent re-read

        List<String> unsure = new ArrayList<>(), danger = new ArrayList<>();
        if (meds(first).isEmpty() && meds(second).isEmpty() && "PRESCRIPTION".equalsIgnoreCase(first.getDocumentType())) {
            unsure.add("No medicine could be read");
        }
        if (!meds(first).equals(meds(second))) {
            unsure.add("Two readings of the medicines disagree");
        }

        List<MedicalEvent> history = events.findByPatientIdOrderByEventDateDesc(patientId);
        if (first.getItems() != null) {
            for (ExtractedItem i : first.getItems()) {
                if (!isMed(i)) continue;

                String resolvedSalt = !blank(i.getNormalizedSalt())
                        ? i.getNormalizedSalt()
                        : saltNormalizer.normalizeToSalt(i.getRawName());
                i.setNormalizedSalt(resolvedSalt);

                if (i.isUnclear() || blank(i.getRawName()) || blank(i.getValueOrDosage())
                        || blank(resolvedSalt)) {
                    unsure.add("Confirm: " + Objects.requireNonNullElse(i.getRawName(), "Unreadable entry"));
                    continue;
                }

                String salt = resolvedSalt.toLowerCase();
                if (patient.getKnownAllergies() != null) {
                    for (String a : patient.getKnownAllergies()) {
                        String x = a.trim().toLowerCase();
                        if (!x.isEmpty() && (salt.contains(x) || (x.contains("penicillin") && salt.contains("amoxicillin")))) {
                            danger.add("Allergy: " + i.getRawName() + " vs " + a);
                        }
                    }
                }

                for (MedicalEvent old : history) {
                    if (salt.equalsIgnoreCase(old.getNormalizedSalt())
                            && !old.getRawName().equalsIgnoreCase(i.getRawName())
                            && old.getEventDate() != null
                            && old.getEventDate().isAfter(LocalDate.now().minusDays(30))) {
                        danger.add("Duplicate salt: " + i.getRawName() + " and " + old.getRawName());
                    }
                }
            }
        }

        // Always keep the original image: a doctor cannot verify what they cannot see.
        String stored = UUID.randomUUID() + extension(file.getOriginalFilename());
        Files.createDirectories(Path.of("uploads"));
        Files.write(Path.of("uploads", stored), file.getBytes());

        MedicalDocument doc = new MedicalDocument();
        doc.setPatient(patient);
        doc.setFileName(Objects.requireNonNullElse(file.getOriginalFilename(), "record"));
        doc.setFileUrl("/uploads/" + stored);
        doc.setDocumentType(first.getDocumentType());
        doc.setDraftJson(json.writeValueAsString(first));
        boolean review = !unsure.isEmpty() || !danger.isEmpty();
        doc.setStatus(review ? "NEEDS_REVIEW" : "PENDING");
        docs.save(doc);

        if (review) {
            SafetyAlert alert = new SafetyAlert();
            alert.setPatient(patient);
            alert.setDocumentId(doc.getId());
            alert.setAlertType(danger.isEmpty() ? "NEEDS_DOCTOR_REVIEW" : "MEDICATION_CONFLICT");
            alert.setSeverity(danger.isEmpty() ? "REVIEW" : "CRITICAL");
            List<String> all = new ArrayList<>(danger);
            all.addAll(unsure);
            String msg = String.join(" | ", all);
            alert.setMessage(msg.substring(0, Math.min(msg.length(), 500)));
            alerts.save(alert);
        } else {
            saveEvents(doc, first, false);
        }
        return Map.of("accepted", !review, "documentId", doc.getId());
    }

    /** Doctor sends back the corrected draft; only then does it become part of the record. */
    @PreAuthorize("hasRole('DOCTOR')")
    @PostMapping("/documents/{id}/confirm")
    public void confirm(@PathVariable UUID id, @RequestBody ExtractedDocumentDTO corrected) {
        MedicalDocument doc = docs.findById(id).orElseThrow();
        if (!"NEEDS_REVIEW".equals(doc.getStatus())) {
            throw new IllegalStateException("Not awaiting review");
        }
        saveEvents(doc, corrected, true);
        doc.setStatus("VERIFIED");
        docs.save(doc);
        for (SafetyAlert a : alerts.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(doc.getPatient().getId())) {
            if (id.equals(a.getDocumentId())) {
                a.setResolved(true);
                alerts.save(a);
            }
        }
    }

    private void saveEvents(MedicalDocument doc, ExtractedDocumentDTO dto, boolean verified) {
        if (dto.getItems() == null) return;
        for (ExtractedItem i : dto.getItems()) {
            if (blank(i.getRawName())) continue;
            MedicalEvent e = new MedicalEvent();
            e.setPatient(doc.getPatient());
            e.setDocument(doc);
            e.setEventDate(LocalDate.now());
            e.setCategory(Objects.requireNonNullElse(i.getCategory(), "MEDICATION"));
            e.setRawName(i.getRawName());
            e.setNormalizedSalt(i.getNormalizedSalt());
            e.setValueOrDosage(i.getValueOrDosage());
            e.setVerifiedByDoctor(verified);
            events.save(e);
        }
    }

    private static Set<String> meds(ExtractedDocumentDTO d) {
        if (d.getItems() == null) return Set.of();
        return d.getItems().stream().filter(ReviewController::isMed)
                .map(i -> (i.getRawName() + "|" + i.getValueOrDosage()).toLowerCase().replaceAll("\\s+", ""))
                .collect(Collectors.toSet());
    }

    private static boolean isMed(ExtractedItem i) {
        return "MEDICATION".equalsIgnoreCase(i.getCategory());
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String extension(String n) {
        return n != null && n.matches(".*\\.(?i)(png|jpe?g|webp|pdf)$") ? n.substring(n.lastIndexOf('.')) : ".bin";
    }
}