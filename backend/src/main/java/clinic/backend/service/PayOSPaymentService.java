package clinic.backend.service;

import java.util.UUID;

import clinic.backend.dto.request.ConfirmPayOSResultRequest;
import clinic.backend.dto.response.PayOSResultResponse;
import clinic.backend.dto.response.PaymentQrResponse;
import clinic.backend.entity.Payment;
import vn.payos.model.webhooks.Webhook;

// UC-71 (chuyen khoan QR PayOS): tao QR, nhan ket qua, xu ly sau thu (BR-15, BR-26, BR-36, BR-109)
/** UC-71: payment of a receipt by bank transfer through PayOS. */
public interface PayOSPaymentService {

    // UC-71 buoc 3, 5: tao QR PayOS; luot BHYT chi sau ket luan va 1 QR cho ca luot (BR-15, BR-26, BR-109)
    /** Creates (or reuses) the PayOS payment link and QR code of the receipt, shown by the given Cashier. */
    PaymentQrResponse createQr(UUID cashierAccountId, UUID paymentId);

    // UC-71 buoc 6: PayOS bao da thanh toan thi danh dau da thu (BR-36)
    /** PayOS reports a payment: checks the signature, then marks the receipt paid. */
    void handleWebhook(Webhook webhook);

    // UC-71 buoc 5: hoi lai PayOS trang thai thanh toan (moi 3 giay)
    /** Asks PayOS for the status and marks the receipt paid when it was. */
    PaymentQrResponse syncPayOSStatus(UUID paymentId);

    // UC-71 buoc 6: xac nhan ket qua khi PayOS chuyen ve trang ket qua
    /** Confirms the result when the browser comes back from the PayOS page. */
    UUID confirmPayOSResult(ConfirmPayOSResultRequest request);

    // BR-22 (tac vu cuoi ngay): dong link PayOS truoc khi huy phieu chua thu
    /**
     * End-of-day job (BR-22): closes the PayOS link before an unpaid receipt is cancelled.
     * {@code true} when there is no link or it is closed; {@code false} when it may be paid or PayOS did not answer.
     */
    boolean closeLinkBeforeCancel(Payment payment);

    // UC-71: tim phieu theo ma don PayOS
    UUID getPaymentIdByOrderCode(Long orderCode);

    // UC-71 buoc 9: ket qua thanh toan PayOS cua phieu
    PayOSResultResponse getResult(UUID paymentId);
}
