package com.example.demo.service;

import com.example.demo.dto.ExtractedDocumentDTO;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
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

    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ExtractedDocumentDTO extractFromDocument(MultipartFile file) throws IOException {
        if (geminiApiKey == null || geminiApiKey.isBlank()) {
            throw new IllegalStateException("GEMINI_API_KEY is not configured.");
        }

        String base64Data = Base64.getEncoder().encodeToString(file.getBytes());
        String mimeType = file.getContentType() != null ? file.getContentType() : "image/jpeg";

        String prompt = """
                You are a strict clinical prescription and medical report parser.
                This is an Indian prescription, possibly handwritten, with English and regional script.
                Dose patterns like 1-0-1 mean morning-afternoon-night. OD/BD/TDS/SOS are frequencies.
                Analyze the uploaded document and return ONLY valid JSON matching this schema:
                {
                  "documentType": "PRESCRIPTION | LAB_REPORT | DISCHARGE_SUMMARY",
                  "eventDate": "YYYY-MM-DD or null",
                  "precautions": ["list of dietary, lifestyle, or medication precautions written on the document"],
                  "items": [
                    {
                      "category": "MEDICATION | LAB_RESULT | DIAGNOSIS",
                      "rawName": "exact written medicine or test name",
                      "normalizedSalt": "active generic chemical salt if medication, else null",
                      "valueOrDosage": "exact dosage, strength, frequency, and duration (or lab value + unit)",
                      "isUnclear": true or false,
                      "unclearReason": "explain why if isUnclear is true, else null"
                    }
                  ]
                }

                CRITICAL SAFETY RULES:
                1. NEVER guess or autocomplete smudged, blurry, cut-off, or illegible handwriting.
                2. If more than one medicine name could match the strokes, set isUnclear=true and list the candidates in unclearReason. Never pick one.
                3. If a medicine name is hard to read, or if a medication's strength/dosage/frequency is missing or ambiguous, set "isUnclear": true and describe the issue in "unclearReason".
                4. Extract all precautions (e.g., "Take after food", "Avoid alcohol", "Do not drive") into the "precautions" array.
                5. Return ONLY raw JSON without markdown code fences.
                """;

        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of(
                        "parts", List.of(
                                Map.of("text", prompt),
                                Map.of("inline_data", Map.of(
                                        "mime_type", mimeType,
                                        "data", base64Data
                                ))
                        )
                ))
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + geminiApiKey;
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);

        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, headers), String.class);
        JsonNode root = objectMapper.readTree(response.getBody());
        String rawText = root.path("candidates").get(0).path("content").path("parts").get(0).path("text").asText();

        String cleanJson = rawText.replaceAll("(?s)```json\\s*", "").replaceAll("(?s)```\\s*", "").trim();
        return objectMapper.readValue(cleanJson, ExtractedDocumentDTO.class);
    }
}