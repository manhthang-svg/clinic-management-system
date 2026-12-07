import { MSG12, MSG80, MSG102, msg56 } from '../visits/useVisitForm';

/** UC-47 Perform Clinical Examination: client-side checks and messages (feedback only; the backend decides). */

export const ORGAN_FIELDS = [
    ['organExam', 'Bộ phận'],
];

export const notesKey = (key) => `${key}Notes`;

// BR-94: nơi giới thiệu "Y tế" (TT 32/2023/TT-BYT mẫu 15/BV1 mục I.13).
export const REFERRAL_HEALTH_FACILITY = 'CO_SO_Y_TE';

/**
 * Khoảng giá trị BR-98; nhãn, đơn vị, nhỏ nhất, lớn nhất.
 * Nguồn: từ điển chỉ số của ricu (Bennett et al., GigaScience 2023, doi:10.1093/gigascience/giad041).
 */
export const VITAL_RULES = {
    pulse: ['Mạch', 'lần/phút', 0, 300],
    temperature: ['Nhiệt độ', '°C', 32, 42],
    systolic: ['Huyết áp tâm thu', 'mmHg', 0, 300],
    diastolic: ['Huyết áp tâm trương', 'mmHg', 0, 200],
    respiratoryRate: ['Nhịp thở', 'lần/phút', 0, 120],
    weight: ['Cân nặng', 'kg', 1, 500],
    height: ['Chiều cao', 'cm', 10, 230],
    spo2: ['SpO₂', '%', 50, 100],
};

export const HISTORY_TYPE_LABELS = {
    PERSONAL: 'Tiền sử',
    DRUG_ALLERGY: 'Dị ứng thuốc',
};

// UC-47 and the SRS message catalogue: field names use the labels shown on this screen.
export const MSG = {
    required: (field) => `${field} là bắt buộc.`, // MSG02
    tooLong: (max) => `Vượt quá độ dài tối đa ${max.toLocaleString('vi-VN')} ký tự.`, // MSG08
    lengthBetween: (field, min, max) => `${field} phải có từ ${min} đến ${max.toLocaleString('vi-VN')} ký tự.`,
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    OUTSIDE_ROOM_OR_SHIFT: 'Bạn không được phân công phòng khám này hoặc đang ngoài ca trực.', // MSG48 (UC-47)
    UNSAVED_CHANGES: 'Bạn có các thay đổi chưa được lưu. Bạn có muốn loại bỏ những thay đổi này không?', // MSG38
    RECORD_CLOSED: 'Hồ sơ bệnh án đã đóng và không thể chỉnh sửa.', // MSG68
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
    NETWORK_ERROR: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.', // MSG96
    VITALS_REQUIRED: 'Cần nhập ít nhất một chỉ số sinh hiệu hợp lệ.', // MSG96
    vitalOutOfRange: ([label, unit, min, max]) =>
        `${label} phải trong khoảng ${min.toLocaleString('vi-VN')}–${max.toLocaleString('vi-VN')} ${unit}.`, // MSG97
    DIASTOLIC_NOT_BELOW_SYSTOLIC: 'Huyết áp tâm trương phải nhỏ hơn huyết áp tâm thu.', // MSG97
    DIAGNOSIS_REQUIRED: 'Chẩn đoán ban đầu (ICD-10) là bắt buộc.', // MSG02
    // ASSUMPTION wording: no catalogue message for a diagnosis outside ICD-10.
    DIAGNOSIS_NOT_ICD10: 'Chẩn đoán ban đầu phải là bệnh trong danh mục ICD-10. Vui lòng chọn mã từ danh sách.',
    ICD10_NOT_SELECTED: 'Chưa chọn mã ICD-10. Hãy chọn một bệnh trong danh sách gợi ý hoặc xóa chữ đang nhập.',
    ICD10_INVALID: 'Mã ICD-10 đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.', // MSG40
    ICD10_NOT_DETAILED: 'Mã ICD-10 đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.', // MSG40
    ICD10_SEX_MISMATCH: 'Mã ICD-10 đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.', // MSG40
    NOT_IN_EXAMINATION: 'Lượt khám không còn ở trạng thái đang khám.',
    VISIT_NOT_FOUND: 'Không tìm thấy lượt khám.',
    CONCURRENT_MODIFICATION: 'Hồ sơ khám lâm sàng vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    INVALID_DATA: 'Dữ liệu khám chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.',
    CHECK_FIELDS: 'Vui lòng kiểm tra các trường được đánh dấu.',
    REFERRAL_DIAGNOSIS_REQUIRED: 'Chẩn đoán của nơi giới thiệu phải có từ 2 đến 1.000 ký tự.', // BR-129
};

