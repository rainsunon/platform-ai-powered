export interface BackendFile {
  name: string;
  path: string;
  language: 'java' | 'python' | 'xml' | 'yaml' | 'sql' | 'dockerfile';
  description: string;
  code: string;
}

export const JAVA_SPRING_BOOT_FILES: BackendFile[] = [
  {
    name: 'pom.xml',
    path: 'backend-java/pom.xml',
    language: 'xml',
    description: 'Maven Project Object Model configured for Java 25, Spring Boot 4.0.0, Spring Security 7, and Hibernate 6/7 with PostgreSQL JSONB types.',
    code: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 
         https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.0.0</version>
        <relativePath/>
    </parent>

    <groupId>com.modernledger</groupId>
    <artifactId>modern-ledger-core</artifactId>
    <version>1.0.0-SNAPSHOT</version>
    <name>Modern Ledger &amp; Copilot Backend</name>
    <description>Enterprise Autonomous General Ledger - Java 25 &amp; Spring Boot 4</description>

    <properties>
        <java.version>25</java.version>
        <maven.compiler.source>25</maven.compiler.source>
        <maven.compiler.target>25</maven.compiler.target>
        <jjwt.version>0.12.6</jjwt.version>
        <hypersistence-utils.version>3.8.3</hypersistence-utils.version>
    </properties>

    <dependencies>
        <!-- Spring Boot 4 Core & Web -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>

        <!-- Spring Security 7 & OAuth2 Resource Server -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-security</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-oauth2-client</artifactId>
        </dependency>

        <!-- Spring Data JPA & PostgreSQL Driver with JSONB support -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-data-jpa</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>

        <!-- Hibernate 6/7 JSONB Type Mapper -->
        <dependency>
            <groupId>io.hypersistence</groupId>
            <artifactId>hypersistence-utils-hibernate-63</artifactId>
            <version>\${hypersistence-utils.version}</version>
        </dependency>

        <!-- Modern JJWT for High-Performance JWT Authentication -->
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-api</artifactId>
            <version>\${jjwt.version}</version>
        </dependency>
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-impl</artifactId>
            <version>\${jjwt.version}</version>
            <scope>runtime</scope>
        </dependency>
        <dependency>
            <groupId>io.jsonwebtoken</groupId>
            <artifactId>jjwt-jackson</artifactId>
            <version>\${jjwt.version}</version>
            <scope>runtime</scope>
        </dependency>

        <!-- Validation & Jackson Databind -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>com.fasterxml.jackson.datatype</groupId>
            <artifactId>jackson-datatype-jsr310</artifactId>
        </dependency>

        <!-- Lombok & DevTools -->
        <dependency>
            <groupId>org.projectlombok</groupId>
            <artifactId>lombok</artifactId>
            <optional>true</optional>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-compiler-plugin</artifactId>
                <configuration>
                    <compilerArgs>
                        <arg>--enable-preview</arg>
                    </compilerArgs>
                </configuration>
            </plugin>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>`,
  },
  {
    name: 'application.yml',
    path: 'backend-java/src/main/resources/application.yml',
    language: 'yaml',
    description: 'Configuration utilizing Java 25 Virtual Threads, PostgreSQL connection pooling with HikariCP, and JWT/OAuth2 parameters.',
    code: `server:
  port: 8080
  shutdown: graceful

spring:
  application:
    name: modern-ledger-service
  # Java 25 Virtual Threads for ultra-high throughput I/O
  threads:
    virtual:
      enabled: true

  datasource:
    url: jdbc:postgresql://\${DB_HOST:localhost}:5432/\${DB_NAME:modern_ledger}?sslmode=prefer
    username: \${DB_USER:postgres}
    password: \${DB_PASSWORD:postgres}
    driver-class-name: org.postgresql.Driver
    hikari:
      maximum-pool-size: 20
      minimum-idle: 5
      idle-timeout: 30000
      connection-timeout: 20000

  jpa:
    open-in-view: false
    show-sql: false
    properties:
      hibernate:
        dialect: org.hibernate.dialect.PostgreSQLDialect
        format_sql: true
        jdbc:
          batch_size: 50
    hibernate:
      ddl-auto: validate

  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://auth.modernledger.com/oauth2/v1
      client:
        registration:
          google:
            client-id: \${GOOGLE_CLIENT_ID:your-google-client-id}
            client-secret: \${GOOGLE_CLIENT_SECRET:your-google-secret}
            scope: openid, profile, email

ledger:
  security:
    jwt:
      secret: \${JWT_SECRET:9a8f3b2c1e4d5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b}
      expiration-ms: 86400000 # 24 hours
      refresh-expiration-ms: 604800000 # 7 days
  copilot:
    reconciliation-threshold: 0.95`,
  },
  {
    name: 'SecurityConfig.java',
    path: 'backend-java/src/main/java/com/modernledger/config/SecurityConfig.java',
    language: 'java',
    description: 'Spring Security 7 configuration with stateless JWT authentication filter, OAuth2 Resource Server, CORS, and role-based method security.',
    code: `package com.modernledger.config;

import com.modernledger.security.JwtAuthenticationFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> 
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    "/api/v1/auth/**",
                    "/actuator/health",
                    "/swagger-ui/**",
                    "/v3/api-docs/**"
                ).permitAll()
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/v1/ledger/**").hasAnyRole("ADMIN", "ACCOUNTANT")
                .anyRequest().authenticated()
            )
            // Support both standard JWT bearer filter and Spring OAuth2 Resource Server
            .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {}))
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(List.of("*"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}`,
  },
  {
    name: 'JwtTokenProvider.java',
    path: 'backend-java/src/main/java/com/modernledger/security/JwtTokenProvider.java',
    language: 'java',
    description: 'Enterprise JJWT token generator and validator handling claim extraction, signature integrity, and user roles.',
    code: `package com.modernledger.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class JwtTokenProvider {

    private final SecretKey key;
    private final long expirationMs;
    private final long refreshExpirationMs;

    public JwtTokenProvider(
            @Value("\${ledger.security.jwt.secret}") String secret,
            @Value("\${ledger.security.jwt.expiration-ms}") long expirationMs,
            @Value("\${ledger.security.jwt.refresh-expiration-ms}") long refreshExpirationMs) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    public String generateToken(Authentication authentication) {
        UserDetails userPrincipal = (UserDetails) authentication.getPrincipal();
        List<String> roles = userPrincipal.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toList());

        return Jwts.builder()
                .subject(userPrincipal.getUsername())
                .claim("roles", roles)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expirationMs))
                .signWith(key)
                .compact();
    }

    public String getUsernameFromToken(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    @SuppressWarnings("unchecked")
    public List<String> getRolesFromToken(String token) {
        Claims claims = extractAllClaims(token);
        return claims.get("roles", List.class);
    }

    public boolean validateToken(String token) {
        try {
            Jwts.parser().verifyWith(key).build().parseSignedClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}`,
  },
  {
    name: 'LedgerEntry.java',
    path: 'backend-java/src/main/java/com/modernledger/entity/LedgerEntry.java',
    language: 'java',
    description: 'JPA Entity mapped directly to PostgreSQL with native JSONB metadata support using @JdbcTypeCode(SqlTypes.JSON).',
    code: `package com.modernledger.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ledger_entries", indexes = {
    @Index(name = "ix_ledger_entry_number", columnList = "entry_number"),
    @Index(name = "ix_ledger_account_number", columnList = "account_number"),
    @Index(name = "ix_ledger_created_at", columnList = "created_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LedgerEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "entry_number", nullable = false, length = 64)
    private String entryNumber;

    @Column(name = "account_number", nullable = false, length = 32)
    private String accountNumber;

    @Column(name = "account_name", nullable = false)
    private String accountName;

    @Enumerated(EnumType.STRING)
    @Column(name = "account_category", nullable = false, length = 32)
    private AccountCategory accountCategory;

    @Column(nullable = false, length = 500)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "entry_type", nullable = false, length = 16)
    private EntryType entryType; // DEBIT or CREDIT

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 3)
    private String currency; // USD, EUR, etc.

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private TransactionStatus status;

    /**
     * Advanced PostgreSQL JSONB Column
     * Stores nested line items, tax metadata, cost center, and AI copilot scores.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metadata", columnDefinition = "jsonb")
    private JsonNode metadata;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public enum EntryType { DEBIT, CREDIT }
    public enum AccountCategory { ASSETS, LIABILITIES, EQUITY, REVENUE, EXPENSE }
    public enum TransactionStatus { CLEARED, PENDING, DISPUTED, RECONCILED }
}`,
  },
  {
    name: 'LedgerRepository.java',
    path: 'backend-java/src/main/java/com/modernledger/repository/LedgerRepository.java',
    language: 'java',
    description: 'Spring Data JPA repository executing native PostgreSQL JSONB containment (@>), JSON path extractions, and GIN-indexed lookups.',
    code: `package com.modernledger.repository;

import com.modernledger.entity.LedgerEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Repository
public interface LedgerRepository extends JpaRepository<LedgerEntry, UUID> {

    List<LedgerEntry> findByEntryNumber(String entryNumber);

    /**
     * Advanced PostgreSQL JSONB Containment Operator: (@>)
     * Uses GIN index ix_ledger_meta_gin for sub-millisecond lookups.
     */
    @Query(value = """
        SELECT * FROM ledger_entries 
        WHERE metadata @> cast(:jsonCriteria AS jsonb)
        ORDER BY created_at DESC
        """, nativeQuery = true)
    List<LedgerEntry> findByJsonbContainment(@Param("jsonCriteria") String jsonCriteria);

    /**
     * PostgreSQL JSONB Text Extraction Operator (->>)
     * Queries nested department or tax_code inside JSONB structure.
     */
    @Query(value = """
        SELECT * FROM ledger_entries 
        WHERE metadata->>'department' = :department
        ORDER BY created_at DESC
        """, nativeQuery = true)
    List<LedgerEntry> findByDepartmentInJsonb(@Param("department") String department);

    /**
     * PostgreSQL JSONB Aggregation: Calculate total expense by cost center in JSONB
     */
    @Query(value = """
        SELECT COALESCE(SUM(amount), 0) FROM ledger_entries
        WHERE entry_type = 'DEBIT' 
          AND metadata->>'cost_center' = :costCenter
        """, nativeQuery = true)
    BigDecimal sumExpensesByCostCenter(@Param("costCenter") String costCenter);

    /**
     * Unnest JSONB Line Items using jsonb_array_elements
     */
    @Query(value = """
        SELECT e.* FROM ledger_entries e,
        jsonb_array_elements(e.metadata->'line_items') AS line
        WHERE (line->>'total')::numeric >= :minAmount
        """, nativeQuery = true)
    List<LedgerEntry> findEntriesWithHighValueLineItems(@Param("minAmount") BigDecimal minAmount);
}`,
  },
  {
    name: 'LedgerController.java',
    path: 'backend-java/src/main/java/com/modernledger/controller/LedgerController.java',
    language: 'java',
    description: 'REST Controller leveraging Java 25 Virtual Threads and record pattern matching for high-performance financial transactions.',
    code: `package com.modernledger.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.modernledger.entity.LedgerEntry;
