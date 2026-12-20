package com.modernledger.repository;

import com.modernledger.entity.MemberProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface MemberRepository extends JpaRepository<MemberProfile, UUID> {

    List<MemberProfile> findAllByOrderByNameAsc();

    Optional<MemberProfile> findByEmail(String email);
}
