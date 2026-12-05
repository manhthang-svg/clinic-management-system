

/** UC-56 Conclude Examination: form rules and messages (feedback only; the backend decides). */

// ASSUMPTION (BR-106 is not in docs/): at most 12 secondary diagnoses, as the backend. The texts have no length
// limit (the conclusions columns are TEXT).
export const LIMITS = { secondary: 12 };

export const EMPTY_CONCLUSION = {
    main: null, secondary: [], treatmentPlan: '', treatmentResult: '', advice: '', summary: '', note: '',
};

// MSG64, MSG65, MSG66 and MSG68 wording: ASSUMPTION where the catalogue has none.
export const MSG = {
    required: (field) => `Trường ${field} là bắt buộc.`, // MSG02
    SAVED: 'Kết luận khám cập nhật thành công.', // MSG03
    MAIN_REQUIRED: 'Kết luận phải có đúng một bệnh chính (ICD-10), không trùng với bệnh kèm theo.', // MSG64
    mainNotAllowed: (code) => `Mã ${code} không được dùng làm bệnh chính.`, // MSG65
    mainDiscouraged: (code) => `Mã ${code} không được khuyến khích dùng làm bệnh chính. Bạn có muốn tiếp tục không?`, // MSG66
    TOO_MANY_SECONDARY: `Chỉ chọn tối đa ${LIMITS.secondary} bệnh kèm theo.`, // MSG112
    DIAGNOSES_LOCKED: 'Bệnh chính và bệnh kèm theo đã gửi kèm đơn thuốc nên không thể thay đổi.', // BR-47
    ICD10_INVALID: 'Mã ICD-10 không còn khả dụng. Vui lòng chọn mã khác.', // MSG40
    ICD10_NOT_DETAILED: 'Mã ICD-10 này có mã chi tiết hơn. Vui lòng chọn mã chi tiết.', // MSG110
    ICD10_SEX_MISMATCH: 'Mã ICD-10 này không áp dụng cho giới tính của người bệnh.', // MSG111
    RECORD_CLOSED: 'Hồ sơ bệnh án đã đóng hoặc bị khóa, không thể chỉnh sửa.', // MSG68
    // EF-03: the visit changed meanwhile (more paraclinical orders, skipped, ended at the end of the day).
    VISIT_CHANGED: 'Lượt khám vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    OUTSIDE_ROOM_OR_SHIFT: 'Bạn không được phân công phòng khám này hoặc đang ngoài ca trực.', // MSG48
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    CONCURRENT_MODIFICATION: 'Kết luận vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    SYSTEM_ERROR: 'Không thể kết nối hoặc hệ thống đang gặp sự cố. Vui lòng tải lại và thử lại.', // MSG80
    CHECK_FIELDS: 'Vui lòng kiểm tra các trường được đánh dấu.',
    UNSAVED_CHANGES: 'Bạn có thay đổi chưa lưu. Nếu rời khỏi trang, các thay đổi này sẽ bị mất.', // MSG38
};

const LABELS = {
    main: 'Bệnh chính (ICD-10)', treatmentPlan: 'Hướng điều trị',
    treatmentResult: 'Kết quả điều trị', advice: 'Lời dặn', summary: 'Tóm tắt bệnh án', note: 'Ghi chú',
};

const REQUIRED_TEXT = ['treatmentPlan', 'advice'];

/** The form as loaded from the API response. */
export function formFromResponse(data) {
    return {
        main: data?.mainDiagnosis ?? null,
        secondary: data?.secondaryDiagnoses ?? [],
        treatmentPlan: data?.treatmentPlan ?? '',
        // CV 365 III.31.1: optional free text (V63).
        treatmentResult: data?.treatmentResult ?? '',
        advice: data?.advice ?? '',
        summary: data?.summary ?? '',
        note: data?.note ?? '',
    };
}

export function sameConclusion(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}

/** UC-56 step 6 on the client: MSG02, MSG64. */
export function validateConclusion(form) {
    const errors = {};
    REQUIRED_TEXT.forEach((key) => {
        if (!form[key].trim()) errors[key] = MSG.required(LABELS[key]);
    });
    if (!form.main) errors.main = MSG.MAIN_REQUIRED;
    else if (form.secondary.some((item) => item.code === form.main.code)) errors.secondary = MSG.MAIN_REQUIRED;
    if (form.secondary.length > LIMITS.secondary) errors.secondary = MSG.TOO_MANY_SECONDARY;
    return errors;
}

