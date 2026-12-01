package com.example.demo.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "medical_events")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MedicalEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private User patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_id", nullable = false)
    private MedicalDocument document;

    private LocalDate eventDate;

    @Column(nullable = false)
    private String category;

    @Column(nullable = false)
    private String rawName;

    private String normalizedSalt;

    private String valueOrDosage;

    private Integer boxYMin;
    private Integer boxXMin;
    private Integer boxYMax;
    private Integer boxXMax;

    @Builder.Default
    private boolean verifiedByDoctor = false;
}
