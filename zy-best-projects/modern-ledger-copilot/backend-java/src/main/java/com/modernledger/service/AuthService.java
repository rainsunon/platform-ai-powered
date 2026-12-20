package com.modernledger.service;

import com.modernledger.dto.AuthDtos.LoginRequest;
import com.modernledger.dto.AuthDtos.TokenResponse;
import com.modernledger.dto.AuthDtos.UserInfo;
import com.modernledger.entity.UserEntity;
import com.modernledger.repository.UserRepository;
import com.modernledger.security.CustomUserDetailsService;
import com.modernledger.security.JwtTokenProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

@Service
public class AuthService {

    private static final Set<String> ALLOWED_ROLES = Set.of(
            UserEntity.ROLE_ADMIN, UserEntity.ROLE_MEMBER, UserEntity.ROLE_CLIENT);

    private final UserRepository userRepository;
    private final CustomUserDetailsService userDetailsService;
    private final JwtTokenProvider jwtTokenProvider;
    private final PasswordEncoder passwordEncoder;

    public AuthService(UserRepository userRepository,
                       CustomUserDetailsService userDetailsService,
                       JwtTokenProvider jwtTokenProvider,
                       PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.userDetailsService = userDetailsService;
        this.jwtTokenProvider = jwtTokenProvider;
        this.passwordEncoder = passwordEncoder;
    }

    public TokenResponse login(LoginRequest request) {
        UserEntity user = userRepository.findByUsername(request.username())
                .orElseThrow(() -> new BadCredentialsException("Invalid username or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid username or password");
        }

        return buildTokenResponse(user);
    }

    public UserEntity register(String username, String rawPassword, List<String> roles, String displayName) {
        if (userRepository.existsByUsername(username)) {
            throw new IllegalArgumentException("Username already registered: " + username);
        }
        List<String> safeRoles = roles == null || roles.isEmpty()
                ? List.of(UserEntity.ROLE_CLIENT)
                : roles;
        for (String role : safeRoles) {
            if (!ALLOWED_ROLES.contains(role.toUpperCase())) {
                throw new IllegalArgumentException("Unsupported role: " + role);
            }
        }

        UserEntity user = new UserEntity();
        user.setUsername(username);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setDisplayName(displayName);
        user.setRoles(String.join(",", safeRoles.stream().map(String::toUpperCase).toList()));
        return userRepository.save(user);
    }

    public TokenResponse buildTokenResponse(UserEntity user) {
        String accessToken = jwtTokenProvider.generateAccessToken(user);
        String refreshToken = jwtTokenProvider.generateRefreshToken(user);
        long expiresIn = jwtTokenProvider.getExpirationFromToken(accessToken).getEpochSecond()
                - java.time.Instant.now().getEpochSecond();
        return new TokenResponse(
                accessToken,
                refreshToken,
                "Bearer",
                expiresIn,
                new UserInfo(user.getUsername(), user.getDisplayName(), user.roleList())
        );
    }

    public UserEntity loadByUsername(String username) {
        return userDetailsService.loadUserEntity(username);
    }
}