const CODE_MESSAGES = {
    FORBIDDEN: MSG.FORBIDDEN,
    DOCTOR_OFF_DUTY: MSG.OUTSIDE_ROOM_OR_SHIFT,
    ROOM_ASSIGNMENT_REQUIRED: MSG.OUTSIDE_ROOM_OR_SHIFT,
    MEDICAL_RECORD_CLOSED: MSG.RECORD_CLOSED,
    VISIT_NOT_IN_EXAMINATION: MSG.NOT_IN_EXAMINATION,
    VISIT_NOT_FOUND: MSG.VISIT_NOT_FOUND,
    PATIENT_NOT_FOUND: MSG.VISIT_NOT_FOUND,
    NOT_FOUND: MSG.VISIT_NOT_FOUND,
    CONCURRENT_MODIFICATION: MSG.CONCURRENT_MODIFICATION,
    VITAL_SIGNS_REQUIRED: MSG.VITALS_REQUIRED,
    VITAL_SIGNS_INVALID: MSG.CHECK_FIELDS,
    PRELIMINARY_DIAGNOSIS_REQUIRED: MSG.DIAGNOSIS_REQUIRED,
    PRELIMINARY_DIAGNOSIS_NOT_ICD10: MSG.DIAGNOSIS_NOT_ICD10,
    REFERRAL_DIAGNOSIS_REQUIRED: MSG.REFERRAL_DIAGNOSIS_REQUIRED,
    ICD10_INVALID: MSG.ICD10_INVALID,
    ICD10_NOT_DETAILED: MSG.ICD10_NOT_DETAILED,
    ICD10_SEX_MISMATCH: MSG.ICD10_SEX_MISMATCH,
    CLINICAL_EXAMINATION_INVALID: MSG.INVALID_DATA,
    REQUEST_VALIDATION_FAILED: MSG.INVALID_DATA,
};

/** Page-level Vietnamese message for an API failure; never the raw backend message. */
export function examinationErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (CODE_MESSAGES[code]) return CODE_MESSAGES[code];
    if (error?.status === 401) return MSG.SESSION_EXPIRED;
    if (error?.status === 403) return MSG.FORBIDDEN;
    if (error?.name === 'ApiError' && error?.status == null) return MSG.NETWORK_ERROR;
    return MSG.SYSTEM_ERROR;
}

const API_FIELDS = {
    reasonForVisit: 'reason', referralDiagnosis: 'referralDiagnosis', presentIllness: 'progression', generalFinding: 'generalExam',
    preliminaryDiagnosis: 'preliminaryDiagnosis', preliminaryDiagnosisIcd10Code: 'icd10',
    treatmentCarePerformed: 'treatment',
};

/** Field errors the backend reported, mapped to form keys; `sentOrgans` is the payload's organ-key order. */
export function fieldErrorsFromApi(error) {
    const code = error?.errorResponse?.code;
    if (code === 'PRELIMINARY_DIAGNOSIS_REQUIRED') return { preliminaryDiagnosis: MSG.DIAGNOSIS_REQUIRED };
    if (code === 'PRELIMINARY_DIAGNOSIS_NOT_ICD10') return { preliminaryDiagnosis: MSG.DIAGNOSIS_NOT_ICD10 };
    if (code === 'REFERRAL_DIAGNOSIS_REQUIRED') return { referralDiagnosis: MSG.REFERRAL_DIAGNOSIS_REQUIRED };
    if (code === 'ICD10_INVALID' || code === 'ICD10_NOT_DETAILED' || code === 'ICD10_SEX_MISMATCH') {
        return { preliminaryDiagnosis: MSG[code] };
    }
    if (code === 'VITAL_SIGNS_REQUIRED') return { vitals: MSG.VITALS_REQUIRED };
    const details = error?.errorResponse?.details;
    if (code !== 'REQUEST_VALIDATION_FAILED' || !details || typeof details !== 'object') return {};
    const errors = {};
    Object.keys(details).forEach((path) => {
        if (path.startsWith('vitalSigns')) errors.vitals = MSG.CHECK_FIELDS;
        else if (path === 'organFinding') errors.organExam = MSG.INVALID_DATA;
        else if (API_FIELDS[path]) errors[API_FIELDS[path]] = MSG.INVALID_DATA;
    });
    return errors;
}

