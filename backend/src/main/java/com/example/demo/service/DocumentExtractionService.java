package com.example.demo.service;

import com.example.demo.dto.ExtractedDocumentDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.Map;

@Service
public class DocumentExtractionService {

    @Value("${GEMINI_API_KEY:}")
    private String geminiApiKey;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();

    public ExtractedDocumentDTO extractFromDocument(MultipartFile file) throws IOException {
        if (geminiApiKey == null || geminiApiKey.isBlank()) {
            throw new RuntimeException("GEMINI_API_KEY is not set in your backend environment variables.");
        }

        String mimeType = file.getContentType() != null ? file.getContentType() : "image/jpeg";
        String base64Data = Base64.getEncoder().encodeToString(file.getBytes());

        String prompt = """
            You are a clinical medical record extraction assistant.
            Analyze this medical document (prescription, lab report, or discharge summary) and return ONLY valid JSON with no markdown backticks.
            Use this exact schema:
            {
              "documentType": "PRESCRIPTION or LAB_REPORT or DIAGNOSIS",
              "eventDate": "YYYY-MM-DD (use today's date if not visible on document)",
              "items": [
                {
                  "category": "MEDICATION or LAB_RESULT or DIAGNOSIS or VITAL",
                  "rawName": "Exact medicine brand name, test name, or diagnosis",
                  "normalizedSalt": "Generic active chemical salt if medication, else null",
                  "valueOrDosage": "Dosage/frequency (e.g. 500mg twice daily) or lab reading (e.g. 11.2 g/dL)"
                }
              ]
            }
            """;

        Map<String, Object> requestBody = Map.of(
            "contents", List.of(
                Map.of("parts", List.of(
                    Map.of("text", prompt),
                    Map.of("inline_data", Map.of(
                        "mime_type", mimeType,
                        "data", base64Data
                    ))
                ))
            )
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + geminiApiKey;

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        var entity = new HttpEntity<>(requestBody, headers);

        ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
        JsonNode root = objectMapper.readTree(response.getBody());
        String rawText = root.path("candidates").get(0).path("content").path("parts").get(0).path("text").asText();

        String cleanedJson = rawText
                .replaceAll("(?s)```json\\s*", "")
                .replaceAll("(?s)```\\s*", "")
                .trim();

        return objectMapper.readValue(cleanedJson, ExtractedDocumentDTO.class);
    }
}