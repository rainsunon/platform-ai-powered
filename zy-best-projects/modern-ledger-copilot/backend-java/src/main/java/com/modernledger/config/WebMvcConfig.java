package com.modernledger.config;

import com.modernledger.ratelimit.RateLimitInterceptor;
import com.modernledger.ratelimit.RateLimitProperties;
import com.modernledger.ratelimit.RateLimiterService;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@EnableConfigurationProperties(RateLimitProperties.class)
public class WebMvcConfig implements WebMvcConfigurer {

    private final RateLimiterService rateLimiterService;
    private final RateLimitProperties rateLimitProperties;

    public WebMvcConfig(RateLimiterService rateLimiterService, RateLimitProperties rateLimitProperties) {
        this.rateLimiterService = rateLimiterService;
        this.rateLimitProperties = rateLimitProperties;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new RateLimitInterceptor(rateLimiterService, rateLimitProperties))
                .addPathPatterns("/api/**");
    }
}
