package com.example.demo.service;

import com.example.demo.dto.ExtractedDocumentDTO;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.util.MimeType;

@Service
public class DocumentExtractionService {

    private final ChatClient chatClient;

    public DocumentExtractionService(ChatClient.Builder chatClientBuilder) {
        this.chatClient = chatClientBuilder.build();
    }

    public ExtractedDocumentDTO extractFromImage(Resource imageResource, MimeType mimeType) {
        String systemPrompt = """
                You are a clinical medical record extraction assistant.
                Analyze the provided medical document image (prescription, lab report, or discharge summary).
                Extract:
                1. documentType: PRESCRIPTION, LAB_REPORT, or DISCHARGE_SUMMARY.
                2. documentDate: in YYYY-MM-DD format (if missing, return null).
                3. detectedAllergies: any mentioned drug or food allergies.
                4. items: every medication, lab test result, or diagnosis.
                   - category: MEDICATION, LAB_RESULT, or DIAGNOSIS
                   - rawName: exact medicine brand name, lab test name, or condition
                   - valueOrDosage: dosage/frequency for medicines, or numeric value + unit for lab tests
                   - boundingBox: exact [ymin, xmin, ymax, xmax] coordinates normalized to a 0-1000 scale where that item appears in the image.
                Be strictly accurate. Do not guess illegible text.
                """;

        return chatClient.prompt()
                .system(systemPrompt)
                .user(u -> u.text("Extract all structured clinical entities and bounding boxes from this document.")
                        .media(mimeType, imageResource))
                .call()
                .entity(ExtractedDocumentDTO.class);
    }
}