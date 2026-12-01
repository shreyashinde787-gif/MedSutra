package com.example.demo.service;

import org.springframework.stereotype.Service;
import java.util.Map;

@Service
public class SaltNormalizerService {

    private static final Map<String, String> BRAND_TO_SALT = Map.ofEntries(
            Map.entry("dolo", "Paracetamol"),
            Map.entry("crocin", "Paracetamol"),
            Map.entry("calpol", "Paracetamol"),
            Map.entry("pacimol", "Paracetamol"),
            Map.entry("augmentin", "Amoxicillin + Clavulanic Acid"),
            Map.entry("moxikind", "Amoxicillin + Clavulanic Acid"),
            Map.entry("novamox", "Amoxicillin"),
            Map.entry("azithral", "Azithromycin"),
            Map.entry("azee", "Azithromycin"),
            Map.entry("pan-d", "Pantoprazole + Domperidone"),
            Map.entry("pan 40", "Pantoprazole"),
            Map.entry("pantocid", "Pantoprazole"),
            Map.entry("combiflam", "Ibuprofen + Paracetamol"),
            Map.entry("brufen", "Ibuprofen"),
            Map.entry("ecosprin", "Aspirin"),
            Map.entry("glycomet", "Metformin"),
            Map.entry("telma", "Telmisartan"),
            Map.entry("stamlo", "Amlodipine"),
            Map.entry("atorva", "Atorvastatin"),
            Map.entry("allegra", "Fexofenadine"),
            Map.entry("cetzine", "Cetirizine")
    );

    public String normalizeToSalt(String rawMedicineName) {
        if (rawMedicineName == null || rawMedicineName.isBlank()) {
            return "Unknown";
        }
        String lower = rawMedicineName.toLowerCase();

        for (Map.Entry<String, String> entry : BRAND_TO_SALT.entrySet()) {
            if (lower.contains(entry.getKey())) {
                return entry.getValue();
            }
        }
        return rawMedicineName.trim();
    }
}