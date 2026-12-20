package com.modernledger.service;

import com.modernledger.security.AuthPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.UUID;

/**
 * Resolves the current principal and applies CLIENT-role data scoping,
 * mirroring the frontend visibility rules: CLIENT principals only see
 * their own records (plus general cash flow), ADMIN and MEMBER see all.
 */
@Service
public class ScopeService {

    public Optional<AuthPrincipal> currentPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public AuthPrincipal requirePrincipal() {
        return currentPrincipal().orElseThrow(() ->
                new IllegalStateException("No authenticated principal in context"));
    }

    public boolean isClientScoped() {
        return currentPrincipal().map(p -> p.hasRole("CLIENT") && !p.hasRole("ADMIN")).orElse(false);
    }

    /**
     * The client scope for the current request; empty means unrestricted (ADMIN/MEMBER).
     */
    public Optional<UUID> clientScope() {
        return isClientScoped()
                ? currentPrincipal().map(AuthPrincipal::clientId).filter(id -> id != null)
                : Optional.empty();
    }
}
