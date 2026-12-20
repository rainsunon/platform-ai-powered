package com.modernledger.ratelimit;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimiterServiceTest {

    private static final class MutableClock extends Clock {
        private Instant instant;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }

        private void advance(Duration duration) {
            instant = instant.plus(duration);
        }
    }

    @Test
    void admitsUpToLimitThenRejects() {
        MutableClock clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
        RateLimiterService service = new RateLimiterService(clock, new RateLimitProperties());

        for (int i = 0; i < 5; i++) {
            RateLimiterService.Verdict verdict = service.tryAcquire("login", 5, 60);
            assertThat(verdict.allowed()).isTrue();
            assertThat(verdict.remaining()).isEqualTo(4 - i);
        }

        RateLimiterService.Verdict rejected = service.tryAcquire("login", 5, 60);
        assertThat(rejected.allowed()).isFalse();
        assertThat(rejected.remaining()).isZero();
        assertThat(rejected.retryAfterSeconds()).isEqualTo(60);
    }

    @Test
    void windowSlidesAndAdmitsAgain() {
        MutableClock clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
        RateLimiterService service = new RateLimiterService(clock, new RateLimitProperties());

        for (int i = 0; i < 3; i++) {
            assertThat(service.tryAcquire("register", 3, 300).allowed()).isTrue();
        }
        assertThat(service.tryAcquire("register", 3, 300).allowed()).isFalse();

        clock.advance(Duration.ofSeconds(301));
        assertThat(service.tryAcquire("register", 3, 300).allowed()).isTrue();
    }

    @Test
    void bucketsAreIndependent() {
        MutableClock clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
        RateLimiterService service = new RateLimiterService(clock, new RateLimitProperties());

        assertThat(service.tryAcquire("token:ip:10.0.0.1", 1, 60).allowed()).isTrue();
        assertThat(service.tryAcquire("token:ip:10.0.0.2", 1, 60).allowed()).isTrue();
        assertThat(service.tryAcquire("token:ip:10.0.0.1", 1, 60).allowed()).isFalse();
    }

    @Test
    void sweepEvictsIdleBucketsWhenCapacityExceeded() {
        MutableClock clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
        RateLimitProperties properties = new RateLimitProperties();
        properties.setMaxBuckets(10);
        RateLimiterService service = new RateLimiterService(clock, properties);

        for (int i = 0; i < 1_024; i++) {
            service.tryAcquire("old:ip:10.0.0." + i, 60, 60);
        }

        clock.advance(Duration.ofMinutes(10));
        RateLimiterService.Verdict verdict = service.tryAcquire("new:ip:10.9.9.9", 60, 60);
        assertThat(verdict.allowed()).isTrue();
    }
}
