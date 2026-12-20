package com.modernledger.controller;

import com.modernledger.dto.ReconcileDtos.BatchReconcileResponse;
import com.modernledger.dto.ReconcileDtos.MatchRequest;
import com.modernledger.entity.AiInsight;
import com.modernledger.entity.BankFeedTransaction;
import com.modernledger.service.ReconciliationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/reconcile")
@PreAuthorize("isAuthenticated()")
public class ReconcileController {

    private final ReconciliationService reconciliationService;

    public ReconcileController(ReconciliationService reconciliationService) {
        this.reconciliationService = reconciliationService;
    }

    @GetMapping("/feed")
    public ResponseEntity<List<BankFeedTransaction>> feed() {
        return ResponseEntity.ok(reconciliationService.feed());
    }

    @PostMapping("/match")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<BankFeedTransaction> match(@RequestBody MatchRequest request) {
        return ResponseEntity.ok(reconciliationService.match(request.bankFeedId(), request.ledgerEntryId()));
    }

    /**
     * POST /api/v1/reconcile/batch — commit a full auto-reconciliation batch.
     */
    @PostMapping("/batch")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<BatchReconcileResponse> batch() {
        return ResponseEntity.ok(reconciliationService.batchReconcile());
    }

    @GetMapping("/insights")
    public ResponseEntity<List<AiInsight>> insights() {
        return ResponseEntity.ok(reconciliationService.insights());
    }

    @PatchMapping("/insights/{id}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<AiInsight> resolveInsight(@PathVariable UUID id) {
        return ResponseEntity.ok(reconciliationService.resolveInsight(id));
    }
}
