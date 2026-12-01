package com.example.demo.repository;

import com.example.demo.model.MedicalEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface MedicalEventRepository extends JpaRepository<MedicalEvent, UUID> {
    List<MedicalEvent> findByPatientIdOrderByEventDateDesc(UUID patientId);
    List<MedicalEvent> findByPatientIdAndCategory(UUID patientId, String category);
}
