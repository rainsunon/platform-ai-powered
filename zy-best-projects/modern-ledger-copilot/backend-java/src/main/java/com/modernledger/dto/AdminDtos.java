package com.modernledger.dto;

import com.modernledger.entity.MemberProfile;
import com.modernledger.entity.WaitingListItem;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;

public final class AdminDtos {

    private AdminDtos() {}

    public record ClientStatusRequest(@NotNull com.modernledger.entity.ClientProfile.ClientStatus status) {}

    public record AssignMemberRequest(@NotNull java.util.UUID memberId) {}

    public record MemberStatusRequest(@NotNull MemberProfile.MemberStatus status) {}

    public record MemberRightsPatch(@NotNull Map<String, Boolean> rights) {}

    public record BatchRightsRequest(@NotNull String rightKey, @NotNull boolean value) {}

    public record AlertRulePatch(
        BigDecimal thresholdValue,
        Boolean enabled,
        com.modernledger.entity.AlertRule.AlertSeverity severity,
        Set<com.modernledger.entity.AlertRule.NotificationChannel> notificationChannels
    ) {}

    public record WaitingListCreateRequest(
        @NotBlank String clientName,
        @NotBlank String contactEmail,
        @NotBlank String entityType,
        BigDecimal requestedAllocation,
        @NotNull WaitingListItem.WaitingPriority priority,
        String notes
    ) {}

    public record WaitingListStatusRequest(
        @NotNull WaitingListItem.WaitingStatus status,
        String notes
    ) {}

    public record WaitingListPriorityRequest(@NotNull WaitingListItem.WaitingPriority priority) {}
}
