package com.example.demo.service;

import com.example.demo.model.MedicalEvent;
import com.example.demo.model.SafetyAlert;
import com.example.demo.model.User;
import com.example.demo.repository.SafetyAlertRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class ConflictDetectionService {

    private final SafetyAlertRepository alertRepository;

    public ConflictDetectionService(SafetyAlertRepository alertRepository) {
        this.alertRepository = alertRepository;
    }

    public void evaluateConflicts(User patient, MedicalEvent newEvent, List<MedicalEvent> existingEvents) {
        String rawName = newEvent.getRawName() != null ? newEvent.getRawName() : "";
        String salt = newEvent.getNormalizedSalt() != null ? newEvent.getNormalizedSalt() : "";

        // 1. Check known allergies
        if (patient.getKnownAllergies() != null) {
            for (String allergy : patient.getKnownAllergies()) {
                if (allergy == null || allergy.isBlank()) continue;
                String a = allergy.trim().toLowerCase();
                boolean penicillinCrossMatch = a.contains("penicillin")
                        && (rawName.toLowerCase().contains("amoxicillin") || salt.toLowerCase().contains("amoxicillin"));

                if (rawName.toLowerCase().contains(a) || salt.toLowerCase().contains(a) || penicillinCrossMatch) {
                    SafetyAlert alert = new SafetyAlert();
                    alert.setPatient(patient);
                    alert.setSeverity("CRITICAL");
                    alert.setAlertType("ALLERGY_CONFLICT");
                    alert.setMessage("Allergy alert: " + rawName + " conflicts with known allergy (" + allergy + ").");
                    alert.setResolved(false);
                    alert.setCreatedAt(LocalDateTime.now());
                    alertRepository.save(alert);
                }
            }
        }

        // 2. Check duplicate active salt
        if (!salt.isBlank()) {
            for (MedicalEvent existing : existingEvents) {
                if (existing.getNormalizedSalt() != null
                        && existing.getNormalizedSalt().equalsIgnoreCase(salt)
                        && !existing.getRawName().equalsIgnoreCase(rawName)) {
                    SafetyAlert alert = new SafetyAlert();
                    alert.setPatient(patient);
                    alert.setSeverity("HIGH");
                    alert.setAlertType("DUPLICATE_SALT");
                    alert.setMessage("Duplicate active salt (" + salt + ") found in " + rawName + " and " + existing.getRawName() + ".");
                    alert.setResolved(false);
                    alert.setCreatedAt(LocalDateTime.now());
                    alertRepository.save(alert);
                }
            }
        }
    }
}