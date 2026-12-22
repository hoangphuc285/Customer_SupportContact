package com.example.cd2.repository;

import com.example.cd2.entity.N8nWaitSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface N8nWaitSessionRepository extends JpaRepository<N8nWaitSession, Long> {

    Optional<N8nWaitSession> findFirstByEntityCodeAndStepAndStatusOrderByIdDesc(
            String entityCode, String step, String status);

    Optional<N8nWaitSession> findFirstByTicketIdAndStepAndStatusOrderByIdDesc(
            Long ticketId, String step, String status);

    Optional<N8nWaitSession> findFirstByTicketIdAndStepInAndStatusOrderByIdDesc(
            Long ticketId, Collection<String> steps, String status);

    List<N8nWaitSession> findByEntityCodeAndWorkflowAndStepAndStatus(
            String entityCode, String workflow, String step, String status);

    List<N8nWaitSession> findByTicketIdAndWorkflowAndStepAndStatus(
            Long ticketId, String workflow, String step, String status);

    List<N8nWaitSession> findTop50ByOrderByIdDesc();

    List<N8nWaitSession> findTop50ByStatusOrderByIdDesc(String status);
}
