package clinic.backend.service;

import java.util.UUID;

import clinic.backend.dto.response.ParaclinicalOrderPrintResponse;

// UC-50: in phieu chi dinh CLS (BR-26, BR-28, BR-120)
/** UC-50 Print Paraclinical Order. */
public interface ParaclinicalOrderPrintService {

    // UC-50 buoc 2-5: kiem tra quyen va tao phieu in (BR-26, BR-28, BR-120)
    /**
     * Builds the order slip and records the print (BR-50-08). Only the Doctor who created the order or the Doctor of
     * its visit may print it.
     */
    ParaclinicalOrderPrintResponse preparePrint(UUID doctorAccountId, UUID orderId);

    /**
     * The Cashier prints the order slip of a paid paraclinical receipt, so the patient knows the rooms assigned at
     * payment (BR-28). Not paid yet: PAYMENT_NOT_PAID.
     */
    ParaclinicalOrderPrintResponse preparePrintForReceipt(UUID paymentId);
}
