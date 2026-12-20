package com.modernledger.repository;

import com.modernledger.entity.PortfolioItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PortfolioItemRepository extends JpaRepository<PortfolioItem, UUID> {

    List<PortfolioItem> findAllByOrderByClientNameAsc();

    List<PortfolioItem> findByClientIdOrderByAssetNameAsc(UUID clientId);
}
