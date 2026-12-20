package com.bronzera.mybus.owner;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface OwnerInviteCodeRepository extends JpaRepository<OwnerInviteCode, Long> {
    Optional<OwnerInviteCode> findByCode(String code);
    boolean existsByCode(String code);
    List<OwnerInviteCode> findAllByOrderByCreatedAtDesc();
}
