package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import clinic.backend.service.PaymentCompletionService;
import clinic.backend.dto.request.ConfirmPayOSResultRequest;
import clinic.backend.entity.Payment;
import clinic.backend.entity.Visit;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.PaymentStatus;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.enums.VisitInsuranceVerifyStatus;
import clinic.backend.enums.VisitStatus;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.repository.VisitRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Answers;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.payos.PayOS;
import vn.payos.model.v2.paymentRequests.PaymentLink;
import vn.payos.model.v2.paymentRequests.PaymentLinkStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PayOSPaymentServiceImplTest {

    private static final Instant NOW = Instant.parse("2026-11-03T03:00:00Z");
    private static final long ORDER_CODE = 1793704131724L;
    private static final UUID CASHIER_ID = UUID.randomUUID();

    @Mock(answer = Answers.RETURNS_DEEP_STUBS)
    private PayOS payOS;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private PaymentCompletionService paymentCompletionService;

    @Mock
    private VisitRepository visitRepository;

    private PayOSPaymentServiceImpl service;
    private Payment payment;

    @BeforeEach
    void setUp() {
        service = new PayOSPaymentServiceImpl(payOS, paymentRepository, visitRepository, paymentCompletionService, "http://r", "http://c");
        payment = Payment.createExaminationFee(UUID.randomUUID(), NOW, "HD1", UUID.randomUUID(),
                BigDecimal.valueOf(100000), BigDecimal.ZERO, BigDecimal.valueOf(100000));
    }

    private void stubReceiptLookup() {
        when(paymentRepository.findByPayosOrderCode(ORDER_CODE)).thenReturn(Optional.of(payment));
    }

    @Test
    void ignoresASuccessCodeSentByTheBrowserWhenPayOSHasNotBeenPaid() throws Exception {
        stubReceiptLookup();
        PaymentLink link = mock(PaymentLink.class);
        when(link.getStatus()).thenReturn(PaymentLinkStatus.PENDING);
        when(link.getAmountPaid()).thenReturn(0L);
        when(payOS.paymentRequests().get(ORDER_CODE)).thenReturn(link);

        service.confirmPayOSResult(new ConfirmPayOSResultRequest(ORDER_CODE, "00", "PAID", false));

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.PENDING);
        verify(paymentCompletionService, never()).completePaidReceipt(any(), any());
    }

    @Test
    void doesNotMarkPaidWhenPayOSCannotBeReached() throws Exception {
        stubReceiptLookup();
        when(payOS.paymentRequests().get(ORDER_CODE)).thenThrow(new RuntimeException("timeout"));

        service.confirmPayOSResult(new ConfirmPayOSResultRequest(ORDER_CODE, "00", "PAID", false));

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.PENDING);
        verify(paymentCompletionService, never()).completePaidReceipt(any(), any());
    }

    @ParameterizedTest(name = "PayOS callback retains cashier when present: {0}")
    @ValueSource(booleans = {true, false})
    void completesTheReceiptWhenPayOSConfirmsThePayment(boolean hasCashier) throws Exception {
        if (hasCashier) {
            payment.assignPayOSCashier(CASHIER_ID);
        }
        stubReceiptLookup();
        PaymentLink link = mock(PaymentLink.class);
        when(link.getStatus()).thenReturn(PaymentLinkStatus.PAID);
        when(payOS.paymentRequests().get(ORDER_CODE)).thenReturn(link);

        service.confirmPayOSResult(new ConfirmPayOSResultRequest(ORDER_CODE, null, null, false));

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(payment.getCashierAccountId()).isEqualTo(hasCashier ? CASHIER_ID : null);
        // The callback is a system event even when the receipt belongs to a Cashier.
        verify(paymentCompletionService).completePaidReceipt(payment, null);
    }

    @Test
    void paysEveryPendingReceiptOfAnInsuranceVisitWithOneQrCode() throws Exception {
        Payment cls = Payment.createParaclinicalFee(UUID.randomUUID(), NOW.plusSeconds(60), "HD2",
                payment.getVisitId(), BigDecimal.valueOf(18500), BigDecimal.ZERO, BigDecimal.valueOf(18500));
        when(paymentRepository.findById(payment.getId())).thenReturn(Optional.of(payment));
        when(visitRepository.findById(payment.getVisitId()))
                .thenReturn(Optional.of(insuranceVisit(payment.getVisitId(), VisitStatus.COMPLETED)));
        when(paymentRepository.findByVisitId(payment.getVisitId())).thenReturn(List.of(payment, cls));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(invocation -> invocation.getArgument(0));
        vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse created =
                mock(vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse.class);
        when(created.getCheckoutUrl()).thenReturn("https://pay.payos.vn/web/abc");
        when(created.getQrCode()).thenReturn("000201qr");
        when(created.getPaymentLinkId()).thenReturn("link-1");
        when(payOS.paymentRequests().create(any())).thenReturn(created);

        service.createQr(CASHIER_ID, payment.getId());

        // 1 ma QR cho tong 2 phieu: 100 000 + 18 500
        org.mockito.ArgumentCaptor<vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest> request =
                org.mockito.ArgumentCaptor.forClass(vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest.class);
        verify(payOS.paymentRequests()).create(request.capture());
        assertThat(request.getValue().getAmount()).isEqualTo(118500L);

        // PayOS bao da tra: ca 2 phieu deu da thu
        when(paymentRepository.findByPayosOrderCode(payment.getPayosOrderCode())).thenReturn(Optional.of(payment));
        PaymentLink link = mock(PaymentLink.class);
        when(link.getStatus()).thenReturn(PaymentLinkStatus.PAID);
        when(payOS.paymentRequests().get(payment.getPayosOrderCode())).thenReturn(link);

        service.confirmPayOSResult(new ConfirmPayOSResultRequest(payment.getPayosOrderCode(), null, null, false));

        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(cls.getStatus()).isEqualTo(PaymentStatus.PAID);
        // UC-71: both receipts are recorded under the Cashier who showed the QR code
        assertThat(payment.getCashierAccountId()).isEqualTo(CASHIER_ID);
        assertThat(cls.getCashierAccountId()).isEqualTo(CASHIER_ID);
        verify(paymentCompletionService).completePaidReceipt(payment, null);
        verify(paymentCompletionService).completePaidReceipt(cls, null);
    }

    private static Visit insuranceVisit(UUID visitId, VisitStatus status) {
        return new Visit(visitId, NOW, "DK0000000002", UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), NOW, VisitDoituongbnLoai.BHYT, "DN4797000000001", "7000000001",
                LocalDate.of(2026, 1, 1), LocalDate.of(2030, 12, 31), "79014", "Bệnh viện Đa khoa Sài Gòn", null,
                (short) 80, null, null, "Khám bệnh", false, null, LocalDate.of(2026, 11, 3), 1,
                status, VisitInsuranceVerifyStatus.VALID);
    }

    @Test
    void recordsTheCashierWhoShowsAnExistingQrCode() throws Exception {
        attachLink();
        payment.assignPayOSCashier(UUID.randomUUID());
        when(paymentRepository.findById(payment.getId())).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.createQr(CASHIER_ID, payment.getId());

        // the QR is reused, but the Cashier now showing it is the one recorded
        verify(payOS.paymentRequests(), never()).create(any());
        assertThat(payment.getCashierAccountId()).isEqualTo(CASHIER_ID);
    }

    @Test
    void refusesAQrCodeForAnInsuranceVisitBeforeTheConclusion() {
        when(paymentRepository.findById(payment.getId())).thenReturn(Optional.of(payment));
        Visit visit = new Visit(payment.getVisitId(), NOW, "DK0000000002", UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), NOW, VisitDoituongbnLoai.BHYT, "DN4797000000001", "7000000001",
                LocalDate.of(2026, 1, 1), LocalDate.of(2030, 12, 31), "79014", "Bệnh viện Đa khoa Sài Gòn", null,
                (short) 80, null, null, "Khám bệnh", false, null, LocalDate.of(2026, 11, 3), 1,
                VisitStatus.IN_EXAMINATION, VisitInsuranceVerifyStatus.VALID);
        when(visitRepository.findById(payment.getVisitId())).thenReturn(Optional.of(visit));

        assertThatThrownBy(() -> service.createQr(CASHIER_ID, payment.getId()))
                .isInstanceOfSatisfying(AppException.class, exception ->
                        assertThat(exception.getErrorCode()).isEqualTo(ErrorCode.PAYMENT_AWAITS_CONCLUSION));
        assertThat(payment.getPayosOrderCode()).isNull();
    }

    @Test
    void endOfDayNeedsNoPayOSCallForAReceiptWithoutALink() {
        assertThat(service.closeLinkBeforeCancel(payment)).isTrue();
    }

    @Test
    void endOfDayCancelsTheOpenPayOSLink() throws Exception {
        attachLink();
        PaymentLink cancelled = link(PaymentLinkStatus.CANCELLED);
        when(payOS.paymentRequests().cancel(ORDER_CODE, "Hết ngày khám")).thenReturn(cancelled);

        assertThat(service.closeLinkBeforeCancel(payment)).isTrue();
    }

    @Test
    void endOfDayAcceptsALinkThatAlreadyExpired() throws Exception {
        attachLink();
        when(payOS.paymentRequests().cancel(ORDER_CODE, "Hết ngày khám")).thenThrow(new RuntimeException("closed"));
        PaymentLink expired = link(PaymentLinkStatus.EXPIRED);
        when(payOS.paymentRequests().get(ORDER_CODE)).thenReturn(expired);

        assertThat(service.closeLinkBeforeCancel(payment)).isTrue();
    }

    @Test
    void endOfDayKeepsAReceiptWhoseLinkWasPaid() throws Exception {
        attachLink();
        when(payOS.paymentRequests().cancel(ORDER_CODE, "Hết ngày khám")).thenThrow(new RuntimeException("paid"));
        PaymentLink paid = link(PaymentLinkStatus.PAID);
        when(payOS.paymentRequests().get(ORDER_CODE)).thenReturn(paid);

        assertThat(service.closeLinkBeforeCancel(payment)).isFalse();
    }

    @Test
    void endOfDayKeepsAReceiptWhenPayOSCannotBeReached() throws Exception {
        attachLink();
        when(payOS.paymentRequests().cancel(ORDER_CODE, "Hết ngày khám")).thenThrow(new RuntimeException("timeout"));
        when(payOS.paymentRequests().get(ORDER_CODE)).thenThrow(new RuntimeException("timeout"));

        assertThat(service.closeLinkBeforeCancel(payment)).isFalse();
    }

    private void attachLink() {
        payment.attachPayOSPayment(ORDER_CODE, "https://pay.example/checkout", "qr", "link-1", java.time.Instant.now().plusSeconds(900));
    }

    private static PaymentLink link(PaymentLinkStatus status) {
        PaymentLink link = mock(PaymentLink.class);
        when(link.getStatus()).thenReturn(status);
        return link;
    }

    @Test
    void theResultCarriesNoPatientData() {
        when(paymentRepository.findById(payment.getId())).thenReturn(Optional.of(payment));

        var result = service.getResult(payment.getId());

        assertThat(result.paymentCode()).isEqualTo("HD1");
        assertThat(result.getClass().getRecordComponents())
                .extracting(c -> c.getName())
                .doesNotContain("patientName", "patientCode", "patientPhone", "items");
    }
}
