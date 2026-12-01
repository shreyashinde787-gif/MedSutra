package com.example.demo.model;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "medical_events")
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

    private boolean verifiedByDoctor = false;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public User getPatient() { return patient; }
    public void setPatient(User patient) { this.patient = patient; }

    public MedicalDocument getDocument() { return document; }
    public void setDocument(MedicalDocument document) { this.document = document; }

    public LocalDate getEventDate() { return eventDate; }
    public void setEventDate(LocalDate eventDate) { this.eventDate = eventDate; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getRawName() { return rawName; }
    public void setRawName(String rawName) { this.rawName = rawName; }

    public String getNormalizedSalt() { return normalizedSalt; }
    public void setNormalizedSalt(String normalizedSalt) { this.normalizedSalt = normalizedSalt; }

    public String getValueOrDosage() { return valueOrDosage; }
    public void setValueOrDosage(String valueOrDosage) { this.valueOrDosage = valueOrDosage; }

    public boolean isVerifiedByDoctor() { return verifiedByDoctor; }
    public void setVerifiedByDoctor(boolean verifiedByDoctor) { this.verifiedByDoctor = verifiedByDoctor; }
}