// Chan doan (CV 365 III.13) khong nhap tay nua: ghep ten benh chinh roi cac benh kem theo,
// vd "Viêm ruột do Salmonella; Viêm ruột do vi khuẩn Yersinia enterocolitica".
export function diagnosisText(form) {
    return [form.main, ...form.secondary]
        .map((item) => item?.name?.trim())
        .filter(Boolean)
        .join('; ');
}

export function toPayload(form, version, confirmDiscouragedMain = false) {
    const text = (value) => value.trim() || null;
    return {
        diagnosis: diagnosisText(form),
        mainIcd10Code: form.main?.code ?? null,
        secondaryIcd10Codes: form.secondary.map((item) => item.code),
        treatmentPlan: form.treatmentPlan.trim(),
        treatmentResult: text(form.treatmentResult),
        advice: form.advice.trim(),
        summary: text(form.summary),
        note: text(form.note),
        confirmDiscouragedMain,
        version: version ?? null,
    };
}

const FIELD_OF = {
    diagnosis: 'main', treatmentPlan: 'treatmentPlan', advice: 'advice', summary: 'summary', note: 'note',
    treatmentResult: 'treatmentResult', secondaryIcd10Codes: 'secondary',
};

/** The picker holding `code` in the form sent: 'main', 'secondary' or null. */
function icdField(form, code) {
    if (!form || !code) return null;
    const upper = String(code).toUpperCase();
    if (form.main?.code?.toUpperCase() === upper) return 'main';
    if (form.secondary?.some((item) => item.code?.toUpperCase() === upper)) return 'secondary';
    return null;
}

/**
 * Where a save failure is shown: `fields` under the inputs, `message` at the top, `discouragedCode` asks MSG66
 * before saving again. Never the raw backend message. `form` is the form that was sent, to place an ICD-10 error
 * under the picker holding the code (MSG40, MSG110, MSG111).
 */
export function conclusionError(error, form = null) {
    const code = error?.errorResponse?.code;
    const details = error?.errorResponse?.details ?? {};
    const icdCode = details.icd10Code;
    switch (code) {
        case 'CONCLUSION_INVALID': {
            const field = FIELD_OF[details.field];
            const message = details.reason === 'TOO_MANY'
                ? MSG.TOO_MANY_SECONDARY
                : MSG.required(LABELS[field] ?? 'này');
            return { fields: field ? { [field]: message } : {}, message: MSG.CHECK_FIELDS };
        }
        case 'CONCLUSION_MAIN_DIAGNOSIS_REQUIRED':
            return { fields: { main: MSG.MAIN_REQUIRED }, message: MSG.MAIN_REQUIRED };
        case 'CONCLUSION_MAIN_DIAGNOSIS_NOT_ALLOWED':
            return { fields: { main: MSG.mainNotAllowed(icdCode) }, message: MSG.mainNotAllowed(icdCode) };
        case 'CONCLUSION_MAIN_DIAGNOSIS_DISCOURAGED':
            return { fields: {}, message: '', discouragedCode: icdCode };
        case 'CONCLUSION_DIAGNOSES_LOCKED':
            return { fields: {}, message: MSG.DIAGNOSES_LOCKED };
        case 'ICD10_INVALID':
        case 'ICD10_NOT_DETAILED':
        case 'ICD10_SEX_MISMATCH': {
            const message = `${icdCode ? `${icdCode}: ` : ''}${MSG[code]}`;
            const field = icdField(form, icdCode);
            return field ? { fields: { [field]: message }, message: MSG.CHECK_FIELDS } : { fields: {}, message };
        }
        case 'MEDICAL_RECORD_CLOSED':
            return { fields: {}, message: MSG.RECORD_CLOSED };
        case 'VISIT_NOT_IN_EXAMINATION':
            return { fields: {}, message: MSG.VISIT_CHANGED };
        case 'DOCTOR_OFF_DUTY':
        case 'ROOM_ASSIGNMENT_REQUIRED':
            return { fields: {}, message: MSG.OUTSIDE_ROOM_OR_SHIFT };
        case 'CONCURRENT_MODIFICATION':
            return { fields: {}, message: MSG.CONCURRENT_MODIFICATION };
        default:
            if (error?.status === 401) return { fields: {}, message: MSG.SESSION_EXPIRED };
            if (error?.status === 403) return { fields: {}, message: MSG.FORBIDDEN };
            return { fields: {}, message: MSG.SYSTEM_ERROR };
    }
}

/** UC-58 Close Medical Record: messages, retention categories and error mapping (docs/uc-58-close-medical-record.md). */

