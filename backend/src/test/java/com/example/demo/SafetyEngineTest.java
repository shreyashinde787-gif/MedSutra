package com.example.demo;

import com.example.demo.service.SafetyEngine;
import com.example.demo.service.SafetyEngine.Med;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class SafetyEngineTest {
    private final SafetyEngine engine = new SafetyEngine();

    @Test void findsParacetamolHiddenInACombination() {
        var issues = engine.check(List.of(new Med("Combiflam", "Ibuprofen + Paracetamol")),
                List.of(new Med("Dolo 650", "Paracetamol")), List.of());
        assertEquals(1, issues.size());
    }

    @Test void handlesPenicillinClassAndIndianSpelling() {
        var issues = engine.check(List.of(new Med("Mox", "Amoxycillin 500mg")), List.of(), List.of("Penicillin"));
        assertEquals(1, issues.size());
    }
}
