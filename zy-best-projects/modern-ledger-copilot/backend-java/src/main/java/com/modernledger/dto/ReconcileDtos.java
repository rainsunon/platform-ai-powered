package com.modernledger.dto;

import java.math.BigDecimal;
import java.util.UUID;

public final class ReconcileDtos {

    private ReconcileDtos() {}

    public record MatchRequest(UUID bankFeedId, UUID ledgerEntryId) {}

    public record BatchReconcileResponse(
        String status,
        int itemsReconciled,
        BigDecimal clearedAmount,
        String auditLogId
    ) {}
}
