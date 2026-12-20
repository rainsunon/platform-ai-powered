package com.modernledger.controller;

import com.modernledger.entity.PortfolioItem;
import com.modernledger.service.PortfolioService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/portfolio")
@PreAuthorize("isAuthenticated()")
public class PortfolioController {

    private final PortfolioService portfolioService;

    public PortfolioController(PortfolioService portfolioService) {
        this.portfolioService = portfolioService;
    }

    public record RebalanceRequest(@Valid BigDecimal targetPercentage) {}

    @GetMapping
    public ResponseEntity<List<PortfolioItem>> list() {
        return ResponseEntity.ok(portfolioService.visibleItems());
    }

    @GetMapping("/{id}")
    public ResponseEntity<PortfolioItem> get(@PathVariable UUID id) {
        return ResponseEntity.ok(portfolioService.get(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<PortfolioItem> create(@RequestBody @Valid PortfolioItem item) {
        return ResponseEntity.status(HttpStatus.CREATED).body(portfolioService.create(item));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<PortfolioItem> update(@PathVariable UUID id, @RequestBody @Valid PortfolioItem item) {
        return ResponseEntity.ok(portfolioService.update(id, item));
    }

    @PostMapping("/{id}/rebalance")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<PortfolioItem> rebalance(@PathVariable UUID id,
                                                   @RequestBody RebalanceRequest request) {
        return ResponseEntity.ok(portfolioService.rebalance(id, request.targetPercentage()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<Map<String, String>> delete(@PathVariable UUID id) {
        portfolioService.delete(id);
        return ResponseEntity.ok(Map.of("status", "DELETED", "id", id.toString()));
    }
}
