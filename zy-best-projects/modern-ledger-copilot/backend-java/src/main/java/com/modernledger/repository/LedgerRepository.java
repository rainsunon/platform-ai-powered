package com.modernledger.repository;

import com.modernledger.entity.LedgerEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Repository
public interface LedgerRepository extends JpaRepository<LedgerEntry, UUID> {

    List<LedgerEntry> findByEntryNumberOrderByTimestampDesc(String entryNumber);

    List<LedgerEntry> findByClientIdOrderByTimestampDesc(UUID clientId);

    Page<LedgerEntry> findAllByOrderByTimestampDesc(Pageable pageable);

    /**
     * Advanced PostgreSQL JSONB Containment Operator: (@>)
     * Uses GIN index ix_ledger_metadata_gin for sub-millisecond lookups.
     */
    @Query(value = """
        SELECT * FROM ledger_entries
        WHERE metadata @> cast(:jsonCriteria AS jsonb)
        ORDER BY timestamp DESC
        """, nativeQuery = true)
    List<LedgerEntry> findByJsonbContainment(@Param("jsonCriteria") String jsonCriteria);

    /**
     * PostgreSQL JSONB Text Extraction Operator (->>)
     * Queries the nested department inside the JSONB structure.
     */
    @Query(value = """
        SELECT * FROM ledger_entries
        WHERE metadata->>'department' = :department
        ORDER BY timestamp DESC
        """, nativeQuery = true)
    List<LedgerEntry> findByDepartmentInJsonb(@Param("department") String department);

    /**
     * PostgreSQL JSONB Aggregation: total expense by cost center in JSONB.
     */
    @Query(value = """
        SELECT COALESCE(SUM(amount), 0) FROM ledger_entries
        WHERE entry_type = 'DEBIT'
          AND metadata->>'cost_center' = :costCenter
        """, nativeQuery = true)
    BigDecimal sumExpensesByCostCenter(@Param("costCenter") String costCenter);

    /**
     * Unnest JSONB Line Items using jsonb_array_elements.
     */
    @Query(value = """
        SELECT e.* FROM ledger_entries e,
        jsonb_array_elements(e.metadata->'line_items') AS line
        WHERE (line->>'total')::numeric >= :minAmount
        ORDER BY e.timestamp DESC
        """, nativeQuery = true)
    List<LedgerEntry> findEntriesWithHighValueLineItems(@Param("minAmount") BigDecimal minAmount);
}
