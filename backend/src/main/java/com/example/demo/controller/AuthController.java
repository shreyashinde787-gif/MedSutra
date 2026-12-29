package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;
    private final SecureRandom random = new SecureRandom();

    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtEncoder jwtEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, Object> body) {
        String fullName = stringVal(body.get("fullName"));
        String email = stringVal(body.get("email")).toLowerCase();
        String password = stringVal(body.get("password"));
        String preferredLanguage = body.containsKey("preferredLanguage")
                ? stringVal(body.get("preferredLanguage")) : "English";

        if (fullName.isBlank() || email.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Full name, email, and password are required."));
        }
        if (userRepository.existsByEmail(email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "An account with this email already exists."));
        }

        boolean isDoctor = email.endsWith("@medsutra.in");
        User user = new User();
        user.setFullName(fullName);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setPreferredLanguage(preferredLanguage);
        user.setRole(isDoctor ? User.Role.DOCTOR : User.Role.PATIENT);

        if (!isDoctor) {
            user.setPatientCode(generateUniquePatientCode());
        }

        if (body.get("knownAllergies") instanceof List<?> list) {
            List<String> allergies = list.stream()
                    .map(Object::toString)
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            user.setKnownAllergies(new ArrayList<>(allergies));
        }

        User saved = userRepository.save(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(saved));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, Object> body) {
        // Accepts either "identifier" or "email" so existing frontend calls keep working
        String identifier = stringVal(body.containsKey("identifier") ? body.get("identifier") : body.get("email"));
        String password = stringVal(body.get("password"));

        if (identifier.isBlank() || password.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email / 5-digit Patient ID and password are required."));
        }

        Optional<User> userOpt = identifier.matches("^\\d{5}$")
                ? userRepository.findByPatientCode(identifier)
                : userRepository.findByEmail(identifier.toLowerCase());

        if (userOpt.isEmpty() || !passwordEncoder.matches(password, userOpt.get().getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid email/Patient ID or password."));
        }

        return ResponseEntity.ok(buildAuthResponse(userOpt.get()));
    }

    private String generateUniquePatientCode() {
        String code;
        do {
            code = String.valueOf(10000 + random.nextInt(90000));
        } while (userRepository.existsByPatientCode(code));
        return code;
    }

    private Map<String, Object> buildAuthResponse(User user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("medsutra")
                .issuedAt(now)
                .expiresAt(now.plus(7, ChronoUnit.DAYS))
                .subject(user.getId().toString())
                .claim("role", user.getRole().name())
                .claim("email", user.getEmail())
                .build();

        String token = jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("token", token);
        resp.put("userId", user.getId().toString());
        resp.put("fullName", user.getFullName());
        resp.put("email", user.getEmail());
        resp.put("role", user.getRole().name());
        resp.put("patientCode", user.getPatientCode()); // null for doctors
        return resp;
    }

    private String stringVal(Object obj) {
        return obj == null ? "" : obj.toString().trim();
    }
}