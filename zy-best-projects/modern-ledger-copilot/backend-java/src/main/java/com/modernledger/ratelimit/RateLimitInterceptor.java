package com.modernledger.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicLong;

public class RateLimitInterceptor implements HandlerInterceptor {

    private final RateLimiterService rateLimiterService;
    private final RateLimitProperties properties;
    private final AtomicLong rejectedCount = new AtomicLong();

    public RateLimitInterceptor(RateLimiterService rateLimiterService, RateLimitProperties properties) {
        this.rateLimiterService = rateLimiterService;
        this.properties = properties;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws IOException {
        if (!properties.isEnabled() || !(handler instanceof HandlerMethod handlerMethod)) {
            return true;
        }

        RateLimited annotation = handlerMethod.getMethodAnnotation(RateLimited.class);
        if (annotation == null) {
            annotation = handlerMethod.getBeanType().getAnnotation(RateLimited.class);
        }
        if (annotation == null) {
            return true;
        }

        RateLimiterService.Verdict verdict = rateLimiterService.tryAcquire(
                bucketKey(annotation, handlerMethod, request),
                annotation.limit(),
                annotation.windowSeconds());

        response.setHeader("X-RateLimit-Limit", String.valueOf(verdict.limit()));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(verdict.remaining()));
        response.setHeader("X-RateLimit-Policy", annotation.limit() + "/" + annotation.windowSeconds() + "s");

        if (verdict.allowed()) {
            return true;
        }

        rejectedCount.incrementAndGet();
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(verdict.retryAfterSeconds()));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"error\":\"Rate limit exceeded. Retry after "
                + verdict.retryAfterSeconds() + " seconds.\"}");
        return false;
    }

    private String bucketKey(RateLimited annotation, HandlerMethod handlerMethod, HttpServletRequest request) {
        String bucket = annotation.bucket().isBlank()
                ? handlerMethod.getBeanType().getSimpleName() + "#" + handlerMethod.getMethod().getName()
                : annotation.bucket();
        String identity = switch (annotation.key()) {
            case IP -> "ip:" + clientIp(request);
            case USER -> authenticatedNameOrIp(request);
            case GLOBAL -> "all";
        };
        return bucket + ":" + identity;
    }

    private String authenticatedNameOrIp(HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())) {
            return "user:" + authentication.getName();
        }
        return "ip:" + clientIp(request);
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            return comma > 0 ? forwarded.substring(0, comma).trim() : forwarded.trim();
        }
        return request.getRemoteAddr();
    }

    public long getRejectedCount() {
        return rejectedCount.get();
    }
}
