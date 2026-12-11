package com.example.demo.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Data
public class ClinicalNote {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private UUID patientId;
    private String type; // VOICE or SUMMARY

    @Column(columnDefinition = "text")
    private String text;

    @Column(columnDefinition = "text")
    private String answer;

    private boolean verified;
    private LocalDateTime createdAt = LocalDateTime.now();
}