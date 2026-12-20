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

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "members")
public class MemberProfile {

    public enum MemberStatus { ACTIVE, SUSPENDED, PENDING }

    /**
     * Functional entitlements persisted as a PostgreSQL JSONB document.
     */
    public static class MemberRights {
        private boolean canEditPortfolio;
        private boolean canAddPortfolioItems;
        private boolean canDeletePortfolioItems;
        private boolean canRebalancePortfolio;
        private boolean canManageAssetStatus;
        private boolean canInspectJsonbMetadata;
        private boolean canManageInvoices;
        private boolean canReconcileFeeds;
        private boolean canViewPostgresLab;

        public static MemberRights allGranted() {
            MemberRights r = new MemberRights();
            java.util.Arrays.stream(r.getClass().getDeclaredFields()).forEach(f -> {
                f.setAccessible(true);
                try { f.setBoolean(r, true); } catch (IllegalAccessException ignored) { }
            });
            return r;
        }

        public static MemberRights allRevoked() {
            return new MemberRights();
        }

        public boolean isCanEditPortfolio() { return canEditPortfolio; }
        public void setCanEditPortfolio(boolean v) { this.canEditPortfolio = v; }
        public boolean isCanAddPortfolioItems() { return canAddPortfolioItems; }
        public void setCanAddPortfolioItems(boolean v) { this.canAddPortfolioItems = v; }
        public boolean isCanDeletePortfolioItems() { return canDeletePortfolioItems; }
        public void setCanDeletePortfolioItems(boolean v) { this.canDeletePortfolioItems = v; }
        public boolean isCanRebalancePortfolio() { return canRebalancePortfolio; }
        public void setCanRebalancePortfolio(boolean v) { this.canRebalancePortfolio = v; }
        public boolean isCanManageAssetStatus() { return canManageAssetStatus; }
        public void setCanManageAssetStatus(boolean v) { this.canManageAssetStatus = v; }
        public boolean isCanInspectJsonbMetadata() { return canInspectJsonbMetadata; }
        public void setCanInspectJsonbMetadata(boolean v) { this.canInspectJsonbMetadata = v; }
        public boolean isCanManageInvoices() { return canManageInvoices; }
        public void setCanManageInvoices(boolean v) { this.canManageInvoices = v; }
        public boolean isCanReconcileFeeds() { return canReconcileFeeds; }
        public void setCanReconcileFeeds(boolean v) { this.canReconcileFeeds = v; }
        public boolean isCanViewPostgresLab() { return canViewPostgresLab; }
        public void setCanViewPostgresLab(boolean v) { this.canViewPostgresLab = v; }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "role_title")
    private String roleTitle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private MemberStatus status;

    @Column(name = "assigned_clients_count", nullable = false)
    private int assignedClientsCount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private MemberRights rights = new MemberRights();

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
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getRoleTitle() { return roleTitle; }
    public void setRoleTitle(String roleTitle) { this.roleTitle = roleTitle; }
    public MemberStatus getStatus() { return status; }
    public void setStatus(MemberStatus status) { this.status = status; }
    public int getAssignedClientsCount() { return assignedClientsCount; }
    public void setAssignedClientsCount(int assignedClientsCount) { this.assignedClientsCount = assignedClientsCount; }
    public MemberRights getRights() { return rights; }
    public void setRights(MemberRights rights) { this.rights = rights; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
