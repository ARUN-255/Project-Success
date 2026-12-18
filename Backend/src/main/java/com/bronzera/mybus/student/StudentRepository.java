package com.bronzera.mybus.student;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

public interface StudentRepository extends JpaRepository<Student, Long>{
    Optional<Student> findByCollegeIdAndRegNoIgnoreCase(Long collegeId, String regNo);
    Optional<Student> findByCollegeEmailIgnoreCase(String collegeEmail);
    boolean existsByCollegeEmailIgnoreCase(String collegeEmail);
    List<Student> findByCollegeId(Long collegeId);
    List<Student> findByCollegeIdAndDepartmentIgnoreCase(Long collegeId, String department);
    Page<Student> findByCollegeId(Long collegeId, Pageable pageable);
    Page<Student> findByCollegeIdAndDepartmentIgnoreCase(Long collegeId, String department, Pageable pageable);

    @Query("SELECT s FROM Student s WHERE s.college.id = :collegeId " +
           "AND (:department IS NULL OR LOWER(s.department) = LOWER(:department)) " +
           "AND (:q IS NULL OR (LOWER(s.regNo) LIKE LOWER(CONCAT('%', :q, '%')) " +
           "OR LOWER(s.name) LIKE LOWER(CONCAT('%', :q, '%'))))")
    Page<Student> searchByCollege(
        @Param("collegeId") Long collegeId,
        @Param("department") String department,
        @Param("q") String q,
        Pageable pageable
    );
}