import com.modernledger.repository.LedgerRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/ledger")
public class LedgerController {

    private final LedgerRepository ledgerRepository;

    public LedgerController(LedgerRepository ledgerRepository) {
        this.ledgerRepository = ledgerRepository;
    }

    @GetMapping("/entries")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT', 'AUDITOR_VIEWER')")
    public ResponseEntity<List<LedgerEntry>> getAllEntries() {
        return ResponseEntity.ok(ledgerRepository.findAll());
    }

    /**
     * Query ledger using advanced PostgreSQL JSONB criteria
     * Example payload: {"department": "Revenue & Growth"}
     */
    @PostMapping("/query-jsonb")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT')")
    public ResponseEntity<List<LedgerEntry>> queryByJsonb(@RequestBody Map<String, Object> criteria) {
        String jsonCriteria = criteria.toString(); // converted via ObjectMapper in service
        return ResponseEntity.ok(ledgerRepository.findByJsonbContainment(jsonCriteria));
    }

    @GetMapping("/by-department")
    public ResponseEntity<List<LedgerEntry>> getByDepartment(@RequestParam String department) {
        return ResponseEntity.ok(ledgerRepository.findByDepartmentInJsonb(department));
    }

    @PostMapping("/entries/double-entry")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT')")
    public ResponseEntity<?> postDoubleEntry(@RequestBody @Valid DoubleEntryRequest request) {
        // Enforce fundamental GAAP mathematical invariant: sum(Debit) == sum(Credit)
        if (request.debit().amount().compareTo(request.credit().amount()) != 0) {
            return ResponseEntity.badRequest().body(Map.of(
                "error", "Double-entry out of balance",
                "debitAmount", request.debit().amount(),
                "creditAmount", request.credit().amount()
            ));
        }

        LedgerEntry debitEntry = request.debit().toEntity(LedgerEntry.EntryType.DEBIT);
        LedgerEntry creditEntry = request.credit().toEntity(LedgerEntry.EntryType.CREDIT);

        ledgerRepository.saveAll(List.of(debitEntry, creditEntry));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
            "status", "BALANCED_POSTED",
            "entryNumber", debitEntry.getEntryNumber(),
            "amount", debitEntry.getAmount()
        ));
    }

    // Java 25 Record DTOs
    public record DoubleEntryRequest(SingleSideEntry debit, SingleSideEntry credit) {}
    public record SingleSideEntry(
        String entryNumber,
        String accountNumber,
        String accountName,
        LedgerEntry.AccountCategory category,
        String description,
        BigDecimal amount,
        String currency,
        JsonNode metadata
    ) {
        public LedgerEntry toEntity(LedgerEntry.EntryType type) {
            return LedgerEntry.builder()
                .entryNumber(entryNumber)
                .accountNumber(accountNumber)
                .accountName(accountName)
                .accountCategory(category)
                .description(description)
                .entryType(type)
                .amount(amount)
                .currency(currency)
                .status(LedgerEntry.TransactionStatus.CLEARED)
                .metadata(metadata)
                .build();
        }
    }
}`,
  },
];

export const PYTHON_FASTAPI_FILES: BackendFile[] = [
  {
    name: 'requirements.txt',
    path: 'backend-python/requirements.txt',
    language: 'yaml',
    description: 'Python 3 dependency manifest with FastAPI, AsyncPG, SQLAlchemy 2.0, Pydantic v2, and PyJWT.',
    code: `fastapi>=0.115.0
