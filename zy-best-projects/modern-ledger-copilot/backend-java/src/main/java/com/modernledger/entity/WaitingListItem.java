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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "waiting_list")
public class WaitingListItem {

    public enum WaitingPriority { URGENT, HIGH, NORMAL }
    public enum WaitingStatus { PENDING_REVIEW, APPROVED, REJECTED, NOTIFIED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "client_name", nullable = false)
    private String clientName;

    @Column(name = "contact_email", nullable = false)
    private String contactEmail;

    @Column(name = "entity_type", nullable = false)
    private String entityType;

    @Column(name = "requested_allocation", nullable = false, precision = 20, scale = 2)
    private BigDecimal requestedAllocation = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private WaitingPriority priority;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private WaitingStatus status;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Column(columnDefinition = "text")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (submittedAt == null) {
            submittedAt = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String contactEmail) { this.contactEmail = contactEmail; }
    public String getEntityType() { return entityType; }
    public void setEntityType(String entityType) { this.entityType = entityType; }
    public BigDecimal getRequestedAllocation() { return requestedAllocation; }
    public void setRequestedAllocation(BigDecimal requestedAllocation) { this.requestedAllocation = requestedAllocation; }
    public WaitingPriority getPriority() { return priority; }
    public void setPriority(WaitingPriority priority) { this.priority = priority; }
    public WaitingStatus getStatus() { return status; }
    public void setStatus(WaitingStatus status) { this.status = status; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
