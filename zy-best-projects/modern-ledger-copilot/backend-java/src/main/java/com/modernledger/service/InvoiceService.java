package com.modernledger.service;

import com.modernledger.entity.Invoice;
import com.modernledger.exception.GlobalExceptionHandler.ResourceNotFoundException;
import com.modernledger.repository.InvoiceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;
    private final ScopeService scopeService;

    public InvoiceService(InvoiceRepository invoiceRepository, ScopeService scopeService) {
        this.invoiceRepository = invoiceRepository;
        this.scopeService = scopeService;
    }

    @Transactional(readOnly = true)
    public List<Invoice> visibleInvoices() {
        return scopeService.clientScope()
                .map(invoiceRepository::findByClientIdOrderByIssueDateDesc)
                .orElseGet(invoiceRepository::findAllByOrderByIssueDateDesc);
    }

    @Transactional(readOnly = true)
    public Invoice get(UUID id) {
        Invoice invoice = invoiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found: " + id));
        assertVisible(invoice);
        return invoice;
    }

    @Transactional
    public Invoice create(Invoice invoice) {
        invoice.setId(null);
        if (invoice.getInvoiceNumber() == null || invoice.getInvoiceNumber().isBlank()) {
            invoice.setInvoiceNumber("INV-%d-%03d".formatted(
                    LocalDate.now().getYear(), ThreadLocalRandom.current().nextInt(100, 999)));
        }
        if (invoice.getIssueDate() == null) {
            invoice.setIssueDate(LocalDate.now());
        }
        if (invoice.getDueDate() == null && invoice.getPayload() != null
                && invoice.getPayload().containsKey("payment_terms_days")
                && invoice.getPayload().get("payment_terms_days") instanceof Number terms) {
            invoice.setDueDate(invoice.getIssueDate().plusDays(terms.intValue()));
        }
        return invoiceRepository.save(invoice);
    }

    @Transactional
    public Invoice update(UUID id, Invoice updates) {
        Invoice existing = get(id);
        existing.setClientName(updates.getClientName());
        existing.setClientEmail(updates.getClientEmail());
        existing.setIssueDate(updates.getIssueDate());
        existing.setDueDate(updates.getDueDate());
        existing.setSubtotal(updates.getSubtotal());
        existing.setTaxTotal(updates.getTaxTotal());
        existing.setTotalAmount(updates.getTotalAmount());
        existing.setCurrency(updates.getCurrency());
        existing.setItems(updates.getItems());
        existing.setPayload(updates.getPayload());
        return invoiceRepository.save(existing);
    }

    @Transactional
    public void delete(UUID id) {
        get(id);
        invoiceRepository.deleteById(id);
    }

    @Transactional
    public Invoice changeStatus(UUID id, Invoice.InvoiceStatus status) {
        Invoice invoice = get(id);
        invoice.setStatus(status);
        return invoiceRepository.save(invoice);
    }

    @Transactional
    public Invoice markPaid(UUID id) {
        return changeStatus(id, Invoice.InvoiceStatus.PAID);
    }

    @Transactional
    public Invoice duplicate(UUID id) {
        Invoice source = get(id);
        Invoice clone = new Invoice();
        clone.setInvoiceNumber("INV-%d-D%03d".formatted(
                LocalDate.now().getYear(), ThreadLocalRandom.current().nextInt(100, 999)));
        clone.setClientId(source.getClientId());
        clone.setClientName(source.getClientName());
        clone.setClientEmail(source.getClientEmail());
        clone.setIssueDate(LocalDate.now());
        clone.setDueDate(source.getDueDate());
        clone.setSubtotal(source.getSubtotal());
        clone.setTaxTotal(source.getTaxTotal());
        clone.setTotalAmount(source.getTotalAmount());
        clone.setCurrency(source.getCurrency());
        clone.setStatus(Invoice.InvoiceStatus.DRAFT);
        clone.setItems(source.getItems());
        clone.setPayload(source.getPayload());
        return invoiceRepository.save(clone);
    }

    private void assertVisible(Invoice invoice) {
        scopeService.clientScope().ifPresent(scope -> {
            if (!scope.equals(invoice.getClientId())) {
                throw new ResourceNotFoundException("Invoice not found in client scope: " + invoice.getId());
            }
        });
    }
}
