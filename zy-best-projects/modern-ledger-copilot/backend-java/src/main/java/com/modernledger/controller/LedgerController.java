package com.modernledger.controller;

import com.modernledger.dto.AuthDtos.BalanceSummary;
import com.modernledger.dto.LedgerDtos.CostCenterTotal;
import com.modernledger.dto.LedgerDtos.DoubleEntryRequest;
import com.modernledger.dto.LedgerDtos.PostResult;
import com.modernledger.dto.LedgerDtos.StatusUpdateRequest;
import com.modernledger.entity.LedgerEntry;
import com.modernledger.service.LedgerService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST Controller leveraging Java 25 Virtual Threads for high-performance financial transactions.
 */
@RestController
@RequestMapping("/api/v1/ledger")
@PreAuthorize("isAuthenticated()")
public class LedgerController {

    private final LedgerService ledgerService;

    public LedgerController(LedgerService ledgerService) {
        this.ledgerService = ledgerService;
    }

    @GetMapping("/entries")
    public ResponseEntity<List<LedgerEntry>> getAllEntries() {
        return ResponseEntity.ok(ledgerService.visibleEntries());
    }

    @GetMapping("/entries/{id}")
    public ResponseEntity<LedgerEntry> getEntry(@PathVariable UUID id) {
        return ResponseEntity.ok(ledgerService.getEntry(id));
    }

    @GetMapping("/summary")
    public ResponseEntity<BalanceSummary> summary() {
        return ResponseEntity.ok(ledgerService.balances());
    }

    /**
     * Query ledger using advanced PostgreSQL JSONB containment (@>) with GIN index.
     * Example payload: {"department": "Revenue & Growth"}
     */
    @PostMapping("/query-jsonb")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<List<LedgerEntry>> queryByJsonb(@RequestBody Map<String, Object> criteria) {
        return ResponseEntity.ok(ledgerService.queryJsonb(criteria));
    }

    @GetMapping("/by-department")
    public ResponseEntity<List<LedgerEntry>> getByDepartment(@RequestParam String department) {
        return ResponseEntity.ok(ledgerService.byDepartment(department));
    }

    @GetMapping("/cost-center-total")
    public ResponseEntity<CostCenterTotal> costCenterTotal(@RequestParam String costCenter) {
        return ResponseEntity.ok(new CostCenterTotal(costCenter,
                ledgerService.sumExpensesByCostCenter(costCenter)));
    }

    @GetMapping("/high-value-line-items")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<List<LedgerEntry>> highValueLineItems(
            @RequestParam(defaultValue = "5000") BigDecimal minAmount) {
        return ResponseEntity.ok(ledgerService.highValueLineItems(minAmount));
    }

    /**
     * Enforces the fundamental GAAP mathematical invariant: sum(Debit) == sum(Credit).
     */
    @PostMapping("/entries/double-entry")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<PostResult> postDoubleEntry(@RequestBody @Valid DoubleEntryRequest request) {
        PostResult result = ledgerService.postDoubleEntry(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    @PatchMapping("/entries/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
    public ResponseEntity<LedgerEntry> changeStatus(@PathVariable UUID id,
                                                    @RequestBody @Valid StatusUpdateRequest request) {
        return ResponseEntity.ok(ledgerService.changeStatus(id, request.status()));
    }

    @DeleteMapping("/entries/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> deleteEntry(@PathVariable UUID id) {
        ledgerService.deleteEntry(id);
        return ResponseEntity.ok(Map.of("status", "DELETED", "id", id.toString()));
    }
}
