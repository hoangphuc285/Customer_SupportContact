package com.example.cd2.dto;

public record IntakeResponse(
        Long ticketId,
        String ticketCode,
        String ticketStatus,
        Long customerId,
        Long messageId,
        boolean newCustomer,
        boolean newTicket,
        boolean duplicate,
        boolean waitResumed) {

    public IntakeResponse(
            Long ticketId,
            String ticketCode,
            String ticketStatus,
            Long customerId,
            Long messageId,
            boolean newCustomer,
            boolean newTicket,
            boolean duplicate) {
        this(ticketId, ticketCode, ticketStatus, customerId, messageId, newCustomer, newTicket, duplicate, false);
    }
}
