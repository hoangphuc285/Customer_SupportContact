package com.example.cd2.repository;

import com.example.cd2.entity.FraudSignal;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FraudSignalRepository extends JpaRepository<FraudSignal, Long> {

    List<FraudSignal> findByCustomerIdOrderByCreatedAtDescIdDesc(Long customerId);

    List<FraudSignal> findByRefundIdOrderByCreatedAtDescIdDesc(Long refundId);

    List<FraudSignal> findAllByOrderByCreatedAtDescIdDesc();

    List<FraudSignal> findByCustomerIdOrderByIdDesc(Long customerId);

    List<FraudSignal> findByRefundIdOrderByIdDesc(Long refundId);

    List<FraudSignal> findAllByOrderByIdDesc();
}
