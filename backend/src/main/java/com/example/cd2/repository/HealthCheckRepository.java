package com.example.cd2.repository;

import com.example.cd2.entity.HealthCheck;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface HealthCheckRepository extends JpaRepository<HealthCheck, Long> {

    Optional<HealthCheck> findTopByComponentOrderByCheckedAtDesc(String component);

    List<HealthCheck> findByCheckedAtAfterOrderByCheckedAtDesc(Instant after);

    List<HealthCheck> findTop100ByOrderByCheckedAtDesc();
}
