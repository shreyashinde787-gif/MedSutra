
package com.example.demo.repository;

import com.example.demo.model.SafetyAlert;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SafetyAlertRepository extends JpaRepository<SafetyAlert, UUID> {
    List<SafetyAlert> findByPatientIdAndResolvedFalseOrderByCreatedAtDesc(UUID patientId);
}