function checkLength(errors, key, value, label, min, max, required) {
    const text = value.trim();
    if (!text) {
        if (required) errors[key] = MSG.required(label);
        return;
    }
    if (text.length > max) errors[key] = MSG.tooLong(max);
    else if (text.length < min) errors[key] = MSG.lengthBetween(label, min, max);
}

/**
 * Mirrors the backend rules for the chosen action (AF-01 draft vs. AF-04/AF-05 continue). `pendingIcdQuery` is the
 * text left in the ICD-10 search box: it is never saved, so any such text blocks saving until a code is picked.
 */
export function validateExamination(form, mode, pendingIcdQuery = '') {
    const errors = {};
    checkLength(errors, 'reason', form.reason, 'Lý do khám / triệu chứng chính', 2, 1000, true);
    // BR-129: only a visit referred by a health facility carries the referral diagnosis.
    if (form.referralSource === REFERRAL_HEALTH_FACILITY) {
        checkLength(errors, 'referralDiagnosis', form.referralDiagnosis ?? '', 'Chẩn đoán của nơi giới thiệu',
            2, 1000, true);
    }
    checkLength(errors, 'generalExam', form.generalExam, 'Toàn thân', 0, 4000, false);

    const entered = Object.keys(VITAL_RULES).filter((key) => String(form[key] ?? '').trim() !== '');
    if (entered.length === 0) errors.vitals = MSG.VITALS_REQUIRED;
    entered.forEach((key) => {
        const value = Number(form[key]);
        const [, , min, max] = VITAL_RULES[key];
        if (!Number.isFinite(value) || value < min || value > max) errors[key] = MSG.vitalOutOfRange(VITAL_RULES[key]);
    });
    if (!errors.systolic && !errors.diastolic && entered.includes('systolic') && entered.includes('diastolic')
        && Number(form.diastolic) >= Number(form.systolic)) {
        errors.diastolic = MSG.DIASTOLIC_NOT_BELOW_SYSTOLIC;
    }

    ORGAN_FIELDS.forEach(([key, label]) => {
        const hasNotes = form[notesKey(key)].trim() !== '';
        checkLength(errors, key, form[key], `Kết quả khám ${label.toLocaleLowerCase('vi')}`, 2, 2000, hasNotes);
        checkLength(errors, notesKey(key), form[notesKey(key)], 'Ghi chú', 0, 500, false);
    });

    if (mode === 'CONTINUE') {
        if (!form.diagnoses?.length) errors.preliminaryDiagnosis = MSG.DIAGNOSIS_REQUIRED;
    }
    if (pendingIcdQuery.trim()) errors.preliminaryDiagnosis = MSG.ICD10_NOT_SELECTED;
    return errors;
}

/** UC-39 item edited during the examination. */
export function validateHistory(draft) {
    const errors = {};
    checkLength(errors, 'content', draft.content, 'Nội dung', 2, 2000, true);
    checkLength(errors, 'notes', draft.notes, 'Ghi chú', 0, 500, false);
    return errors;
}

// UC-39: tien su benh chia 2 nhom Ban than / Gia dinh, moi dong la 1 muc

export const FAMILY_CATEGORY = 'FAMILY';
export const DEFAULT_SELF_CATEGORY = 'OTHER';

export const ENTRY_MAX_LENGTH = 255;
export const HISTORY_MAX_LENGTH = 2000;

