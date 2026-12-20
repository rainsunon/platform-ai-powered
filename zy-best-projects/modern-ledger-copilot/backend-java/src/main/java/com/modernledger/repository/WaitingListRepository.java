package com.modernledger.repository;

import com.modernledger.entity.WaitingListItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface WaitingListRepository extends JpaRepository<WaitingListItem, UUID> {

    List<WaitingListItem> findAllByOrderBySubmittedAtDesc();
}
