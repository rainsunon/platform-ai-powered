package com.modernledger.dto;

import com.modernledger.entity.LedgerEntry;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.Map;

public final class LedgerDtos {

    private LedgerDtos() {}

    /**
     * Java 25 record DTOs for balanced double-entry posting (GAAP invariant: sum(Debit) == sum(Credit)).
     */
    public record DoubleEntryRequest(
        @NotNull SingleSideEntry debit,
        @NotNull SingleSideEntry credit
    ) {}

    public record SingleSideEntry(
        String entryNumber,
        @NotBlank String accountNumber,
        @NotBlank String accountName,
        @NotNull LedgerEntry.AccountCategory category,
        @NotBlank String description,
        @NotNull @DecimalMin("0.00") BigDecimal amount,
        String currency,
        Map<String, Object> metadata
    ) {}

    public record StatusUpdateRequest(@NotNull LedgerEntry.TransactionStatus status) {}

    public record PostResult(String status, String entryNumber, BigDecimal amount) {}

    public record CostCenterTotal(String costCenter, BigDecimal totalExpenses) {}
}