export const MESSAGES = {
    saved: 'Tiền sử bệnh cập nhật thành công.', // MSG03
    readOnly: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    recordClosed: 'Hồ sơ bệnh án đã đóng và không thể chỉnh sửa.', // MSG68
    changedByOthers: 'Tiền sử bệnh vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    sessionExpired: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    systemError: 'Không thể lưu tiền sử bệnh do lỗi hệ thống. Vui lòng thử lại sau.', // MSG99
    loadError: 'Không thể tải tiền sử bệnh. Vui lòng thử lại.',
    invalid: 'Thông tin tiền sử bệnh chưa hợp lệ. Vui lòng kiểm tra lại.',
    discard: 'Bạn có các thay đổi chưa được lưu. Bạn có muốn loại bỏ những thay đổi này không?', // MSG38
    lineTooLong: (max) => `Mỗi dòng không vượt quá ${max} ký tự.`, // MSG08
    tooLong: (max) => `Vượt quá độ dài tối đa ${max} ký tự.`, // MSG08
};

const isFamily = (item) => item.category === FAMILY_CATEGORY;

// tach tien su da luu thanh 2 nhom Ban than / Gia dinh
export function groupHistory(data) {
    const history = data?.history ?? [];
    return {
        self: history.filter((item) => !isFamily(item)).map((item) => item.content ?? ''),
        family: history.filter(isFamily).map((item) => item.content ?? ''),
    };
}

export function emptyDraft() {
    return { self: '', family: '' };
}

// tao ban nhap (2 o text) tu du lieu da luu
export function draftFrom(data) {
    if (!data) return emptyDraft();
    const { self, family } = groupHistory(data);
    return { self: self.join('\n'), family: family.join('\n') };
}

// tach text thanh tung dong, bo dong rong
function linesOf(text) {
    return text.split('\n').map((line) => line.trim()).filter(Boolean);
}

// kiem tra: moi dong toi da 255 ky tu, tong toi da 2000 ky tu
export function validateDraft(draft) {
    const errors = {};
    const self = linesOf(draft.self);
    const family = linesOf(draft.family);
    if (self.some((line) => line.length > ENTRY_MAX_LENGTH)) errors.self = MESSAGES.lineTooLong(ENTRY_MAX_LENGTH);
    if (family.some((line) => line.length > ENTRY_MAX_LENGTH)) errors.family = MESSAGES.lineTooLong(ENTRY_MAX_LENGTH);
    const total = [...self, ...family].reduce((sum, line) => sum + line.length, 0);
    if (total > HISTORY_MAX_LENGTH) errors.history = MESSAGES.tooLong(HISTORY_MAX_LENGTH);
    return errors;
}

// tao request luu: dong cu giu nhom cu, dong moi vao nhom Khac
// di ung khong sua o day nen gui lai nguyen nhu cu
export function toRequest(draft, data) {
    const stored = new Map((data?.history ?? []).filter((item) => !isFamily(item))
        .map((item) => [(item.content ?? '').trim(), item.category]));
    return {
        history: [
            ...linesOf(draft.self).map((content) => ({ category: stored.get(content) ?? DEFAULT_SELF_CATEGORY, content })),
            ...linesOf(draft.family).map((content) => ({ category: FAMILY_CATEGORY, content })),
        ],
        allergies: (data?.allergies ?? []).map((item) => ({
            drug: item.drug,
            reaction: item.reaction ?? null,
            severity: item.severity ?? null,
        })),
        noKnownDrugAllergy: Boolean(data?.noKnownDrugAllergy),
        lastUpdatedAt: data?.updatedAt ?? null,
    };
}

// ban nhap co bi sua khong
export function isSameDraft(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}

// doi loi luu thanh thong bao tieng Viet
export function saveErrorMessage(error) {
    const code = error?.errorResponse?.code;
    if (error?.status === 401) return MESSAGES.sessionExpired;
    if (error?.status === 403) return MESSAGES.readOnly;
    if (code === 'MEDICAL_RECORD_CLOSED') return MESSAGES.recordClosed;
    if (code === 'CONCURRENT_MODIFICATION') return MESSAGES.changedByOthers;
    if (error?.status === 400) return MESSAGES.invalid;
    return MESSAGES.systemError;
}

