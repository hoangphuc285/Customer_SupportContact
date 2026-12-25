package com.example.cd2.repository;

import com.example.cd2.entity.SystemPolicy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SystemPolicyRepository extends JpaRepository<SystemPolicy, Long> {
    Optional<SystemPolicy> findByPolicyKey(String policyKey);
}
