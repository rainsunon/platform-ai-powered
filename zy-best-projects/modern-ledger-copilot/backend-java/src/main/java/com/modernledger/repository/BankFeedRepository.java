package com.modernledger.repository;

import com.modernledger.entity.BankFeedTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BankFeedRepository extends JpaRepository<BankFeedTransaction, UUID> {

    List<BankFeedTransaction> findAllByOrderByPostedDateDesc();

    List<BankFeedTransaction> findByStatus(BankFeedTransaction.FeedStatus status);

    Optional<BankFeedTransaction> findByFeedId(String feedId);
}