// thong bao khi chi duoc xem (khong dang kham / benh an da dong)
export function readOnlyMessage(reason) {
    if (reason === 'MEDICAL_RECORD_CLOSED') return MESSAGES.recordClosed;
    if (reason) return MESSAGES.readOnly;
    return '';
}

// UC-48 Transfer Patient to Another Room: validation and Vietnamese messages.

export const REASON_MIN = 5;
export const REASON_MAX = 500;
export const NOTES_MAX = 500;

export const TRANSFER_MESSAGES = {
    transferred: (roomName, queueNumber) => `Đã chuyển bệnh nhân đến ${roomName}. Số thứ tự mới: ${queueNumber}.`, // MSG24
    reasonRequired: 'Vui lòng nhập lý do.', // MSG31
    reasonLength: `Lý do phải có từ ${REASON_MIN} đến ${REASON_MAX} ký tự.`, // MSG95
    roomRequired: 'Vui lòng chọn phòng chuyển đến.',
    outsideShift: 'Bạn không có ca làm việc vào lúc này. Bạn chỉ xem được danh sách, không gọi được bệnh nhân mới.', // MSG48
    roomNotEligible: msg56, // MSG53
    recordOpened: 'Không thể chuyển bệnh nhân vì hồ sơ bệnh án của lượt khám này đã được mở.', // MSG56
    visitChanged: 'Lượt khám vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75 ("Lượt khám")
    sessionExpired: MSG12,
    systemError: MSG80,
    // ASSUMPTION wording: the Doctor confirms the room before the transfer is sent (no catalogue message).
    confirmTransfer: (patientName, roomLabel) =>
        `Chuyển bệnh nhân ${patientName} sang ${roomLabel}? Lượt khám sẽ trở về "Chờ khám" ở phòng mới với số thứ tự mới.`,
    unsavedChanges: 'Bạn có các thay đổi chưa được lưu. Bạn có muốn loại bỏ những thay đổi này không?', // MSG38
    noEligibleRoom: MSG102, // AF-03
    loadRoomsError: MSG80,
};

/** Field errors before sending; the backend checks the same rules again (BR-97). */
export function validateTransfer({ toRoomId, reason, notes }) {
    const errors = {};
    if (!toRoomId) errors.toRoomId = TRANSFER_MESSAGES.roomRequired;
    const trimmed = reason.trim();
    if (!trimmed) errors.reason = TRANSFER_MESSAGES.reasonRequired;
    else if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) errors.reason = TRANSFER_MESSAGES.reasonLength;
    if (notes.length > NOTES_MAX) errors.notes = `Vượt quá độ dài tối đa ${NOTES_MAX} ký tự.`; // MSG08
    return errors;
}

/**
 * Where an API failure is shown: `field` errors stay under the field, the rest is a page-level message.
 * `ends` means the visit can no longer be transferred from this screen; `reloadVisit` asks the page to reload the
 * visit details (EF-04). Never shows the raw backend message.
 */
export function transferError(error, roomName) {
    const code = error?.errorResponse?.code;
    switch (code) {
        case 'TRANSFER_REASON_INVALID':
        case 'REQUEST_VALIDATION_FAILED':
            return { field: 'reason', message: TRANSFER_MESSAGES.reasonLength };
        case 'TRANSFER_ROOM_NOT_ELIGIBLE':
            return { field: 'toRoomId', message: TRANSFER_MESSAGES.roomNotEligible(roomName), reloadRooms: true };
        case 'MEDICAL_RECORD_ALREADY_OPENED':
            return { message: TRANSFER_MESSAGES.recordOpened, ends: true };
        case 'VISIT_NOT_TRANSFERABLE':
        case 'CONCURRENT_MODIFICATION':
        case 'VISIT_NOT_FOUND':
            return { message: TRANSFER_MESSAGES.visitChanged, ends: true, reloadVisit: true };
        case 'DOCTOR_OFF_DUTY':
        case 'ROOM_ASSIGNMENT_REQUIRED':
            return { message: TRANSFER_MESSAGES.outsideShift, ends: true };
        default:
            if (error?.status === 401) return { message: TRANSFER_MESSAGES.sessionExpired, ends: true };
            return { message: TRANSFER_MESSAGES.systemError };
    }
}
