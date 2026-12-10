package com.example.demo.service;

import org.springframework.stereotype.Component;
import java.util.*;

/** Rule-based checks. The lists are a small demo set and need pharmacist review. */
@Component
public class SafetyEngine {
    public record Med(String name, String salt) {}

    private static final Map<String, String> SYNONYMS = Map.of(
            "acetaminophen", "paracetamol", "amoxycillin", "amoxicillin", "acetylsalicylic acid", "aspirin");
    private static final Map<String, Set<String>> ALLERGY_CLASSES = Map.of(
            "penicillin", Set.of("amoxicillin", "ampicillin", "cloxacillin", "piperacillin"),
            "nsaid", Set.of("ibuprofen", "aspirin", "diclofenac", "naproxen", "aceclofenac"),
            "sulfa", Set.of("sulfamethoxazole"));
    private static final List<Set<String>> INTERACTIONS = List.of(
            Set.of("aspirin", "ibuprofen"), Set.of("aspirin", "warfarin"),
            Set.of("ibuprofen", "warfarin"), Set.of("clopidogrel", "omeprazole"),
            Set.of("sildenafil", "nitroglycerin"), Set.of("spironolactone", "telmisartan"));

    static Set<String> ingredients(String salt) {
        Set<String> out = new LinkedHashSet<>();
        if (salt == null) return out;
        for (String part : salt.toLowerCase(Locale.ROOT).split("\\+")) {
            String s = part.replaceAll("\\d+(\\.\\d+)?\\s*(mg|mcg|g|ml)\\b", "").trim();
            if (!s.isEmpty()) out.add(SYNONYMS.getOrDefault(s, s));
        }
        return out;
    }

    public List<String> check(List<Med> incoming, List<Med> active, List<String> allergies) {
        Set<String> issues = new LinkedHashSet<>();
        List<Med> seen = new ArrayList<>(active);
        for (Med med : incoming) {
            Set<String> mine = ingredients(med.salt());
            if (mine.isEmpty()) issues.add("Cannot verify " + med.name() + ": ingredient unknown");
            for (String allergy : allergies) {
                String a = allergy.trim().toLowerCase(Locale.ROOT);
                if (a.isEmpty()) continue;
                a = SYNONYMS.getOrDefault(a, a);
                for (String i : mine)
                    if (i.contains(a) || ALLERGY_CLASSES.getOrDefault(a, Set.of()).contains(i)
                            || med.name().toLowerCase(Locale.ROOT).contains(a))
                        issues.add("Allergy conflict: " + med.name() + " and " + allergy);
            }
            for (Med other : seen) {
                boolean refill = active.contains(other) && other.name().equalsIgnoreCase(med.name());
                for (String x : ingredients(other.salt()))
                    for (String y : mine) {
                        if (x.equals(y) && !refill)
                            issues.add("Duplicate " + y + ": " + med.name() + " and " + other.name());
                        if (!x.equals(y) && INTERACTIONS.contains(Set.of(x, y)))
                            issues.add("Interaction " + x + " + " + y + ": " + med.name() + " and " + other.name());
                    }
            }
            seen.add(med);
        }
        return new ArrayList<>(issues);
    }
}
