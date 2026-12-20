package com.modernledger.controller;

import com.modernledger.dto.AuthDtos.LoginRequest;
import com.modernledger.dto.AuthDtos.RegisterRequest;
import com.modernledger.dto.AuthDtos.TokenResponse;
import com.modernledger.entity.UserEntity;
import com.modernledger.ratelimit.RateLimited;
import com.modernledger.security.AuthPrincipal;
import com.modernledger.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RateLimited(limit = 60, windowSeconds = 60, key = RateLimited.KeyStrategy.USER)
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /**
     * POST /api/v1/auth/token — exchange credentials for a JWT bearer token.
     * Rate limited to blunt credential brute-force attempts.
     */
    @RateLimited(limit = 5, windowSeconds = 60, key = RateLimited.KeyStrategy.IP)
    @PostMapping("/token")
    public ResponseEntity<TokenResponse> token(@RequestBody @Valid LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @RateLimited(limit = 3, windowSeconds = 300, key = RateLimited.KeyStrategy.IP)
    @PostMapping("/register")
    public ResponseEntity<TokenResponse> register(@RequestBody @Valid RegisterRequest request) {
        UserEntity user = authService.register(
                request.username(), request.password(), request.roles(), request.displayName());
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.buildTokenResponse(user));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(@AuthenticationPrincipal AuthPrincipal principal) {
        return ResponseEntity.ok(Map.of(
                "username", principal.username(),
                "roles", principal.roles(),
                "client_id", principal.clientId() == null ? "null" : principal.clientId().toString()
        ));
    }
}
