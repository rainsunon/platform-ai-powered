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
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "alert_rules")
public class AlertRule {

    public enum AlertMetric { DISCREPANCY_THRESHOLD, ANOMALY_CONFIDENCE, OVERDUE_DAYS, WAITING_LIST_QUEUE }
    public enum AlertSeverity { HIGH, MEDIUM, LOW }
    public enum NotificationChannel { EMAIL, SLACK, SMS, IN_APP }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 64)
    private AlertMetric metric;

    @Column(name = "threshold_value", nullable = false, precision = 18, scale = 2)
    private BigDecimal thresholdValue;

    @Column(nullable = false)
    private String unit;

    @Column(nullable = false)
    private boolean enabled = true;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AlertSeverity severity;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "notification_channels", nullable = false, columnDefinition = "jsonb")
    private List<NotificationChannel> notificationChannels;

    @Column(name = "last_triggered")
    private Instant lastTriggered;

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
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public AlertMetric getMetric() { return metric; }
    public void setMetric(AlertMetric metric) { this.metric = metric; }
    public BigDecimal getThresholdValue() { return thresholdValue; }
    public void setThresholdValue(BigDecimal thresholdValue) { this.thresholdValue = thresholdValue; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public AlertSeverity getSeverity() { return severity; }
    public void setSeverity(AlertSeverity severity) { this.severity = severity; }
    public List<NotificationChannel> getNotificationChannels() { return notificationChannels; }
    public void setNotificationChannels(List<NotificationChannel> notificationChannels) { this.notificationChannels = notificationChannels; }
    public Instant getLastTriggered() { return lastTriggered; }
    public void setLastTriggered(Instant lastTriggered) { this.lastTriggered = lastTriggered; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
