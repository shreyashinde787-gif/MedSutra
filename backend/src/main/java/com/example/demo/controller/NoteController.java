package com.example.demo.controller;

import com.example.demo.model.ClinicalNote;
import com.example.demo.repository.ClinicalNoteRepository;
import com.example.demo.repository.SafetyAlertRepository;
import com.example.demo.service.MedSutraService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class NoteController {
    private final ClinicalNoteRepository notes;
    private final SafetyAlertRepository alerts;
    private final MedSutraService ai;

    public NoteController(ClinicalNoteRepository n, SafetyAlertRepository a, MedSutraService s) {
        notes = n;
        alerts = a;
        ai = s;
    }

    @PostMapping("/patients/{pid}/voice-notes")
    public ClinicalNote voice(@PathVariable UUID pid, @RequestBody Map<String, String> body) {
        ClinicalNote n = new ClinicalNote();
        n.setPatientId(pid);
        n.setType("VOICE");
        n.setText(body.get("question"));
        notes.save(n); // record first, so it survives an AI failure

        boolean locked = alerts.findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(pid)
                .stream().anyMatch(a -> "CRITICAL".equalsIgnoreCase(a.getSeverity()));
        n.setAnswer(locked
                ? "A medication conflict needs your doctor's review first."
                : ai.askMedicalAssistant(pid, n.getText(), body.getOrDefault("language", "English")));
        return notes.save(n);
    }

    @GetMapping("/patients/{pid}/notes/{type}")
    public List<ClinicalNote> list(@PathVariable UUID pid, @PathVariable String type) {
        return notes.findByPatientIdAndTypeOrderByCreatedAtDesc(pid, type);
    }

    /** Doctor edits and/or verifies a voice note or summary. */
    @PreAuthorize("hasRole('DOCTOR')")
    @PutMapping("/notes/{id}")
    public ClinicalNote verify(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        ClinicalNote n = notes.findById(id).orElseThrow();
        if (body.containsKey("text")) n.setText(body.get("text"));
        n.setVerified(true);
        return notes.save(n);
    }

    @PostMapping("/patients/{pid}/summary-draft")
    public ClinicalNote draft(@PathVariable UUID pid) {
        ClinicalNote n = new ClinicalNote();
        n.setPatientId(pid);
        n.setType("SUMMARY");
        n.setText(ai.askMedicalAssistant(pid, "Write a concise doctor-ready clinical summary.", "English"));
        return notes.save(n);
    }
}