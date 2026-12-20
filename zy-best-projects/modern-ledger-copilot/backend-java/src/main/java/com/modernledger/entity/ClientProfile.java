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
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "clients")
public class ClientProfile {

    public enum ClientStatus { ACTIVE, PENDING_KYC, SUSPENDED, IN_REVIEW, VIP }
    public enum ClientTier { Enterprise, Growth, Institutional }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(name = "contact_email", nullable = false)
    private String contactEmail;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ClientStatus status;

    @Column(name = "assigned_member_id")
    private UUID assignedMemberId;

    @Column(name = "assigned_member_name")
    private String assignedMemberName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ClientTier tier;

    @Column(name = "total_aum", nullable = false, precision = 20, scale = 2)
    private BigDecimal totalAum = BigDecimal.ZERO;

    @Column(name = "kyc_verified", nullable = false)
    private boolean kycVerified;

    @Column(name = "joined_date", nullable = false)
    private LocalDate joinedDate;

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
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContactEmail() { return contactEmail; }
    public void setContactEmail(String contactEmail) { this.contactEmail = contactEmail; }
    public ClientStatus getStatus() { return status; }
    public void setStatus(ClientStatus status) { this.status = status; }
    public UUID getAssignedMemberId() { return assignedMemberId; }
    public void setAssignedMemberId(UUID assignedMemberId) { this.assignedMemberId = assignedMemberId; }
    public String getAssignedMemberName() { return assignedMemberName; }
    public void setAssignedMemberName(String assignedMemberName) { this.assignedMemberName = assignedMemberName; }
    public ClientTier getTier() { return tier; }
    public void setTier(ClientTier tier) { this.tier = tier; }
    public BigDecimal getTotalAum() { return totalAum; }
    public void setTotalAum(BigDecimal totalAum) { this.totalAum = totalAum; }
    public boolean isKycVerified() { return kycVerified; }
    public void setKycVerified(boolean kycVerified) { this.kycVerified = kycVerified; }
    public LocalDate getJoinedDate() { return joinedDate; }
    public void setJoinedDate(LocalDate joinedDate) { this.joinedDate = joinedDate; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
