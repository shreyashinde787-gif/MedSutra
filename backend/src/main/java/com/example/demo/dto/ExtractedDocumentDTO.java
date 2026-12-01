package com.example.demo.dto;

import java.util.List;

public record ExtractedDocumentDTO(
        String documentType, // PRESCRIPTION, LAB_REPORT, DISCHARGE_SUMMARY
        String documentDate, // Format: YYYY-MM-DD
        List<String> detectedAllergies,
        List<ExtractedItem> items
) {
    public record ExtractedItem(
            String category,          // MEDICATION, LAB_RESULT, DIAGNOSIS
            String rawName,           // e.g., "Tab Dolo 650" or "HbA1c"
            String valueOrDosage,     // e.g., "1-0-1 for 5 days" or "8.2 %"
            List<Integer> boundingBox // [ymin, xmin, ymax, xmax] on 0-1000 scale
    ) {}
}