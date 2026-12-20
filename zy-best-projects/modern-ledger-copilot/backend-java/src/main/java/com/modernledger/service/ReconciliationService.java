package com.modernledger.service;

import com.modernledger.dto.ReconcileDtos.BatchReconcileResponse;
import com.modernledger.entity.AiInsight;
import com.modernledger.entity.BankFeedTransaction;
import com.modernledger.exception.GlobalExceptionHandler.ResourceNotFoundException;
import com.modernledger.repository.AiInsightRepository;
import com.modernledger.repository.BankFeedRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
public class ReconciliationService {

    private final BankFeedRepository bankFeedRepository;
    private final AiInsightRepository aiInsightRepository;

    public ReconciliationService(BankFeedRepository bankFeedRepository,
                                 AiInsightRepository aiInsightRepository) {
        this.bankFeedRepository = bankFeedRepository;
        this.aiInsightRepository = aiInsightRepository;
    }

    @Transactional(readOnly = true)
    public List<BankFeedTransaction> feed() {
        return bankFeedRepository.findAllByOrderByPostedDateDesc();
    }

    @Transactional
    public BankFeedTransaction match(UUID bankFeedId, UUID ledgerEntryId) {
        BankFeedTransaction item = bankFeedRepository.findById(bankFeedId)
                .orElseThrow(() -> new ResourceNotFoundException("Bank feed item not found: " + bankFeedId));
        item.setStatus(BankFeedTransaction.FeedStatus.MATCHED);
        item.setMatchedLedgerId(ledgerEntryId);
        return bankFeedRepository.save(item);
    }

    /**
     * Batch auto-reconciliation: clears every unmatched feed item, resolves
     * open RECONCILIATION insights, and emits an audit reference.
     */
    @Transactional
    public BatchReconcileResponse batchReconcile() {
        List<BankFeedTransaction> unmatched =
                bankFeedRepository.findByStatus(BankFeedTransaction.FeedStatus.UNMATCHED);

        BigDecimal clearedAmount = unmatched.stream()
                .map(BankFeedTransaction::getAmount)
                .map(BigDecimal::abs)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        unmatched.forEach(item -> item.setStatus(BankFeedTransaction.FeedStatus.AUTO_RESOLVED));
        bankFeedRepository.saveAll(unmatched);

        List<AiInsight> openInsights =
                aiInsightRepository.findByTypeAndResolvedFalse(AiInsight.InsightType.RECONCILIATION);
        openInsights.forEach(insight -> insight.setResolved(true));
        aiInsightRepository.saveAll(openInsights);

        return new BatchReconcileResponse(
                "RECONCILIATION_COMMITTED",
                unmatched.size(),
                clearedAmount,
                "audit-tx-" + UUID.randomUUID().toString().substring(0, 8)
        );
    }

    @Transactional(readOnly = true)
    public List<AiInsight> insights() {
        return aiInsightRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public AiInsight resolveInsight(UUID id) {
        AiInsight insight = aiInsightRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AI insight not found: " + id));
        insight.setResolved(true);
        return aiInsightRepository.save(insight);
    }
}
