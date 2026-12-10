package com.example.demo.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public class ExtractedDocumentDTO {

    private String documentType;
    private String eventDate;
    private List<String> precautions = new ArrayList<>();
    private List<ExtractedItem> items = new ArrayList<>();

    public String getDocumentType() { return documentType; }
    public void setDocumentType(String documentType) { this.documentType = documentType; }

    public String getEventDate() { return eventDate; }
    public void setEventDate(String eventDate) { this.eventDate = eventDate; }

    public List<String> getPrecautions() { return precautions; }
    public void setPrecautions(List<String> precautions) { this.precautions = precautions; }

    public List<ExtractedItem> getItems() { return items; }
    public void setItems(List<ExtractedItem> items) { this.items = items; }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class ExtractedItem {
        private String category;       // MEDICATION, LAB_RESULT, DIAGNOSIS, PRECAUTION
        private String rawName;
        private String normalizedSalt;
        private String valueOrDosage;
        private boolean isUnclear;     // true if handwriting/dosage is smudged or ambiguous
        private String unclearReason;  // e.g., "Dosage unit missing" or "Handwriting illegible"

        public String getCategory() { return category; }
        public void setCategory(String category) { this.category = category; }

        public String getRawName() { return rawName; }
        public void setRawName(String rawName) { this.rawName = rawName; }

        public String getNormalizedSalt() { return normalizedSalt; }
        public void setNormalizedSalt(String normalizedSalt) { this.normalizedSalt = normalizedSalt; }

        public String getValueOrDosage() { return valueOrDosage; }
        public void setValueOrDosage(String valueOrDosage) { this.valueOrDosage = valueOrDosage; }

        public boolean isUnclear() { return isUnclear; }
        public void setUnclear(boolean unclear) { isUnclear = unclear; }

        public String getUnclearReason() { return unclearReason; }
        public void setUnclearReason(String unclearReason) { this.unclearReason = unclearReason; }
    }
}