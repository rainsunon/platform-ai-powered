package com.modernledger.ratelimit;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * In-memory sliding-window rate limiter (exact window log).
 *
 * Each bucket key holds the timestamps of the requests admitted inside the
 * current window; a request is admitted when the pruned count is below the
 * limit. Buckets idle for longer than the widest window are evicted by an
 * opportunistic sweep, so steady-state memory stays bounded by active keys.
 *
 * State is per-JVM: appropriate for a single instance or when a gateway/LB
 * pins session affinity; swap the store for Redis to limit across replicas.
 */
@Service
public class RateLimiterService {

    private static final long SWEEP_INTERVAL = 1_024;

    private final Map<String, Window> buckets = new ConcurrentHashMap<>();
    private final AtomicLong acquisitions = new AtomicLong();
    private final Clock clock;
    private final RateLimitProperties properties;

    public RateLimiterService(RateLimitProperties properties) {
        this(Clock.systemUTC(), properties);
    }

    RateLimiterService(Clock clock, RateLimitProperties properties) {
        this.clock = clock;
        this.properties = properties;
    }

    public record Verdict(boolean allowed, int limit, int remaining, long retryAfterSeconds) {
    }

    public Verdict tryAcquire(String key, int limit, int windowSeconds) {
        long now = clock.millis();
        long windowMillis = windowSeconds * 1_000L;
        Window window = buckets.computeIfAbsent(key, k -> new Window(now));

        boolean allowed;
        int remaining;
        long retryAfterSeconds = 0;
        synchronized (window) {
            prune(window, now, windowMillis);
            if (window.timestamps.size() < limit) {
                window.timestamps.addLast(now);
                window.lastAcquireMillis = now;
                allowed = true;
                remaining = limit - window.timestamps.size();
            } else {
                long oldest = window.timestamps.peekFirst();
                retryAfterSeconds = Math.max(1, (oldest + windowMillis - now + 999) / 1_000);
                allowed = false;
                remaining = 0;
            }
        }

        if (acquisitions.incrementAndGet() % SWEEP_INTERVAL == 0) {
            sweep(now, windowMillis);
        }
        return new Verdict(allowed, limit, remaining, retryAfterSeconds);
    }

    private void prune(Window window, long now, long windowMillis) {
        long cutoff = now - windowMillis;
        while (!window.timestamps.isEmpty() && window.timestamps.peekFirst() <= cutoff) {
            window.timestamps.removeFirst();
        }
    }

    private void sweep(long now, long windowMillis) {
        if (buckets.size() <= properties.getMaxBuckets()) {
            return;
        }
        long idleCutoff = now - Math.max(windowMillis, 60_000L);
        Iterator<Map.Entry<String, Window>> it = buckets.entrySet().iterator();
        while (it.hasNext()) {
            Window window = it.next().getValue();
            synchronized (window) {
                if (window.lastAcquireMillis < idleCutoff) {
                    it.remove();
                }
            }
        }
    }

    private static final class Window {
        private final ArrayDeque<Long> timestamps = new ArrayDeque<>();
        private long lastAcquireMillis;

        private Window(long now) {
            this.lastAcquireMillis = now;
        }
    }
}
