package com.modernledger.dto;

import java.math.BigDecimal;
import java.util.List;

public final class AuthDtos {

    private AuthDtos() {}

    public record LoginRequest(String username, String password) {}

    public record RegisterRequest(String username, String password, List<String> roles, String displayName) {}

    public record UserInfo(String username, String displayName, List<String> roles) {}

    public record TokenResponse(
        String access_token,
        String refresh_token,
        String token_type,
        long expires_in_seconds,
        UserInfo user
    ) {}

    public record BalanceSummary(
        BigDecimal totalDebits,
        BigDecimal totalCredits,
        boolean isBalanced,
        BigDecimal difference
    ) {}
}
