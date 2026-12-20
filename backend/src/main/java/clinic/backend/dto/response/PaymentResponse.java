package clinic.backend.dto.response;

import clinic.backend.enums.PaymentMethod;
import clinic.backend.enums.PaymentStatus;
import clinic.backend.enums.PaymentType;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

// UC-69 -> UC-72: response khoan thu (BR-27, BR-37)
public record PaymentResponse(
        UUID id,
        String paymentCode,
        UUID visitId,
        String sovaovien,
        UUID patientId,
        String patientName,
        String patientCode,
        String patientDob,
        String patientGender,
        String patientPhone,
        String roomName,
        PaymentType type,
        PaymentStatus status,
        BigDecimal totalAmount,
        BigDecimal insuranceTotalAmount,
        BigDecimal patientTotalAmount,
        PaymentMethod paymentMethod,
        String receiptNumber,
        Instant paidAt,
        Instant createdAt,
        String note,
        Long payosOrderCode,
        String payosCheckoutUrl,
        String payosQrCode,
        List<PaymentItemResponse> items,
        /** True when a pending receipt of an insurance visit cannot be paid until the conclusion (BR-15, BR-26). */
        boolean awaitingConclusion,
        /** Examination fee only: the visit's queue number, issued once the fee is paid (I1-D48); otherwise null. */
        Integer visitQueueNumber,
        /** Luot BHYT: STT cap tu luc dang ky, thu tien xong khong in lai phieu so thu tu (BR-15). */
        boolean insuredVisit,
        /**
         * Insurance visit collected once at the end: the other pending receipts of the visit that are collected
         * together with this one, and the total to collect; null when this receipt is collected on its own.
         */
        CollectGroup collectGroup,
        /** UC-70, UC-72: the bill of the whole visit; only on the receipt detail and print, null in lists. */
        VisitBillResponse visitBill
) {
    // UC-71, UC-72: kem bang ke ca luot kham (BR-15)
    public PaymentResponse withVisitBill(VisitBillResponse bill) {
        return new PaymentResponse(id, paymentCode, visitId, sovaovien, patientId, patientName, patientCode,
                patientDob, patientGender, patientPhone, roomName, type, status, totalAmount, insuranceTotalAmount,
                patientTotalAmount, paymentMethod, receiptNumber, paidAt, createdAt, note, payosOrderCode,
                payosCheckoutUrl, payosQrCode, items, awaitingConclusion, visitQueueNumber, insuredVisit, collectGroup, bill);
    }

    // UC-69 -> UC-72: cac khoan thu thu 1 lan (BR-15)
    /** Thu chung 1 lan cac phieu cho thu cua luot BHYT: tong tien va cac phieu di kem. */
    public record CollectGroup(BigDecimal patientTotalAmount, List<GroupedReceipt> receipts) {
    }

    // UC-69 -> UC-72: 1 khoan thu trong nhom (BR-15)
    public record GroupedReceipt(UUID id, String paymentCode, PaymentType type, BigDecimal patientTotalAmount) {
    }

    // UC-69 -> UC-72: loai khoan thu
    @JsonProperty("paymentType")
    public PaymentType paymentType() {
        return type;
    }

    // UC-69 -> UC-72: so tien benh nhan tra (BR-27)
    @JsonProperty("amount")
    public BigDecimal amount() {
        return patientTotalAmount;
    }

    // UC-69 -> UC-72: ma luot kham
    @JsonProperty("soVaoVien")
    public String soVaoVien() {
        return sovaovien;
    }
}