// BR-58-06, TT 33/2025/TT-BYT Phụ lục dòng 40, 44.
export const RETENTION_CATEGORIES = [
    ['STANDARD', 'Thông thường (10 năm)'],
    ['WORK_ACCIDENT', 'Tai nạn lao động (20 năm)'],
    ['TRAFFIC_ACCIDENT', 'Tai nạn giao thông (20 năm)'],
    ['PSYCHIATRIC', 'Tâm thần (20 năm)'],
];

export const CLOSE_MSG = {
    pendingParaclinical: (count) => `Không thể kết luận: còn ${count} dịch vụ cận lâm sàng chưa có kết quả.`, // MSG25
    CONFIRM: 'Sau khi xác nhận, kết luận và lịch hẹn sẽ bị khóa và lượt khám hoàn thành. Bạn có muốn tiếp tục không?', // MSG27
    PRESCRIPTION_NOT_ACCEPTED: 'Vui lòng gửi đơn thuốc thành công trước khi xác nhận kết luận.', // MSG67
    RECORD_CLOSED: 'Hồ sơ bệnh án đã đóng và không thể chỉnh sửa.', // MSG68
    CONCURRENT_MODIFICATION: 'Kết luận vừa được người khác cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    CONCLUSION_REQUIRED: 'Vui lòng lưu kết luận trước khi xác nhận.', // MSG129
    closed: (visitCode) => `Đã xác nhận kết luận. Lượt khám ${visitCode} đã hoàn thành.`, // MSG130
    INVALID_CATEGORY: 'Loại hồ sơ lưu trữ không đúng định dạng.', // MSG05
    SAVE_FIRST: 'Lưu các thay đổi của kết luận trước khi xác nhận.',
    NOT_CONCLUDABLE: 'Lượt khám chưa thể kết luận: bệnh nhân không còn đang khám hoặc chưa đủ kết quả cận lâm sàng.',
    OUTSIDE_ROOM_OR_SHIFT: 'Bạn không có ca làm việc vào lúc này. Bạn chỉ xem được danh sách, không gọi được bệnh nhân mới.', // MSG48
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
};

/** The blocking reasons of a close check, as messages; empty when the record can be closed. */
export function closureProblems(check) {
    if (!check) return [];
    const problems = [];
    if (!check.conclusionSaved) problems.push({ key: 'conclusion', message: CLOSE_MSG.CONCLUSION_REQUIRED });
    if (check.pendingParaclinicalCount > 0) {
        problems.push({ key: 'paraclinical', message: CLOSE_MSG.pendingParaclinical(check.pendingParaclinicalCount) });
    }
    if (check.prescriptionStatus && check.prescriptionStatus !== 'ACCEPTED') {
        problems.push({ key: 'prescription', message: CLOSE_MSG.PRESCRIPTION_NOT_ACCEPTED });
    }
    return problems;
}

/** A confirmation failure as a Vietnamese message; never the raw backend message. */
export function closeError(error) {
    const code = error?.errorResponse?.code;
    const details = error?.errorResponse?.details ?? {};
    switch (code) {
        case 'CLOSE_CONCLUSION_REQUIRED':
            return { key: 'conclusion', message: CLOSE_MSG.CONCLUSION_REQUIRED };
        case 'CLOSE_PARACLINICAL_RESULTS_PENDING':
            return { key: 'paraclinical', message: CLOSE_MSG.pendingParaclinical(details.count ?? '') };
        case 'PRESCRIPTION_NOT_ACCEPTED':
            return { key: 'prescription', message: CLOSE_MSG.PRESCRIPTION_NOT_ACCEPTED };
        case 'CLOSE_INVALID':
            return { key: 'category', message: CLOSE_MSG.INVALID_CATEGORY };
        case 'MEDICAL_RECORD_CLOSED':
            return { key: 'closed', message: CLOSE_MSG.RECORD_CLOSED };
        case 'CONCURRENT_MODIFICATION':
            return { key: 'stale', message: CLOSE_MSG.CONCURRENT_MODIFICATION };
        case 'VISIT_NOT_IN_EXAMINATION':
            return { key: 'visit', message: CLOSE_MSG.NOT_CONCLUDABLE };
        case 'DOCTOR_OFF_DUTY':
        case 'ROOM_ASSIGNMENT_REQUIRED':
            return { key: 'duty', message: CLOSE_MSG.OUTSIDE_ROOM_OR_SHIFT };
        default:
            if (error?.status === 401) return { key: 'session', message: CLOSE_MSG.SESSION_EXPIRED };
            if (error?.status === 403) return { key: 'forbidden', message: CLOSE_MSG.FORBIDDEN };
            return { key: 'system', message: CLOSE_MSG.SYSTEM_ERROR };
    }
}
