package com.example.demo.controller;

import com.example.demo.model.User;
import com.example.demo.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    record Register(String fullName, String email, String password, List<String> knownAllergies) {}
    record Login(String email, String password) {}
    record Session(String token, UUID userId, String role, String fullName) {}

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtEncoder jwt;

    public AuthController(UserRepository users, PasswordEncoder passwords, JwtEncoder jwt) {
        this.users = users; this.passwords = passwords; this.jwt = jwt;
    }

    @PostMapping("/register")
    public Session register(@RequestBody Register r) {
        if (r.fullName() == null || r.fullName().isBlank() || r.email() == null || !r.email().contains("@")
                || r.password() == null || r.password().length() < 8 || r.password().length() > 64)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a name, email and 8-64 character password");
        String email = r.email().trim().toLowerCase(Locale.ROOT);
        if (users.findByEmail(email).isPresent())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That email is already registered");
        User u = User.builder().fullName(r.fullName().trim()).email(email)
                .role(User.Role.PATIENT) // never accept a role from the client
                .passwordHash(passwords.encode(r.password()))
                .knownAllergies(r.knownAllergies() == null ? new ArrayList<>() : new ArrayList<>(r.knownAllergies()))
                .build();
        return session(users.save(u));
    }

    @PostMapping("/login")
    public Session login(@RequestBody Login r) {
        return users.findByEmail(String.valueOf(r.email()).trim().toLowerCase(Locale.ROOT))
                .filter(u -> r.password() != null && u.getPasswordHash() != null
                        && passwords.matches(r.password(), u.getPasswordHash()))
                .map(this::session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong email or password"));
    }

    private Session session(User u) {
        var claims = JwtClaimsSet.builder().subject(u.getId().toString())
                .claim("role", u.getRole().name())
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(3600)).build();
        String token = jwt.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new Session(token, u.getId(), u.getRole().name(), u.getFullName());
    }
}
