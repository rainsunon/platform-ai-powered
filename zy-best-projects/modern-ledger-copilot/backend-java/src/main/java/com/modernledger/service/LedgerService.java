package com.modernledger.service;

import com.modernledger.dto.AuthDtos.BalanceSummary;
import com.modernledger.dto.LedgerDtos.DoubleEntryRequest;
import com.modernledger.dto.LedgerDtos.PostResult;
import com.modernledger.dto.LedgerDtos.SingleSideEntry;
import com.modernledger.entity.LedgerEntry;
import com.modernledger.exception.GlobalExceptionHandler.ResourceNotFoundException;
import com.modernledger.repository.LedgerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Year;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class LedgerService {

    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().build();

    private final LedgerRepository ledgerRepository;
    private final ScopeService scopeService;
    private final Map<Integer, AtomicInteger> entrySequence = new ConcurrentHashMap<>();

    public LedgerService(LedgerRepository ledgerRepository, ScopeService scopeService) {
        this.ledgerRepository = ledgerRepository;
        this.scopeService = scopeService;
    }

    @Transactional(readOnly = true)
    public List<LedgerEntry> visibleEntries() {
        return scopeService.clientScope()
                .map(clientId -> {
                    List<LedgerEntry> own = ledgerRepository.findByClientIdOrderByTimestampDesc(clientId);
                    List<LedgerEntry> cashFlow = ledgerRepository.findAll().stream()
                            .filter(e -> e.getAccountName() != null
                                    && e.getAccountName().toLowerCase().contains("cash"))
                            .toList();
                    return java.util.stream.Stream.concat(own.stream(), cashFlow.stream())
                            .distinct()
                            .sorted(Comparator.comparing(LedgerEntry::getTimestamp).reversed())
                            .toList();
                })
                .orElseGet(() -> ledgerRepository.findAllByOrderByTimestampDesc(
                        org.springframework.data.domain.PageRequest.of(0, 200)).getContent());
    }

    @Transactional(readOnly = true)
    public LedgerEntry getEntry(UUID id) {
        return ledgerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Ledger entry not found: " + id));
    }

    /**
     * Enforces the fundamental GAAP mathematical invariant: sum(Debit) == sum(Credit).
     * Posts both sides in one transaction.
     */
    @Transactional
    public PostResult postDoubleEntry(DoubleEntryRequest request) {
        SingleSideEntry debit = request.debit();
        SingleSideEntry credit = request.credit();

        if (debit.amount().compareTo(credit.amount()) != 0) {
            throw new IllegalArgumentException(
                    "Double-entry out of balance: debit %s != credit %s".formatted(debit.amount(), credit.amount()));
        }
        if (!debit.currency().equalsIgnoreCase(credit.currency())) {
            throw new IllegalArgumentException("Double-entry sides must share the same currency");
        }

        String entryNumber = debit.entryNumber() != null && !debit.entryNumber().isBlank()
                ? debit.entryNumber()
                : nextEntryNumber();

        LedgerEntry debitEntry = toEntity(debit, entryNumber, LedgerEntry.EntryType.DEBIT);
        LedgerEntry creditEntry = toEntity(credit, entryNumber, LedgerEntry.EntryType.CREDIT);
        debitEntry.setTimestamp(java.time.Instant.now());
        creditEntry.setTimestamp(debitEntry.getTimestamp());

        ledgerRepository.saveAll(List.of(debitEntry, creditEntry));
        return new PostResult("BALANCED_POSTED", entryNumber, debitEntry.getAmount());
    }

    @Transactional
    public LedgerEntry changeStatus(UUID id, LedgerEntry.TransactionStatus status) {
        LedgerEntry entry = getEntry(id);
        entry.setStatus(status);
        return ledgerRepository.save(entry);
    }

    @Transactional
    public void deleteEntry(UUID id) {
        if (!ledgerRepository.existsById(id)) {
            throw new ResourceNotFoundException("Ledger entry not found: " + id);
        }
        ledgerRepository.deleteById(id);
    }

    /**
     * Advanced PostgreSQL JSONB containment query using the GIN index (@> operator).
     */
    @Transactional(readOnly = true)
    public List<LedgerEntry> queryJsonb(Map<String, Object> criteria) {
        try {
            String jsonCriteria = JSON_MAPPER.writeValueAsString(criteria);
            return ledgerRepository.findByJsonbContainment(jsonCriteria);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Invalid JSONB criteria: " + e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<LedgerEntry> byDepartment(String department) {
        return ledgerRepository.findByDepartmentInJsonb(department);
    }

    @Transactional(readOnly = true)
    public BigDecimal sumExpensesByCostCenter(String costCenter) {
        return ledgerRepository.sumExpensesByCostCenter(costCenter);
    }

    @Transactional(readOnly = true)
    public List<LedgerEntry> highValueLineItems(BigDecimal minAmount) {
        return ledgerRepository.findEntriesWithHighValueLineItems(minAmount);
    }

    @Transactional(readOnly = true)
    public BalanceSummary balances() {
        List<LedgerEntry> entries = visibleEntries();
        BigDecimal debits = entries.stream()
                .filter(e -> e.getEntryType() == LedgerEntry.EntryType.DEBIT)
                .map(LedgerEntry::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal credits = entries.stream()
                .filter(e -> e.getEntryType() == LedgerEntry.EntryType.CREDIT)
                .map(LedgerEntry::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal difference = debits.subtract(credits).abs();
        return new BalanceSummary(debits, credits, difference.compareTo(new BigDecimal("0.01")) < 0, difference);
    }

    private LedgerEntry toEntity(SingleSideEntry side, String entryNumber, LedgerEntry.EntryType type) {
        LedgerEntry entry = new LedgerEntry();
        entry.setEntryNumber(entryNumber);
        entry.setAccountNumber(side.accountNumber());
        entry.setAccountName(side.accountName());
        entry.setAccountCategory(side.category());
        entry.setDescription(side.description());
        entry.setEntryType(type);
        entry.setAmount(side.amount());
        entry.setCurrency(side.currency() == null ? "USD" : side.currency());
        entry.setStatus(LedgerEntry.TransactionStatus.CLEARED);
        entry.setMetadata(side.metadata() != null ? side.metadata() : new LinkedHashMap<>());
        return entry;
    }

    private synchronized String nextEntryNumber() {
        int year = Year.now().getValue();
        int next = entrySequence
                .computeIfAbsent(year, y -> new AtomicInteger(844))
                .incrementAndGet();
        return "JE-%d-%04d".formatted(year, next);
    }
}
