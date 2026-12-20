package com.modernledger.security;

import java.util.List;
import java.util.UUID;

/**
 * Authenticated principal carried through the security context.
 * Holds the client scope used by CLIENT-role data filtering.
 */
public record AuthPrincipal(
    String username,
    List<String> roles,
    UUID clientId
) {
    public boolean hasRole(String role) {
        return roles.stream().anyMatch(r -> r.equalsIgnoreCase(role));
    }
}
