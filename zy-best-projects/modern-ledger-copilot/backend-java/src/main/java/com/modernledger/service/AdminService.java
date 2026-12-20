package com.modernledger.service;

import com.modernledger.dto.AdminDtos.AlertRulePatch;
import com.modernledger.dto.AdminDtos.MemberRightsPatch;
import com.modernledger.dto.AdminDtos.WaitingListCreateRequest;
import com.modernledger.entity.AlertRule;
import com.modernledger.entity.ClientProfile;
import com.modernledger.entity.MemberProfile;
import com.modernledger.entity.WaitingListItem;
import com.modernledger.exception.GlobalExceptionHandler.ResourceNotFoundException;
import com.modernledger.repository.AlertRuleRepository;
import com.modernledger.repository.ClientRepository;
import com.modernledger.repository.MemberRepository;
import com.modernledger.repository.WaitingListRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class AdminService {

    private final ClientRepository clientRepository;
    private final MemberRepository memberRepository;
    private final AlertRuleRepository alertRuleRepository;
    private final WaitingListRepository waitingListRepository;

    public AdminService(ClientRepository clientRepository,
                        MemberRepository memberRepository,
                        AlertRuleRepository alertRuleRepository,
                        WaitingListRepository waitingListRepository) {
        this.clientRepository = clientRepository;
        this.memberRepository = memberRepository;
        this.alertRuleRepository = alertRuleRepository;
        this.waitingListRepository = waitingListRepository;
    }

    // ----- Clients -----

    @Transactional(readOnly = true)
    public List<ClientProfile> clients() {
        return clientRepository.findAllByOrderByNameAsc();
    }

    @Transactional
    public ClientProfile updateClientStatus(UUID clientId, ClientProfile.ClientStatus status) {
        ClientProfile client = clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found: " + clientId));
        client.setStatus(status);
        return clientRepository.save(client);
    }

    @Transactional
    public ClientProfile assignClientToMember(UUID clientId, UUID memberId) {
        ClientProfile client = clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException("Client not found: " + clientId));
        MemberProfile member = memberRepository.findById(memberId)
                .orElseThrow(() -> new ResourceNotFoundException("Member not found: " + memberId));
        client.setAssignedMemberId(member.getId());
        client.setAssignedMemberName(member.getName());
        return clientRepository.save(client);
    }

    // ----- Members & RBAC rights -----

    @Transactional(readOnly = true)
    public List<MemberProfile> members() {
        return memberRepository.findAllByOrderByNameAsc();
    }

    @Transactional
    public MemberProfile updateMemberStatus(UUID memberId, MemberProfile.MemberStatus status) {
        MemberProfile member = getMember(memberId);
        member.setStatus(status);
        return memberRepository.save(member);
    }

    @Transactional
    public MemberProfile updateMemberRights(UUID memberId, MemberRightsPatch patch) {
        MemberProfile member = getMember(memberId);
        MemberProfile.MemberRights rights = member.getRights();
        Map<String, Boolean> updates = patch.rights();

        for (Map.Entry<String, Boolean> entry : updates.entrySet()) {
            applyRight(rights, entry.getKey(), entry.getValue());
        }
        return memberRepository.save(member);
    }

    @Transactional
    public MemberProfile applyMemberPreset(UUID memberId, String presetName) {
        MemberProfile member = getMember(memberId);
        member.setRights(switch (presetName.toUpperCase()) {
            case "PORTFOLIO_MANAGER" -> MemberProfile.MemberRights.allGranted();
            case "TRADING_SPECIALIST" -> rightsSet(
                    "canAddPortfolioItems", "canEditPortfolio", "canRebalancePortfolio",
                    "canManageAssetStatus", "canInspectJsonbMetadata");
            case "OPERATIONS_ANALYST" -> rightsSet(
                    "canInspectJsonbMetadata", "canManageInvoices", "canReconcileFeeds");
            case "RESTRICTED" -> new MemberProfile.MemberRights();
            default -> throw new IllegalArgumentException("Unknown permission template: " + presetName);
        });
        return memberRepository.save(member);
    }

    @Transactional
    public List<MemberProfile> batchUpdateAllMembersRight(String rightKey, boolean value) {
        List<MemberProfile> all = memberRepository.findAll();
        for (MemberProfile member : all) {
            applyRight(member.getRights(), rightKey, value);
        }
        return memberRepository.saveAll(all);
    }

    // ----- Alert rules -----

    @Transactional(readOnly = true)
    public List<AlertRule> alertRules() {
        return alertRuleRepository.findAll();
    }

    @Transactional
    public AlertRule updateAlertRule(UUID id, AlertRulePatch patch) {
        AlertRule rule = alertRuleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Alert rule not found: " + id));
        if (patch.thresholdValue() != null) {
            rule.setThresholdValue(patch.thresholdValue());
        }
        if (patch.enabled() != null) {
            rule.setEnabled(patch.enabled());
        }
        if (patch.severity() != null) {
            rule.setSeverity(patch.severity());
        }
        if (patch.notificationChannels() != null) {
            rule.setNotificationChannels(List.copyOf(patch.notificationChannels()));
        }
        return alertRuleRepository.save(rule);
    }

    @Transactional
    public AlertRule toggleAlertRule(UUID id) {
        AlertRule rule = alertRuleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Alert rule not found: " + id));
        rule.setEnabled(!rule.isEnabled());
        return alertRuleRepository.save(rule);
    }

    // ----- Waiting list -----

    @Transactional(readOnly = true)
    public List<WaitingListItem> waitingList() {
        return waitingListRepository.findAllByOrderBySubmittedAtDesc();
    }

    @Transactional
    public WaitingListItem addWaitingListItem(WaitingListCreateRequest request) {
        WaitingListItem item = new WaitingListItem();
        item.setClientName(request.clientName());
        item.setContactEmail(request.contactEmail());
        item.setEntityType(request.entityType());
        item.setRequestedAllocation(request.requestedAllocation() == null
                ? java.math.BigDecimal.ZERO : request.requestedAllocation());
        item.setPriority(request.priority());
        item.setStatus(WaitingListItem.WaitingStatus.PENDING_REVIEW);
        item.setNotes(request.notes());
        item.setSubmittedAt(Instant.now());
        return waitingListRepository.save(item);
    }

    @Transactional
    public WaitingListItem updateWaitingListStatus(UUID id, WaitingListItem.WaitingStatus status, String notes) {
        WaitingListItem item = waitingListRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Waiting list item not found: " + id));
        item.setStatus(status);
        if (notes != null) {
            item.setNotes(notes);
        }
        return waitingListRepository.save(item);
    }

    @Transactional
    public WaitingListItem updateWaitingListPriority(UUID id, WaitingListItem.WaitingPriority priority) {
        WaitingListItem item = waitingListRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Waiting list item not found: " + id));
        item.setPriority(priority);
        return waitingListRepository.save(item);
    }

    @Transactional
    public WaitingListItem notifyWaitingListClient(UUID id) {
        WaitingListItem item = waitingListRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Waiting list item not found: " + id));
        item.setStatus(WaitingListItem.WaitingStatus.NOTIFIED);
        return waitingListRepository.save(item);
    }

    // ----- Helpers -----

    private MemberProfile getMember(UUID memberId) {
        return memberRepository.findById(memberId)
                .orElseThrow(() -> new ResourceNotFoundException("Member not found: " + memberId));
    }

    private void applyRight(MemberProfile.MemberRights rights, String rightKey, boolean value) {
        String setter = "set" + Character.toUpperCase(rightKey.charAt(0)) + rightKey.substring(1);
        try {
            rights.getClass().getMethod(setter, boolean.class).invoke(rights, value);
        } catch (Exception e) {
            throw new IllegalArgumentException("Unknown member right: " + rightKey);
        }
    }

    private MemberProfile.MemberRights rightsSet(String... grantedKeys) {
        MemberProfile.MemberRights rights = new MemberProfile.MemberRights();
        Set<String> granted = Set.of(grantedKeys);
        for (Field field : MemberProfile.MemberRights.class.getDeclaredFields()) {
            if (field.getType() == boolean.class && granted.contains(field.getName())) {
                field.setAccessible(true);
                try {
                    field.setBoolean(rights, true);
                } catch (IllegalAccessException ignored) {
                }
            }
        }
        return rights;
    }
}
