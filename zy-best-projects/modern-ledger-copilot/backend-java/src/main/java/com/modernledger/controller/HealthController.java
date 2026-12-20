package com.modernledger.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {

    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of(
                "status", "healthy",
                "engine", "Java 25 / Spring Boot 4.0.0 (Virtual Threads)",
                "database", "PostgreSQL 17 (JSONB Enabled)"
        ));
    }
}
