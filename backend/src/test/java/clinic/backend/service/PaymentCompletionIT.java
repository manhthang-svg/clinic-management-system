package clinic.backend.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import clinic.backend.entity.Payment;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.support.PostgresIntegrationTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;

/** UC-71/UC-73: PayOS keeps the QR Cashier; its callback audit remains a system action. */
@Sql("/db/iteration1-schema-fixture.sql")
class PaymentCompletionIT extends PostgresIntegrationTest {

    private static final UUID RECEPTIONIST = UUID.fromString("0192a000-0005-7000-8000-000000000007");
    private static final UUID ROOM = UUID.fromString("0192a000-0004-7000-8000-000000000004");

    @Autowired
    private PaymentCompletionService service;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private Clock clock;

    @ParameterizedTest(name = "PayOS completion retains cashier when present: {0}")
    @ValueSource(booleans = {true, false})
    void completesAReceiptConfirmedByPayOSWithOrWithoutALegacyCashier(boolean hasCashier) {
        UUID cashier = hasCashier ? insertCashier() : null;
        UUID visit = UUID.randomUUID();
        UUID patient = jdbc.queryForObject("select id from patients where mabenhnhan = 'BN00000003'", UUID.class);
        jdbc.update("""
                insert into visits (id, sovaovien, patient_id, room_id, registered_by_account_id, thoigianvaovien,
                    doituongbn_loai, insurance_verify_status, lydovaovien, is_priority, queue_date, queue_number,
                    status, created_at, updated_at, version)
                values (?, 'VV-PAYOS-1', ?, ?, ?, now(), 'DV', 'NOT_APPLICABLE', 'Khám bệnh', false, ?, null,
                    'WAITING_FEE_PAYMENT', now(), now(), 0)
                """, visit, patient, ROOM, RECEPTIONIST, LocalDate.now(clock));
        UUID paymentId = UUID.randomUUID();
        jdbc.update("""
                insert into payments (id, payment_code, visit_id, type, status, total_amount, insurance_total_amount,
                    patient_total_amount, created_at, updated_at, version)
                values (?, 'HD-PAYOS-1', ?, 'EXAMINATION_FEE', 'PENDING', 150000, 0, 150000, now(), now(), 0)
                """, paymentId, visit);

        transactionTemplate.executeWithoutResult(status -> {
            Payment payment = paymentRepository.findById(paymentId).orElseThrow();
            if (cashier != null) {
                payment.assignPayOSCashier(cashier);
            }
            payment.markAsPaidByPayOS("PT-PAYOS-1", cashier);
            paymentRepository.save(payment);
            service.completePaidReceipt(payment, null);
        });

        assertThat(jdbc.queryForObject("select status from payments where id = ?", String.class, paymentId))
                .isEqualTo("PAID");
        assertThat(jdbc.queryForObject("select cashier_account_id from payments where id = ?", UUID.class, paymentId))
                .isEqualTo(cashier);
        assertThat(jdbc.queryForObject("select status from visits where id = ?", String.class, visit))
                .isEqualTo("WAITING");
        // I1-D48: the unpaid visit had no queue number; paying issues one.
        assertThat(jdbc.queryForObject("select queue_number from visits where id = ?", Integer.class, visit))
                .isNotNull()
                .isPositive();
        Map<String, Object> audit = jdbc.queryForMap(
                "select action, actor_account_id from audit_logs where entity_type = 'payments' and entity_id = ?",
                paymentId);
        assertThat(audit.get("action")).isEqualTo("UPDATE");
        assertThat(audit.get("actor_account_id")).isNull();
    }

    /** UC-73: the history finds a paid receipt by part of the patient code, page by page, and totals it. */
    @Test
    void historySearchesPaidReceiptsByKeyword() {
        UUID cashier = insertCashier();
        UUID visit = UUID.randomUUID();
        UUID patient = jdbc.queryForObject("select id from patients where mabenhnhan = 'BN00000003'", UUID.class);
        jdbc.update("""
                insert into visits (id, sovaovien, patient_id, room_id, registered_by_account_id, thoigianvaovien,
                    doituongbn_loai, insurance_verify_status, lydovaovien, is_priority, queue_date, queue_number,
                    status, created_at, updated_at, version)
                values (?, 'VV-HISTORY-1', ?, ?, ?, now(), 'DV', 'NOT_APPLICABLE', 'Khám bệnh', false, ?, null,
                    'WAITING_FEE_PAYMENT', now(), now(), 0)
                """, visit, patient, ROOM, RECEPTIONIST, LocalDate.now(clock));
        UUID paymentId = UUID.randomUUID();
        jdbc.update("""
                insert into payments (id, payment_code, visit_id, type, status, total_amount, insurance_total_amount,
                    patient_total_amount, created_at, updated_at, version)
                values (?, 'HD-HISTORY-1', ?, 'EXAMINATION_FEE', 'PENDING', 150000, 0, 150000, now(), now(), 0)
                """, paymentId, visit);
        transactionTemplate.executeWithoutResult(status -> {
            Payment payment = paymentRepository.findById(paymentId).orElseThrow();
            payment.assignPayOSCashier(cashier);
            payment.markAsPaidByPayOS("PT-HISTORY-1", cashier);
            paymentRepository.save(payment);
        });
        java.time.Instant from = java.time.Instant.now().minus(java.time.Duration.ofDays(1));
        java.time.Instant to = java.time.Instant.now().plus(java.time.Duration.ofDays(1));
        var statuses = java.util.EnumSet.of(clinic.backend.enums.PaymentStatus.PAID);
        var firstPage = org.springframework.data.domain.PageRequest.of(0, 20,
                org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC, "paidAt"));

        var found = paymentRepository.history(statuses, null, null, null, from, to, "history-1", firstPage);
        var byPatient = paymentRepository.history(statuses, null, null, null, from, to, "bn0000000", firstPage);
        var none = paymentRepository.history(statuses, null, null, null, from, to, "khong-co-phieu", firstPage);
        var totals = paymentRepository.historyTotals(null, null, null, from, to, "pt-history");
        var mine = paymentRepository.history(statuses, null, null, cashier, from, to, "history-1", firstPage);
        var mineTotals = paymentRepository.historyTotals(null, null, cashier, from, to, "pt-history");
        UUID otherCashier = UUID.randomUUID();
        var others = paymentRepository.history(statuses, null, null, otherCashier, from, to, "history-1", firstPage);
        var othersTotals = paymentRepository.historyTotals(null, null, otherCashier, from, to, "pt-history");

        assertThat(found.getContent()).extracting(Payment::getId).containsExactly(paymentId);
        assertThat(byPatient.getContent()).extracting(Payment::getId).contains(paymentId);
        assertThat(none.getTotalElements()).isZero();
        assertThat(totals).hasSize(1);
        assertThat(totals.getFirst().getTotal()).isEqualByComparingTo("150000");
        assertThat(mine.getContent()).extracting(Payment::getId).containsExactly(paymentId);
        assertThat(mineTotals).hasSize(1);
        assertThat(mineTotals.getFirst().getTotal()).isEqualByComparingTo("150000");
        assertThat(others.getTotalElements()).isZero();
        assertThat(othersTotals).isEmpty();
    }

    private UUID insertCashier() {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into staff_accounts (id, username, password_hash, full_name, role, status,
                    password_change_required, failed_login_attempts, created_at, updated_at, version)
                values (?, ?, '{bcrypt}test-fixture', 'Thu ngân PayOS', 'CASHIER', 'ACTIVE',
                    false, 0, now(), now(), 0)
                """, id, "cashier-" + id);
        return id;
    }
}
