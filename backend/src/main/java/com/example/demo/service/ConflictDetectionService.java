package com.example.demo.service;

import com.example.demo.model.MedicalEvent;
import com.example.demo.model.SafetyAlert;
import com.example.demo.model.User;
import com.example.demo.repository.MedicalEventRepository;
import com.example.demo.repository.SafetyAlertRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ConflictDetectionService {

    private final MedicalEventRepository eventRepository;
    private final SafetyAlertRepository alertRepository;

    public List<SafetyAlert> evaluateNewMedications(User patient, List<MedicalEvent> newMedications) {
        List<SafetyAlert> triggeredAlerts = new ArrayList<>();

        // Fetch existing medications from the last 30 days
        LocalDate thirtyDaysAgo = LocalDate.now().minusDays(30);
        List<MedicalEvent> recentMeds = eventRepository.findByPatientIdAndCategory(patient.getId(), "MEDICATION")
                .stream()
                .filter(e -> e.getEventDate() == null || !e.getEventDate().isBefore(thirtyDaysAgo))
                .toList();

        for (MedicalEvent newMed : newMedications) {
            if (!"MEDICATION".equalsIgnoreCase(newMed.getCategory())) {
                continue;
            }
            String newSalt = newMed.getNormalizedSalt();
            if (newSalt == null || newSalt.isBlank()) {
                continue;
            }

            // Rule 1: Check against patient's known allergies (e.g., Penicillin -> Amoxicillin clash)
            for (String allergy : patient.getKnownAllergies()) {
                if (isAllergyConflict(allergy, newSalt)) {
                    SafetyAlert alert = SafetyAlert.builder()
                            .patient(patient)
                            .severity("HIGH")
                            .alertType("ALLERGY_CLASH")
                            .message("ALLERGY WARNING: Prescribed '" + newMed.getRawName() + "' (" + newSalt +
                                    ") conflicts with recorded allergy to '" + allergy + "'.")
                            .build();
                    triggeredAlerts.add(alertRepository.save(alert));
                }
            }

            // Rule 2: Check for Duplicate Therapy (same chemical salt prescribed under a different brand)
            for (MedicalEvent existing : recentMeds) {
                if (existing.getId() != null && existing.getId().equals(newMed.getId())) {
                    continue;
                }
                if (existing.getNormalizedSalt() != null &&
                        sharesActiveSalt(existing.getNormalizedSalt(), newSalt)) {
                    SafetyAlert alert = SafetyAlert.builder()
                            .patient(patient)
                            .severity("HIGH")
                            .alertType("DUPLICATE_SALT")
                            .message("DUPLICATE THERAPY: '" + newMed.getRawName() + "' contains " + newSalt +
                                    ", overlapping with recent prescription '" + existing.getRawName() + "'.")
                            .build();
                    triggeredAlerts.add(alertRepository.save(alert));
                }
            }
        }
        return triggeredAlerts;
    }

    private boolean isAllergyConflict(String allergy, String salt) {
        String a = allergy.toLowerCase();
        String s = salt.toLowerCase();
        if (s.contains(a) || a.contains(s)) {
            return true;
        }
        // Cross-reactivity rule: Penicillin allergy vs Amoxicillin
        return a.contains("penicillin") && s.contains("amoxicillin");
    }

    private boolean sharesActiveSalt(String saltA, String saltB) {
        String[] partsA = saltA.toLowerCase().split("\\+");
        String[] partsB = saltB.toLowerCase().split("\\+");
        for (String a : partsA) {
            for (String b : partsB) {
                if (a.trim().equals(b.trim())) {
                    return true;
                }
            }
        }
        return false;
    }
}