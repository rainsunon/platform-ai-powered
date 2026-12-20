package com.modernledger.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "bank_feed")
public class BankFeedTransaction {

    public enum FeedType { DEBIT, CREDIT }
    public enum FeedStatus { MATCHED, UNMATCHED, DISCREPANCY, AUTO_RESOLVED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "feed_id", nullable = false, length = 64)
    private String feedId;

    @Column(name = "posted_date")
    private LocalDate postedDate;

    @Column(nullable = false, length = 500)
    private String description;

    @Column(length = 255)
    private String vendor;

    @Column(name = "raw_payer_payee", length = 500)
    private String rawPayerPayee;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 3)
    private String currency;

    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private FeedType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private FeedStatus status;

    @Column(name = "matched_ledger_id")
    private UUID matchedLedgerId;

    @Column(name = "ai_confidence_score", precision = 6, scale = 4)
    private BigDecimal aiConfidenceScore;

    @Column(name = "ai_suggested_category", length = 255)
    private String aiSuggestedCategory;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> metadata;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "raw_payload", columnDefinition = "jsonb")
    private Map<String, Object> rawPayload;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getFeedId() { return feedId; }
    public void setFeedId(String feedId) { this.feedId = feedId; }
    public LocalDate getPostedDate() { return postedDate; }
    public void setPostedDate(LocalDate postedDate) { this.postedDate = postedDate; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getVendor() { return vendor; }
    public void setVendor(String vendor) { this.vendor = vendor; }
    public String getRawPayerPayee() { return rawPayerPayee; }
    public void setRawPayerPayee(String rawPayerPayee) { this.rawPayerPayee = rawPayerPayee; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public FeedType getType() { return type; }
    public void setType(FeedType type) { this.type = type; }
    public FeedStatus getStatus() { return status; }
    public void setStatus(FeedStatus status) { this.status = status; }
    public UUID getMatchedLedgerId() { return matchedLedgerId; }
    public void setMatchedLedgerId(UUID matchedLedgerId) { this.matchedLedgerId = matchedLedgerId; }
    public BigDecimal getAiConfidenceScore() { return aiConfidenceScore; }
    public void setAiConfidenceScore(BigDecimal aiConfidenceScore) { this.aiConfidenceScore = aiConfidenceScore; }
    public String getAiSuggestedCategory() { return aiSuggestedCategory; }
    public void setAiSuggestedCategory(String aiSuggestedCategory) { this.aiSuggestedCategory = aiSuggestedCategory; }
    public Map<String, Object> getMetadata() { return metadata; }
    public void setMetadata(Map<String, Object> metadata) { this.metadata = metadata; }
    public Map<String, Object> getRawPayload() { return rawPayload; }
    public void setRawPayload(Map<String, Object> rawPayload) { this.rawPayload = rawPayload; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
