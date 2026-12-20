package com.modernledger.repository;

import com.modernledger.entity.AiInsight;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AiInsightRepository extends JpaRepository<AiInsight, UUID> {

    List<AiInsight> findAllByOrderByCreatedAtDesc();

    List<AiInsight> findByTypeAndResolvedFalse(AiInsight.InsightType type);
}