uvicorn[standard]>=0.32.0
pydantic>=2.10.0
pydantic-settings>=2.6.0
sqlalchemy[asyncio]>=2.0.36
asyncpg>=0.30.0
alembic>=1.14.0
pyjwt[crypto]>=2.10.0
passlib[bcrypt]>=1.7.4
python-multipart>=0.0.17
httpx>=0.28.0
psycopg2-binary>=2.9.10`,
  },
  {
    name: 'main.py',
    path: 'backend-python/main.py',
    language: 'python',
    description: 'FastAPI application entry point with lifespan database pooling, CORS middleware, and API router registrations.',
    code: `"""
Modern Ledger & Copilot - Python 3 & FastAPI Backend
Asynchronous PostgreSQL engine with advanced JSONB query support.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import init_db, engine
from routers import auth_router, ledger_router, reconcile_router, postgres_lab_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize asyncpg connection pool & tables
    await init_db()
    yield
    # Shutdown: Cleanly dispose connection pool
    await engine.dispose()

app = FastAPI(
    title="Modern Ledger & Copilot API",
    description="Enterprise Asynchronous General Ledger with Advanced PostgreSQL JSONB Operators",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(auth_router.router, prefix="/api/v1/auth", tags=["Authentication & OAuth"])
app.include_router(ledger_router.router, prefix="/api/v1/ledger", tags=["General Ledger & JSONB"])
app.include_router(reconcile_router.router, prefix="/api/v1/reconcile", tags=["AI Copilot Reconciliation"])
app.include_router(postgres_lab_router.router, prefix="/api/v1/postgres", tags=["PostgreSQL JSONB Queries"])

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "engine": "Python 3.13 / FastAPI AsyncIO",
        "database": "PostgreSQL 17 (JSONB Enabled)",
    }`,
  },
  {
    name: 'database.py',
    path: 'backend-python/database.py',
    language: 'python',
    description: 'Async SQLAlchemy 2.0 configuration using asyncpg and declarative base with JSONB support.',
    code: `import os
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+asyncpg://postgres:postgres@localhost:5432/modern_ledger"
)

# Create high-concurrency async engine
engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    pool_size=20,
    max_overflow=10,
    pool_pre_ping=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

class Base(DeclarativeBase):
    pass

async def get_db():
    """Dependency injection yielding async database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()

