package com.bronzera.mybus.announcement;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;

public interface AnnouncementRepository extends JpaRepository<Announcement, Long> {

    @Query("""
            SELECT a FROM Announcement a
            LEFT JOIN FETCH a.route r
            JOIN FETCH a.createdBy cb
            WHERE a.college.id = :collegeId
              AND (:routeId IS NULL OR r.id = :routeId)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    Page<Announcement> findForAdmin(
            @Param("collegeId") Long collegeId,
            @Param("routeId") Long routeId,
            Pageable pageable
    );

    @Query("""
            SELECT a FROM Announcement a
            LEFT JOIN FETCH a.route r
            WHERE a.college.id = :collegeId
              AND a.expiresAt > :now
              AND (r.id IS NULL OR r.id IN :routeIds)
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    List<Announcement> findActiveForStudentWithRoutes(
            @Param("collegeId") Long collegeId,
            @Param("now") OffsetDateTime now,
            @Param("routeIds") List<Long> routeIds,
            Pageable pageable
    );

    @Query("""
            SELECT a FROM Announcement a
            LEFT JOIN FETCH a.route r
            WHERE a.college.id = :collegeId
              AND a.expiresAt > :now
              AND r.id IS NULL
            ORDER BY a.createdAt DESC, a.id DESC
            """)
    List<Announcement> findActiveCollegeWide(
            @Param("collegeId") Long collegeId,
            @Param("now") OffsetDateTime now,
            Pageable pageable
    );
}
