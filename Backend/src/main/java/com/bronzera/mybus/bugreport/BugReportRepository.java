package com.bronzera.mybus.bugreport;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BugReportRepository extends JpaRepository<BugReport, Long> {
    Page<BugReport> findAllByOrderByCreatedAtDesc(Pageable pageable);
}