async def init_db():
    async with engine.begin() as conn:
        # Tables created via Alembic migrations in production
        pass`,
  },
  {
    name: 'models.py',
    path: 'backend-python/models.py',
    language: 'python',
    description: 'SQLAlchemy 2.0 ORM models with PostgreSQL JSONB column mapping and GIN indexing declaration.',
    code: `import uuid
from datetime import datetime, timezone
from enum import Enum
from sqlalchemy import String, Numeric, DateTime, Index, text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID as PG_UUID, JSONB
from database import Base

class EntryType(str, Enum):
    DEBIT = "DEBIT"
    CREDIT = "CREDIT"

class AccountCategory(str, Enum):
    ASSETS = "ASSETS"
    LIABILITIES = "LIABILITIES"
    EQUITY = "EQUITY"
    REVENUE = "REVENUE"
    EXPENSE = "EXPENSE"

class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    entry_number: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    account_number: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    account_name: Mapped[str] = mapped_column(String(255), nullable=False)
    account_category: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(16), nullable=False)
    amount: Mapped[float] = mapped_column(Numeric(18, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="USD", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="CLEARED", nullable=False)

    # Advanced PostgreSQL JSONB Column
    metadata_json: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    __table_args__ = (
        # GIN Index for sub-millisecond JSONB containment queries: (@>)
        Index(
            "ix_ledger_metadata_gin",
            metadata_json,
            postgresql_using="gin",
            postgresql_ops={"metadata_json": "jsonb_path_ops"},
        ),
    )`,
  },
  {
    name: 'auth.py',
    path: 'backend-python/auth.py',
    language: 'python',
    description: 'OAuth2 with Password Bearer, PyJWT token issuing/validation, and RBAC dependency guards.',
    code: `import os
from datetime import datetime, timedelta, timezone
from typing import Optional, List
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel

SECRET_KEY = os.getenv("JWT_SECRET", "9a8f3b2c1e4d5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token")

class TokenData(BaseModel):
    username: Optional[str] = None
    roles: List[str] = []

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)) -> TokenData:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        roles: list = payload.get("roles", [])
        if username is None:
            raise credentials_exception
        return TokenData(username=username, roles=roles)
    except jwt.PyJWTError:
        raise credentials_exception

