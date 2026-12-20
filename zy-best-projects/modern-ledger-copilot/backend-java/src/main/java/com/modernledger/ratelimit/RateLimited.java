package com.modernledger.ratelimit;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Applies a sliding-window rate limit to a handler method (or all methods of a
 * controller class when placed at type level; method-level wins over type-level).
 */
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
public @interface RateLimited {

    /**
     * Maximum number of requests allowed inside the window.
     */
    int limit() default 60;

    /**
     * Window length in seconds.
     */
    int windowSeconds() default 60;

    /**
     * Identity the counter is bucketed by.
     */
    KeyStrategy key() default KeyStrategy.USER;

    /**
     * Logical bucket name; defaults to the handler signature when empty.
     */
    String bucket() default "";

    enum KeyStrategy {
        IP,
        USER,
        GLOBAL
    }
}
