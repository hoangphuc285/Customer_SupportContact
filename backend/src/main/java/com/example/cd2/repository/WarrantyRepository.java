package com.example.cd2.repository;

import com.example.cd2.entity.*;
import com.example.cd2.enums.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface WarrantyRepository extends JpaRepository<Warranty, Long> {

    Optional<Warranty> findBySerialNumber(String serialNumber);

    List<Warranty> findByCustomerId(Long customerId);

    List<Warranty> findByOrderItemOrderId(Long orderId);
}
