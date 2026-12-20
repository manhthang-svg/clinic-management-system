package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import clinic.backend.config.properties.InsuranceBillingProperties;
import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.entity.Payment;
import clinic.backend.entity.PaymentItem;
import clinic.backend.entity.Visit;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.PaymentStatus;
import clinic.backend.repository.ParaclinicalOrderRepository;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.InsuranceCoverageService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// UC-40, UC-49, UC-58, UC-76: tinh muc huong BHYT cua luot kham (BR-27)
@Service
@RequiredArgsConstructor
public class InsuranceCoverageServiceImpl implements InsuranceCoverageService {

    private static final short FULL_COVERAGE = 100;
    private static final String PAYMENT_AUDIT_ENTITY = "payments";

    private final InsuranceBillingProperties properties;
    private final PaymentRepository paymentRepository;
    private final ParaclinicalOrderRepository paraclinicalOrderRepository;
    private final AuditLogService auditLogService;
    private final Clock clock;

    // BR-27: nguong 15% muc luong co so
    @Override
    public BigDecimal coPaymentExemptionThreshold() {
        return properties.baseSalary()
                .multiply(properties.coPaymentExemptionPercent())
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP);
    }

    // BR-27: duoi nguong thi huong 100%, con lai theo the
    @Override
    public short appliedCoverageRate(BigDecimal scopeTotal, short cardCoverageRate) {
        return scopeTotal.compareTo(coPaymentExemptionThreshold()) < 0 ? FULL_COVERAGE : cardCoverageRate;
    }

    // BR-27: tong chi phi trong pham vi BHYT cua luot
    @Override
    @Transactional(readOnly = true)
    public BigDecimal scopeTotal(UUID visitId) {
        return scopeTotal(paymentRepository.findByVisitId(visitId));
    }

    // UC-49, UC-58 buoc 5, UC-76: tinh lai muc huong va cac khoan Cho thu (BR-27, BR-122)
    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void recalculate(Visit visit) {
        if (!visit.isCoverageOpen()) {// check doi tuong
            return;
        }
        Instant now = clock.instant();
        List<Payment> payments = paymentRepository.findByVisitId(visit.getId());
        BigDecimal scopeTotal = scopeTotal(payments);
        short appliedRate = appliedCoverageRate(scopeTotal, visit.getInsuranceCoverageRate());

        for (Payment payment : payments) {
            if (!payment.isRepriceable()) {
                continue;
            }
            BigDecimal patientBefore = payment.getPatientTotalAmount();
            payment.repriceInsurance(appliedRate, now);
            paymentRepository.save(payment);
            syncOrderLines(payment);
            if (patientBefore.compareTo(payment.getPatientTotalAmount()) != 0) {
                audit(visit, payment, appliedRate, scopeTotal, patientBefore, now);
            }
        }
    }

    // BR-27: cong cac dong chua huy
    private static BigDecimal scopeTotal(List<Payment> payments) {
        return payments.stream()
                .filter(payment -> payment.getStatus() != PaymentStatus.CANCELLED)
                .flatMap(payment -> payment.getItems().stream())
                .filter(item -> !item.isCancelled())
                .map(PaymentItem::getInsuranceScopeAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    // UC-50: cap nhat so tien tren dong chi dinh (BR-27, BR-122)
    /** The paraclinical order lines keep a copy of the split shown on the order slip (UC-50). */
    private void syncOrderLines(Payment payment) {
        // Mỗi dịch vụ CLS giữ số tiền ở 2 nơi: dòng phiếu thu (thu ngân thu) và dòng phiếu chỉ định (in phiếu,
        // danh sách đã chỉ định). repriceInsurance chỉ sửa dòng phiếu thu nên phải chép sang dòng chỉ định cho khớp.
        // Tìm phiếu chỉ định gắn với phiếu thu này; phiếu phí khám không có chỉ định nên bỏ qua.
        paraclinicalOrderRepository.findByPaymentId(payment.getId()).ifPresent(order -> {
            // Bảng tra: id dòng chỉ định -> dòng phiếu thu của nó (liên kết qua orderDetailId tạo lúc chỉ định).
            Map<UUID, PaymentItem> itemsByDetail = new LinkedHashMap<>();
            payment.getItems().forEach(item -> itemsByDetail.put(item.getOrderDetailId(), item));
            for (ParaclinicalOrderDetail detail : order.getDetails()) {
                PaymentItem item = itemsByDetail.get(detail.getId());
                // Chép BHYT trả và bệnh nhân trả mới sang dòng chỉ định (thành tiền không đổi nên không chép).
                if (item != null) {
                    detail.syncAmounts(item);
                }
            }
            // Lưu phiếu chỉ định cùng các dòng đã cập nhật.
            paraclinicalOrderRepository.save(order);
        });
    }

    // BR-27, BR-42: ghi log khi muc huong thay doi
    private void audit(
            Visit visit, Payment payment, short appliedRate, BigDecimal scopeTotal, BigDecimal patientBefore,
            Instant now) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("rule", "BR-27");
        values.put("appliedCoverageRate", appliedRate);
        values.put("scopeTotal", scopeTotal);
        values.put("patientAmountBefore", patientBefore);
        values.put("patientAmount", payment.getPatientTotalAmount());
        values.put("status", payment.getStatus().name());
        auditLogService.recordSystemChange(
                AuditLogAction.UPDATE, PAYMENT_AUDIT_ENTITY, payment.getId(), visit.getSovaovien(), values, now);
    }
}
