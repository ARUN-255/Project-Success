package com.bronzera.mybus.owner;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdminAccessRequestRepository extends JpaRepository<AdminAccessRequest, Long> {
    List<AdminAccessRequest> findAllByOrderByCreatedAtDesc();
    List<AdminAccessRequest> findByStatusOrderByCreatedAtDesc(AdminAccessRequest.Status status);
    boolean existsByEmailIgnoreCaseAndStatus(String email, AdminAccessRequest.Status status);
}
