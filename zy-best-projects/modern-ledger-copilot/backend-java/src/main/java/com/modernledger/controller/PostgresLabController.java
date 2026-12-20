package com.modernledger.controller;

import com.modernledger.service.LedgerService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * PostgreSQL JSONB Lab API: exposes the advanced JSONB operators
 * (containment @>, ->> extraction, jsonb_array_elements) used by the frontend lab.
 */
@RestController
@RequestMapping("/api/v1/postgres")
@PreAuthorize("hasAnyRole('ADMIN', 'MEMBER')")
public class PostgresLabController {

    private final LedgerService ledgerService;
    private final DataSource dataSource;

    public PostgresLabController(LedgerService ledgerService, DataSource dataSource) {
        this.ledgerService = ledgerService;
        this.dataSource = dataSource;
    }

    @PostMapping("/jsonb-query")
    public ResponseEntity<?> jsonbQuery(@RequestBody Map<String, Object> criteria) {
        return ResponseEntity.ok(ledgerService.queryJsonb(criteria));
    }

    @GetMapping("/cost-center-total")
    public ResponseEntity<Map<String, Object>> costCenterTotal(@RequestParam String costCenter) {
        BigDecimal total = ledgerService.sumExpensesByCostCenter(costCenter);
        return ResponseEntity.ok(Map.of(
                "sql", "SELECT COALESCE(SUM(amount), 0) FROM ledger_entries "
                        + "WHERE entry_type = 'DEBIT' AND metadata->>'cost_center' = :costCenter",
                "cost_center", costCenter,
                "total_expenses", total
        ));
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> stats() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("ledger_entries", ledgerService.visibleEntries().size());
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData meta = connection.getMetaData();
            stats.put("database_product", meta.getDatabaseProductName() + " " + meta.getDatabaseProductVersion());
            try (ResultSet rs = meta.getColumns(null, "public", "ledger_entries", "metadata")) {
                if (rs.next()) {
                    stats.put("metadata_column_type", rs.getString("TYPE_NAME"));
                }
            }
        } catch (Exception e) {
            stats.put("database_error", e.getMessage());
        }
        return ResponseEntity.ok(stats);
    }
}
