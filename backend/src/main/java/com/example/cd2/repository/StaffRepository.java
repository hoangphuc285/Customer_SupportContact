package com.example.cd2.repository;

import com.example.cd2.entity.*;
import com.example.cd2.enums.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface StaffRepository extends JpaRepository<Staff, Long> {

    Optional<Staff> findByEmail(String email);

    List<Staff> findByRoleAndActiveTrueOrderByCurrentLoadAsc(StaffRole role);

    List<Staff> findByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(Long departmentId);

    List<Staff> findByActiveTrueOrderByCurrentLoadAsc();

    Optional<Staff> findFirstByDepartmentIdAndActiveTrueOrderByCurrentLoadAsc(Long departmentId);

    Optional<Staff> findFirstByActiveTrueOrderByCurrentLoadAsc();

    @org.springframework.data.jpa.repository.Query("""
            SELECT s FROM Staff s
            LEFT JOIN FETCH s.department d
            WHERE s.active = true
              AND s.onDuty = true
              AND s.currentLoad < s.maxLoad
            ORDER BY s.currentLoad ASC, s.id ASC
            """)
    List<Staff> findAvailableOnDutyStaff();

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE Staff s SET s.currentLoad = s.currentLoad + 1 WHERE s.id = :staffId")
    int incrementLoad(@org.springframework.data.repository.query.Param("staffId") Long staffId);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE Staff s SET s.currentLoad = CASE WHEN s.currentLoad > 0 THEN s.currentLoad - 1 ELSE 0 END WHERE s.id = :staffId")
    int decrementLoad(@org.springframework.data.repository.query.Param("staffId") Long staffId);
}
