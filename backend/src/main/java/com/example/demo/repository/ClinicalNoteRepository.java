package com.example.demo.repository;

import com.example.demo.model.ClinicalNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface ClinicalNoteRepository extends JpaRepository<ClinicalNote, UUID> {
    List<ClinicalNote> findByPatientIdAndTypeOrderByCreatedAtDesc(UUID patientId, String type);
}
