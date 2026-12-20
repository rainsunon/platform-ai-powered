package com.modernledger.controller;

import com.modernledger.dto.AdminDtos.AlertRulePatch;
import com.modernledger.dto.AdminDtos.AssignMemberRequest;
import com.modernledger.dto.AdminDtos.BatchRightsRequest;
import com.modernledger.dto.AdminDtos.ClientStatusRequest;
import com.modernledger.dto.AdminDtos.MemberRightsPatch;
import com.modernledger.dto.AdminDtos.MemberStatusRequest;
import com.modernledger.dto.AdminDtos.WaitingListCreateRequest;
import com.modernledger.dto.AdminDtos.WaitingListPriorityRequest;
import com.modernledger.dto.AdminDtos.WaitingListStatusRequest;
import com.modernledger.entity.AlertRule;
import com.modernledger.entity.ClientProfile;
import com.modernledger.entity.MemberProfile;
import com.modernledger.entity.WaitingListItem;
import com.modernledger.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Admin Control Center API. Every route requires the ADMIN role
 * (enforced both here and by the security filter chain).
 */
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    // ----- Clients -----

    @GetMapping("/clients")
    public ResponseEntity<List<ClientProfile>> clients() {
        return ResponseEntity.ok(adminService.clients());
    }

    @PatchMapping("/clients/{id}/status")
    public ResponseEntity<ClientProfile> updateClientStatus(@PathVariable UUID id,
                                                            @RequestBody @Valid ClientStatusRequest request) {
        return ResponseEntity.ok(adminService.updateClientStatus(id, request.status()));
    }

    @PatchMapping("/clients/{id}/assign")
    public ResponseEntity<ClientProfile> assignClient(@PathVariable UUID id,
                                                      @RequestBody @Valid AssignMemberRequest request) {
        return ResponseEntity.ok(adminService.assignClientToMember(id, request.memberId()));
    }

    // ----- Members & RBAC rights -----

    @GetMapping("/members")
    public ResponseEntity<List<MemberProfile>> members() {
        return ResponseEntity.ok(adminService.members());
    }

    @PatchMapping("/members/{id}/status")
    public ResponseEntity<MemberProfile> updateMemberStatus(@PathVariable UUID id,
                                                            @RequestBody @Valid MemberStatusRequest request) {
        return ResponseEntity.ok(adminService.updateMemberStatus(id, request.status()));
    }

    @PatchMapping("/members/{id}/rights")
    public ResponseEntity<MemberProfile> updateMemberRights(@PathVariable UUID id,
                                                            @RequestBody @Valid MemberRightsPatch request) {
        return ResponseEntity.ok(adminService.updateMemberRights(id, request));
    }

    @PostMapping("/members/{id}/presets/{preset}")
    public ResponseEntity<MemberProfile> applyPreset(@PathVariable UUID id, @PathVariable String preset) {
        return ResponseEntity.ok(adminService.applyMemberPreset(id, preset));
    }

    @PatchMapping("/members/rights/batch")
    public ResponseEntity<List<MemberProfile>> batchRights(@RequestBody @Valid BatchRightsRequest request) {
        return ResponseEntity.ok(adminService.batchUpdateAllMembersRight(request.rightKey(), request.value()));
    }

    // ----- Alert rules -----

    @GetMapping("/alert-rules")
    public ResponseEntity<List<AlertRule>> alertRules() {
        return ResponseEntity.ok(adminService.alertRules());
    }

    @PatchMapping("/alert-rules/{id}")
    public ResponseEntity<AlertRule> updateAlertRule(@PathVariable UUID id,
                                                     @RequestBody @Valid AlertRulePatch patch) {
        return ResponseEntity.ok(adminService.updateAlertRule(id, patch));
    }

    @PostMapping("/alert-rules/{id}/toggle")
    public ResponseEntity<AlertRule> toggleAlertRule(@PathVariable UUID id) {
        return ResponseEntity.ok(adminService.toggleAlertRule(id));
    }

    // ----- Waiting list -----

    @GetMapping("/waiting-list")
    public ResponseEntity<List<WaitingListItem>> waitingList() {
        return ResponseEntity.ok(adminService.waitingList());
    }

    @PostMapping("/waiting-list")
    public ResponseEntity<WaitingListItem> addToWaitingList(@RequestBody @Valid WaitingListCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminService.addWaitingListItem(request));
    }

    @PatchMapping("/waiting-list/{id}/status")
    public ResponseEntity<WaitingListItem> updateWaitingListStatus(@PathVariable UUID id,
                                                                   @RequestBody @Valid WaitingListStatusRequest request) {
        return ResponseEntity.ok(adminService.updateWaitingListStatus(id, request.status(), request.notes()));
    }

    @PatchMapping("/waiting-list/{id}/priority")
    public ResponseEntity<WaitingListItem> updateWaitingListPriority(@PathVariable UUID id,
                                                                     @RequestBody @Valid WaitingListPriorityRequest request) {
        return ResponseEntity.ok(adminService.updateWaitingListPriority(id, request.priority()));
    }

    @PostMapping("/waiting-list/{id}/notify")
    public ResponseEntity<WaitingListItem> notifyWaitingListClient(@PathVariable UUID id) {
        return ResponseEntity.ok(adminService.notifyWaitingListClient(id));
    }
}
