package com.example.cd2.repository;

import com.example.cd2.entity.TicketAiNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TicketAiNoteRepository extends JpaRepository<TicketAiNote, Long> {

    Optional<TicketAiNote> findFirstByTicketIdOrderByCreatedAtDescIdDesc(Long ticketId);

    List<TicketAiNote> findByTicketIdOrderByCreatedAtDescIdDesc(Long ticketId);
}
