package com.modernledger.service;

import com.modernledger.entity.PortfolioItem;
import com.modernledger.exception.GlobalExceptionHandler.ResourceNotFoundException;
import com.modernledger.repository.PortfolioItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class PortfolioService {

    private static final BigDecimal REBALANCE_TOLERANCE = new BigDecimal("1.5");

    private final PortfolioItemRepository portfolioItemRepository;
    private final ScopeService scopeService;

    public PortfolioService(PortfolioItemRepository portfolioItemRepository, ScopeService scopeService) {
        this.portfolioItemRepository = portfolioItemRepository;
        this.scopeService = scopeService;
    }

    @Transactional(readOnly = true)
    public List<PortfolioItem> visibleItems() {
        return scopeService.clientScope()
                .map(portfolioItemRepository::findByClientIdOrderByAssetNameAsc)
                .orElseGet(portfolioItemRepository::findAllByOrderByClientNameAsc);
    }

    @Transactional(readOnly = true)
    public PortfolioItem get(UUID id) {
        PortfolioItem item = portfolioItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Portfolio item not found: " + id));
        assertVisible(item);
        return item;
    }

    @Transactional
    public PortfolioItem create(PortfolioItem item) {
        item.setId(null);
        if (item.getLastRebalanced() == null) {
            item.setLastRebalanced(LocalDate.now());
        }
        if (item.getStatus() == null) {
            item.setStatus(PortfolioItem.PortfolioStatus.ACTIVE);
        }
        if (item.getMetadata() == null) {
            item.setMetadata(java.util.Map.of());
        }
        return portfolioItemRepository.save(item);
    }

    @Transactional
    public PortfolioItem update(UUID id, PortfolioItem updates) {
        PortfolioItem existing = get(id);
        existing.setAssetName(updates.getAssetName());
        existing.setTicker(updates.getTicker());
        existing.setAssetClass(updates.getAssetClass());
        existing.setAllocationAmount(updates.getAllocationAmount());
        existing.setTargetPercentage(updates.getTargetPercentage());
        existing.setCurrentPercentage(updates.getCurrentPercentage());
        existing.setStatus(updates.getStatus());
        existing.setNotes(updates.getNotes());
        existing.setMetadata(updates.getMetadata());
        return portfolioItemRepository.save(existing);
    }

    @Transactional
    public void delete(UUID id) {
        get(id);
        portfolioItemRepository.deleteById(id);
    }

    /**
     * Rebalances the target allocation; items deviating more than 1.5 points
     * from the current allocation are flagged PENDING_REBALANCE.
     */
    @Transactional
    public PortfolioItem rebalance(UUID id, BigDecimal newTarget) {
        PortfolioItem item = get(id);
        item.setTargetPercentage(newTarget);
        BigDecimal drift = item.getCurrentPercentage().subtract(newTarget).abs();
        item.setStatus(drift.compareTo(REBALANCE_TOLERANCE) > 0
                ? PortfolioItem.PortfolioStatus.PENDING_REBALANCE
                : PortfolioItem.PortfolioStatus.ACTIVE);
        item.setLastRebalanced(LocalDate.now());
        return portfolioItemRepository.save(item);
    }

    private void assertVisible(PortfolioItem item) {
        scopeService.clientScope().ifPresent(scope -> {
            if (!scope.equals(item.getClientId())) {
                throw new ResourceNotFoundException("Portfolio item not found in client scope: " + item.getId());
            }
        });
    }
}
