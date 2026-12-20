package com.modernledger.security;

import com.modernledger.entity.UserEntity;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;

@Component
public class JwtTokenProvider {

    private final SecretKey key;
    private final long expirationMs;
    private final long refreshExpirationMs;

    public JwtTokenProvider(
            @Value("${ledger.security.jwt.secret}") String secret,
            @Value("${ledger.security.jwt.expiration-ms}") long expirationMs,
            @Value("${ledger.security.jwt.refresh-expiration-ms}") long refreshExpirationMs) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    public String generateAccessToken(UserEntity user) {
        return buildToken(user, user.roleList(), expirationMs);
    }

    public String generateRefreshToken(UserEntity user) {
        return buildToken(user, user.roleList(), refreshExpirationMs);
    }

    private String buildToken(UserEntity user, List<String> roles, long ttlMs) {
        var builder = Jwts.builder()
                .subject(user.getUsername())
                .claim("roles", roles)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + ttlMs))
                .signWith(key);
        if (user.getClientId() != null) {
            builder.claim("client_id", user.getClientId().toString());
        }
        return builder.compact();
    }

    public String getUsernameFromToken(String token) {
        return parseClaims(token).getSubject();
    }

    @SuppressWarnings("unchecked")
    public List<String> getRolesFromToken(String token) {
        Claims claims = parseClaims(token);
        List<?> raw = claims.get("roles", List.class);
        if (raw == null) {
            return List.of();
        }
        return raw.stream().map(String::valueOf).toList();
    }

    public UUID getClientIdFromToken(String token) {
        String raw = parseClaims(token).get("client_id", String.class);
        return raw == null ? null : UUID.fromString(raw);
    }

    public Instant getExpirationFromToken(String token) {
        return parseClaims(token).getExpiration().toInstant();
    }

    public boolean validateToken(String token) {
        try {
            parseClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
