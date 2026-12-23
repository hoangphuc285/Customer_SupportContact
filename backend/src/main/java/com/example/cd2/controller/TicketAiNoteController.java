package com.example.cd2.controller;

import com.example.cd2.security.AccountPrincipal;
import com.example.cd2.service.PortalService;
import com.example.cd2.service.TicketAiNoteService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * API cho Luong 19 (L19_Summary_Agent_Assist).
 */
@RestController
public class TicketAiNoteController {

    private final TicketAiNoteService aiNoteService;
    private final PortalService portalService;

    public TicketAiNoteController(TicketAiNoteService aiNoteService, PortalService portalService) {
        this.aiNoteService = aiNoteService;
        this.portalService = portalService;
    }

    /** n8n L19 luu tom tat, hanh dong tiep theo va 2 ban nhap tra loi (X-API-Key). */
    @PostMapping("/api/n8n/tickets/{id}/ai-notes")
    public ResponseEntity<Map<String, Object>> saveAiNote(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(aiNoteService.saveAiNote(id, body));
    }

    /** Giao dien nhan vien lay ban tom tat & goi y AI moi nhat cua ticket. */
    @GetMapping("/api/staff/tickets/{id}/ai-notes")
    public ResponseEntity<Map<String, Object>> getLatestAiNote(
            @AuthenticationPrincipal AccountPrincipal p,
            @PathVariable Long id) {
        portalService.assertStaffCanViewTicket(p, id);
        return ResponseEntity.ok(aiNoteService.getLatestAiNote(id));
    }

    /** Nut Tom tat tren trang quan tri kich hoat L19 qua webhook ai-assist. */
    @PostMapping("/api/staff/tickets/{id}/ai-notes/generate")
    public ResponseEntity<Map<String, Object>> generateAiNote(
            @AuthenticationPrincipal AccountPrincipal p,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, Object> body) {
        portalService.assertStaffCanViewTicket(p, id);
        return ResponseEntity.ok(aiNoteService.triggerAiAssistWebhook(id, body));
    }
}
