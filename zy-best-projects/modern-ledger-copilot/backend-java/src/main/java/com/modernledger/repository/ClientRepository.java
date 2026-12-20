package com.modernledger.repository;

import com.modernledger.entity.ClientProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ClientRepository extends JpaRepository<ClientProfile, UUID> {

    List<ClientProfile> findAllByOrderByNameAsc();

    List<ClientProfile> findByAssignedMemberId(UUID memberId);
}