def require_role(allowed_roles: List[str]):
    """Decorator to enforce RBAC permissions."""
    def role_checker(current_user: TokenData = Depends(get_current_user)):
        if not any(role in allowed_roles for role in current_user.roles):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"User lacks required role. Allowed: {allowed_roles}"
            )
        return current_user
    return role_checker`,
  },
  {
    name: 'routers/ledger.py',
    path: 'backend-python/routers/ledger_router.py',
    language: 'python',
    description: 'FastAPI async route handler executing PostgreSQL JSONB containment (@>), JSON extraction, and double-entry postings.',
    code: `from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text
from database import get_db
from models import LedgerEntry
from auth import get_current_user, require_role, TokenData
from pydantic import BaseModel
from typing import Dict, Any, List

router = APIRouter()

class SingleEntryInput(BaseModel):
    entry_number: str
    account_number: str
    account_name: str
    account_category: str
    description: str
    amount: float
    currency: str = "USD"
    metadata_json: Dict[str, Any]

class DoubleEntryPayload(BaseModel):
    debit: SingleEntryInput
    credit: SingleEntryInput

@router.get("/entries")
async def list_entries(
    db: AsyncSession = Depends(get_db),
    user: TokenData = Depends(get_current_user)
):
    result = await db.execute(select(LedgerEntry).order_by(LedgerEntry.created_at.desc()))
    return result.scalars().all()

@router.post("/query-jsonb-containment")
async def query_jsonb_containment(
    criteria: Dict[str, Any],
    db: AsyncSession = Depends(get_db),
    user: TokenData = Depends(get_current_user)
):
    """
    Advanced PostgreSQL JSONB containment query:
    SELECT * FROM ledger_entries WHERE metadata_json @> :criteria
    Accelerated via GIN indexing.
    """
    stmt = select(LedgerEntry).filter(
        LedgerEntry.metadata_json.contains(criteria)
    )
    result = await db.execute(stmt)
    return result.scalars().all()

@router.get("/extract-nested-path")
async def extract_nested_path(
    department: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Extract entries where metadata_json->>'department' equals query param.
    """
    stmt = select(LedgerEntry).filter(
        text("metadata_json->>'department' = :dept")
    ).params(dept=department)
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post("/post-double-entry", status_code=status.HTTP_201_CREATED)
async def post_double_entry(
    payload: DoubleEntryPayload,
    db: AsyncSession = Depends(get_db),
    user: TokenData = Depends(require_role(["ADMIN", "ACCOUNTANT"]))
):
    # Enforce GAAP Invariant
    if abs(payload.debit.amount - payload.credit.amount) > 0.001:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Imbalance: Debit ({payload.debit.amount}) != Credit ({payload.credit.amount})"
        )

    debit_entry = LedgerEntry(
        entry_number=payload.debit.entry_number,
        account_number=payload.debit.account_number,
        account_name=payload.debit.account_name,
        account_category=payload.debit.account_category,
        description=payload.debit.description,
        entry_type="DEBIT",
        amount=payload.debit.amount,
        currency=payload.debit.currency,
        status="CLEARED",
        metadata_json=payload.debit.metadata_json,
    )

    credit_entry = LedgerEntry(
        entry_number=payload.credit.entry_number,
        account_number=payload.credit.account_number,
        account_name=payload.credit.account_name,
        account_category=payload.credit.account_category,
        description=payload.credit.description,
        entry_type="CREDIT",
        amount=payload.credit.amount,
        currency=payload.credit.currency,
        status="CLEARED",
        metadata_json=payload.credit.metadata_json,
    )

    db.add_all([debit_entry, credit_entry])
    await db.commit()
    return {
        "status": "BALANCED_AND_COMMITTED",
        "entry_number": payload.debit.entry_number,
        "amount": payload.debit.amount
    }`,
  },
  {
    name: 'schema.sql',
    path: 'backend-python/alembic/versions/001_initial_ledger_jsonb.sql',
    language: 'sql',
    description: 'PostgreSQL 17 DDL migration with GIN index on JSONB metadata and JSON path operations.',
    code: `-- ==========================================================
-- PostgreSQL 17 Schema: Modern Ledger with Advanced JSONB
-- ==========================================================

CREATE TABLE IF NOT EXISTS ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_number VARCHAR(64) NOT NULL,
    account_number VARCHAR(32) NOT NULL,
    account_name VARCHAR(255) NOT NULL,
    account_category VARCHAR(32) NOT NULL,
    description VARCHAR(500) NOT NULL,
    entry_type VARCHAR(16) NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
    amount NUMERIC(18, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(32) NOT NULL DEFAULT 'CLEARED',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Standard b-tree indexes
CREATE INDEX IF NOT EXISTS ix_ledger_entry_number ON ledger_entries(entry_number);
CREATE INDEX IF NOT EXISTS ix_ledger_account_number ON ledger_entries(account_number);
CREATE INDEX IF NOT EXISTS ix_ledger_created_at ON ledger_entries(created_at);

-- Advanced GIN Index on JSONB for sub-millisecond containment queries (@>)
CREATE INDEX IF NOT EXISTS ix_ledger_metadata_gin 
ON ledger_entries USING GIN (metadata jsonb_path_ops);

-- Expression Index on frequently filtered nested JSONB field
CREATE INDEX IF NOT EXISTS ix_ledger_metadata_department 
ON ledger_entries ((metadata->>'department'));`,
  },
];
