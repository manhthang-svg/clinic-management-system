

/** UC-59 Prescribe Medication: form rules and messages (feedback only; the backend decides). */

// BR-107 / I1-D45 and the V55 column sizes, as the backend.
export const LIMITS = {
    quantity: 9999, timesPerDay: 24, days: 90, daysWithoutLongTerm: 30, dose: 50, usage: 255, notes: 2000,
};

// Message texts of docs/uc-59-e-prescription.md; MSG106-MSG119 are ASSUMPTION wording there.
export const MSG = {
    required: (field) => `${field} là bắt buộc.`, // MSG02
    tooLong: (max) => `Vượt quá độ dài tối đa ${max.toLocaleString('vi-VN')} ký tự.`, // MSG08
    SAVED: 'Đơn thuốc cập nhật thành công.', // MSG03
    NO_LINE: 'Vui lòng thêm ít nhất một thuốc vào đơn.', // MSG02
    QUANTITY: `Số lượng phải là số nguyên từ 1 đến ${LIMITS.quantity.toLocaleString('vi-VN')}.`, // MSG05
    // Viên/Gói/Ống: lieu chi la so (khong kem don vi); SL tu tinh lam tron len
    DOSE_INVALID: 'Liều mỗi lần phải là số lớn hơn 0, tối đa 2 chữ số thập phân (ví dụ: 1; 0,5 hoặc 1/2), không ghi đơn vị.',
    // BR-107: cach dung 2-255 ky tu
    USAGE_SHORT: 'Cách dùng phải có từ 2 đến 255 ký tự.',
    TIMES: `Số lần mỗi ngày từ 1 đến ${LIMITS.timesPerDay}.`,
    DAYS: `Số ngày dùng từ 1 đến ${LIMITS.days}.`,
    LONG_TERM: `Số ngày dùng tối đa ${LIMITS.daysWithoutLongTerm} ngày. Chỉ kê đến ${LIMITS.days} ngày khi chẩn đoán thuộc danh mục bệnh được kê dài ngày.`, // MSG114
    // AF-05 shows "Bệnh được kê dài ngày: {disease}"; the response has no disease name yet, so the rule is stated.
    LONG_TERM_ALLOWED: `Chẩn đoán thuộc danh mục bệnh được kê dài ngày: được kê đến ${LIMITS.days} ngày.`,
    DUPLICATE: 'Thuốc này đã có trong đơn.',
    MEDICINE_INACTIVE: (name) => `${name ? `Thuốc ${name}` : 'Thuốc'} đã chọn hiện không còn khả dụng. Vui lòng chọn mục khác.`, // MSG40
    MEDICINE_NOT_ORDINARY: (name) => `${name || 'Thuốc đã chọn'} không còn thuộc nhóm thuốc thông thường nên không kê được. Vui lòng chọn thuốc khác.`, // MSG106
    CONCLUSION_REQUIRED: 'Lưu kết luận với chẩn đoán bệnh chính trước khi kê đơn.', // MSG113
    SENT: 'Đơn thuốc đã gửi thành công nên không sửa hoặc xóa được.', // MSG115
    DELETE_CONFIRM: (code) => `Xóa đơn thuốc này? Mã đơn ${code} sẽ không dùng lại.`, // MSG109
    // ASSUMPTION: UC-59 AF-03 names no message after the deletion.
    DELETED: 'Đã xóa đơn thuốc.',
    LINK_CODE_MISSING: (item) => `Chưa có mã liên thông ${item}. Vui lòng liên hệ quản trị viên.`, // MSG116
    PRESCRIBER: 'bác sĩ',
    FACILITY: 'đơn thuốc của cơ sở khám chữa bệnh',
    CHILD_DATA_MISSING: (item) => `Trẻ dưới 72 tháng tuổi cần có ${item} trước khi gửi đơn thuốc.`, // MSG107
    RECORD_CLOSED: 'Hồ sơ bệnh án đã đóng hoặc bị khóa, không thể chỉnh sửa.', // MSG68
    NOT_ALLOWED: 'Lượt khám chưa thể kê đơn: bệnh nhân không còn đang khám hoặc chưa đủ kết quả cận lâm sàng.',
    OUTSIDE_ROOM_OR_SHIFT: 'Bạn không được phân công phòng khám này hoặc đang ngoài ca trực.', // MSG48
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.', // MSG13
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.', // MSG12
    CONCURRENT_MODIFICATION: 'Đơn thuốc vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
    CHECK_FIELDS: 'Vui lòng kiểm tra các trường được đánh dấu.',
};

const LABELS = {
    dosePerTime: 'Liều mỗi lần', timesPerDay: 'Số lần/ngày', days: 'Số ngày', quantity: 'Số lượng', usage: 'Cách dùng',
    medicine: 'Thuốc',
};

/** A new line for a medicine picked from the catalog search. */
export function newLine(medicine) {
    return {
        medicineId: medicine.id, code: medicine.code, name: medicine.name, activeIngredient: medicine.activeIngredient,
        strength: medicine.strength, route: medicine.route, unit: medicine.unit,
        dosePerTime: '', timesPerDay: '', days: '', quantity: '', usage: '', note: '', quantityEdited: false,
    };
}

export function formFromResponse(data) {
    return {
        lines: (data?.lines ?? []).map((line) => ({
            ...line,
            timesPerDay: String(line.timesPerDay ?? ''),
            days: String(line.days ?? ''),
            quantity: line.quantity == null ? '' : String(Number(line.quantity)),
            note: line.note ?? '',
            quantityEdited: true,
        })),
        notes: data?.notes ?? '',
        advice: data?.advice ?? '',
    };
}

export function samePrescription(left, right) {
    const strip = (form) => ({ ...form, lines: form.lines.map(({ quantityEdited: _ignored, ...line }) => line) });
    return JSON.stringify(strip(left)) === JSON.stringify(strip(right));
}

// Don vi dung nguyen 1 don vi moi lan nen SL tu tinh duoc; don vi khac (Tuýp, Lọ, Chai...) bac si tu nhap SL (giong backend)
const COUNTED_UNITS = ['viên', 'gói', 'ống'];

export function isCountedUnit(line) {
    return COUNTED_UNITS.includes(String(line.unit ?? '').normalize('NFC').trim().toLocaleLowerCase('vi'));
}

// so luong moi lan dung: so > 0, toi da 2 chu so thap phan ("0,5", "1.5") hoac phan so ("1/2"); khong kem don vi
export function doseValue(line) {
    const text = String(line.dosePerTime ?? '').trim();
    let value = null;
    const decimal = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text);
    if (decimal) {
        value = Number(`${decimal[1]}.${decimal[2] ?? '0'}`);
    } else {
        const fraction = /^(\d{1,6})\s*\/\s*(\d{1,6})$/.exec(text);
        if (fraction && Number(fraction[2]) > 0) value = Number(fraction[1]) / Number(fraction[2]);
    }
    return value > 0 ? value : null;
}

// SL = lieu x lan/ngay x so ngay, lam tron LEN thanh so nguyen (0,5 x 1 x 3 = 1,5 -> 2); toFixed bo sai so so thuc
export function suggestedQuantity(line) {
    if (!isCountedUnit(line)) return null;
    const dose = doseValue(line);
    if (dose == null) return null;
    const times = Number(line.timesPerDay);
    const days = Number(line.days);
    if (!(times > 0) || !(days > 0)) return null;
    const quantity = Math.ceil(Number((dose * times * days).toFixed(6)));
    return quantity <= LIMITS.quantity ? quantity : null;
}

// Viên/Gói/Ống: lieu hien kem don vi tinh: "0,5" -> "0,5 viên"; don cu da ghi kem don vi ("1 viên") giu nguyen.
// Don vi khac: giu nguyen chu bac si ghi ("2 nhát mỗi bên mũi").
export function doseLabel(line) {
    const dose = String(line.dosePerTime ?? '').trim();
    const unit = String(line.unit ?? '').trim().toLocaleLowerCase('vi');
    return isCountedUnit(line) && doseValue(line) != null ? `${dose} ${unit}` : dose;
}

// SL gui di: so dang hien o o SL (Viên/Gói/Ống tinh san, bac si co the sua; don vi khac bac si nhap)
function lineQuantity(line) {
    const text = String(line.quantity ?? '').trim();
    return text ? Number(text) : null;
}

const wholeBetween = (value, min, max) => /^\d+$/.test(String(value).trim()) && Number(value) >= min && Number(value) <= max;

/** UC-59 step 4 on the client; errors keyed `lines.<index>.<field>`, `lines`, `notes`, `advice`. */
export function validatePrescription(form, longTermAllowed) {
    const errors = {};
    if (!form.lines.length) errors.lines = MSG.NO_LINE;
    form.lines.forEach((line, index) => {
        const key = (field) => `lines.${index}.${field}`;
        const dose = line.dosePerTime.trim();
        if (!dose) errors[key('dosePerTime')] = MSG.required(LABELS.dosePerTime);
        else if (dose.length > LIMITS.dose) errors[key('dosePerTime')] = MSG.tooLong(LIMITS.dose);
        else if (isCountedUnit(line) && doseValue(line) == null) errors[key('dosePerTime')] = MSG.DOSE_INVALID;
        if (!String(line.timesPerDay).trim()) errors[key('timesPerDay')] = MSG.required(LABELS.timesPerDay);
        else if (!wholeBetween(line.timesPerDay, 1, LIMITS.timesPerDay)) errors[key('timesPerDay')] = MSG.TIMES;
        if (!String(line.days).trim()) errors[key('days')] = MSG.required(LABELS.days);
        else if (!wholeBetween(line.days, 1, LIMITS.days)) errors[key('days')] = MSG.DAYS;
        else if (Number(line.days) > LIMITS.daysWithoutLongTerm && !longTermAllowed) errors[key('days')] = MSG.LONG_TERM;
        // Viên/Gói/Ống: SL dien san tu lieu, de trong khi tich vuot 9.999 thi bao vuot gioi han thay vi bat buoc
        const timesValid = wholeBetween(line.timesPerDay, 1, LIMITS.timesPerDay);
        const daysValid = wholeBetween(line.days, 1, LIMITS.days);
        const overLimit = isCountedUnit(line) && doseValue(line) != null && timesValid && daysValid
            && suggestedQuantity(line) == null;
        if (!String(line.quantity).trim()) {
            errors[key('quantity')] = overLimit ? MSG.QUANTITY : MSG.required(LABELS.quantity);
        } else if (!wholeBetween(line.quantity, 1, LIMITS.quantity)) {
            errors[key('quantity')] = MSG.QUANTITY;
        }
        const usage = line.usage.trim();
        if (!usage) errors[key('usage')] = MSG.required(LABELS.usage);
        else if (usage.length < 2) errors[key('usage')] = MSG.USAGE_SHORT;
        else if (usage.length > LIMITS.usage) errors[key('usage')] = MSG.tooLong(LIMITS.usage);
    });
    if (form.notes.trim().length > LIMITS.notes) errors.notes = MSG.tooLong(LIMITS.notes);
    if (form.advice.trim().length > LIMITS.notes) errors.advice = MSG.tooLong(LIMITS.notes);
    return errors;
}

export function toPayload(form, version) {
    const text = (value) => value.trim() || null;
    return {
        lines: form.lines.map((line) => ({
            medicineId: line.medicineId,
            quantity: lineQuantity(line),
            dosePerTime: line.dosePerTime.trim(),
            timesPerDay: Number(line.timesPerDay),
            days: Number(line.days),
            usage: line.usage.trim(),
            note: text(line.note),
        })),
        notes: text(form.notes),
        advice: text(form.advice),
        version: version ?? null,
    };
}

const REASON_MESSAGES = {
    quantity: MSG.QUANTITY, timesPerDay: MSG.TIMES, days: MSG.DAYS,
};

/**
 * Where a save failure is shown: `fields` under the inputs, `message` at the top. Never the raw backend message.
 */
export function prescriptionError(error) {
    const code = error?.errorResponse?.code;
    const details = error?.errorResponse?.details ?? {};
    const lineKey = (field) => (details.line == null ? field : `lines.${details.line}.${field}`);
    switch (code) {
        case 'PRESCRIPTION_INVALID': {
            if (details.field === 'lines') return { fields: { lines: MSG.NO_LINE }, message: MSG.NO_LINE };
            let message = MSG.required(LABELS[details.field] ?? 'này');
            if (details.reason === 'RANGE') message = REASON_MESSAGES[details.field] ?? MSG.CHECK_FIELDS;
            if (details.reason === 'TOO_LONG') message = MSG.tooLong(details.field === 'usage' ? LIMITS.usage
                : details.field === 'dosePerTime' ? LIMITS.dose : LIMITS.notes);
            if (details.reason === 'DUPLICATE') message = MSG.DUPLICATE;
            if (details.reason === 'INVALID' && details.field === 'dosePerTime') message = MSG.DOSE_INVALID;
            if (details.reason === 'TOO_SHORT' && details.field === 'usage') message = MSG.USAGE_SHORT;
            return { fields: { [lineKey(details.field)]: message }, message: MSG.CHECK_FIELDS };
        }
        case 'PRESCRIPTION_LONG_TERM_NOT_ALLOWED':
            return { fields: { [lineKey('days')]: MSG.LONG_TERM }, message: MSG.LONG_TERM };
        case 'PRESCRIPTION_MEDICINE_UNAVAILABLE': {
            // EF-03: the line must be replaced; MSG106 when the medicine left the ordinary group, else MSG40.
            const message = details.reason === 'NOT_ORDINARY'
                ? MSG.MEDICINE_NOT_ORDINARY(details.medicineName)
                : MSG.MEDICINE_INACTIVE(details.medicineName);
            return { fields: { [lineKey('medicine')]: message }, message };
        }
        case 'PRESCRIPTION_CONCLUSION_REQUIRED':
            return { fields: {}, message: MSG.CONCLUSION_REQUIRED };
        case 'PRESCRIPTION_ALREADY_SENT':
            return { fields: {}, message: MSG.SENT };
        case 'PRESCRIBER_LINK_CODE_REQUIRED':
            return { fields: {}, message: MSG.LINK_CODE_MISSING(MSG.PRESCRIBER) };
        case 'FACILITY_LINK_CODE_REQUIRED':
            return { fields: {}, message: MSG.LINK_CODE_MISSING(MSG.FACILITY) };
        case 'MEDICAL_RECORD_CLOSED':
            return { fields: {}, message: MSG.RECORD_CLOSED };
        case 'VISIT_NOT_IN_EXAMINATION':
            return { fields: {}, message: MSG.NOT_ALLOWED };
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

/** UC-90 Submit e-Prescription: messages and error mapping of the send (docs/uc-59-e-prescription.md). */

// MSG86, MSG107, MSG133-MSG134. The national sign-in, "not added", address and usage messages have no MSG number yet
// (TBD); their wording is ASSUMPTION.
export const SUBMIT_MSG = {
    REMINDER: 'Sau khi gửi thành công, đơn thuốc và chẩn đoán không sửa được nữa.',
    ACCEPTED: (code) => `Đã gửi đơn thuốc ${code} thành công. Đơn thuốc đã được khóa.`, // MSG133
    REJECTED: 'Hệ thống đơn thuốc quốc gia từ chối đơn thuốc. Vui lòng sửa theo danh sách lỗi và gửi lại.', // MSG134
    NO_ANSWER: 'Không thể kết nối với Hệ thống đơn thuốc quốc gia. Vui lòng thử lại.', // MSG86
    CHILD_DATA: (item) => `Trẻ dưới 72 tháng tuổi cần có ${item} trước khi gửi đơn thuốc.`, // MSG107
    NOT_ADDED: 'Bác sĩ chưa được thêm vào cơ sở trên Hệ thống đơn thuốc quốc gia nên chưa gửi được đơn thuốc. Vui lòng liên hệ quản trị viên.',
    SIGN_IN_REQUIRED: 'Phiên liên thông đơn thuốc đã hết hạn hoặc chưa có. Vui lòng nhập mật khẩu liên thông đơn thuốc.',
    SIGN_IN_FAILED: (reason) => `Hệ thống đơn thuốc quốc gia từ chối đăng nhập${reason ? `: ${reason}` : '.'}`,
    ADDRESS_TOO_LONG: 'Địa chỉ của người bệnh dài quá 500 ký tự nên không gửi được. Vui lòng nhờ lễ tân rút gọn địa chỉ.',
    ACCOMPANYING_TOO_LONG: 'Thông tin người đưa trẻ đến khám dài quá 500 ký tự nên không gửi được. Vui lòng nhờ lễ tân rút gọn.',
    USAGE_TOO_LONG: (line) => `Cách dùng của thuốc thứ ${line} (gồm đường dùng và liều dùng) dài quá 500 ký tự. Vui lòng rút gọn.`,
    HISTORY_EMPTY: 'Đơn thuốc chưa được gửi lần nào.',
    // UC-92 (ASSUMPTION wording): the rejection, AF-01, and a resend that needs the corrections saved first.
    REJECTED_ATTEMPT: (attempt, time) => `Lần gửi ${attempt}, phản hồi lúc ${time}.`,
    CORRECT_ELSEWHERE: 'Nếu lỗi thuộc chẩn đoán kết luận, hãy sửa ở phần Kết luận; nếu lỗi thuộc mã liên thông bác sĩ, hãy liên hệ quản trị viên. Sau đó bấm "Gửi lại", không cần sửa đơn. Mã đơn thuốc giữ nguyên khi gửi lại.',
    SAVE_BEFORE_RESEND: 'Lưu đơn thuốc trước khi gửi lại.',
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.', // MSG80
};

/** UC-91 step 2: the result labels of a send. */
export const SUBMISSION_RESULTS = { ACCEPTED: 'Chấp nhận', REJECTED: 'Bị từ chối', NO_RESPONSE: 'Không phản hồi' };

const CHILD_ITEMS = { WEIGHT: 'cân nặng', ACCOMPANYING_PERSON: 'thông tin người đưa trẻ đến khám' };

/** The Vietnamese message of a failed UC-90 call; falls back to the UC-59 messages. */
export function submissionError(error) {
    const code = error?.errorResponse?.code;
    const details = error?.errorResponse?.details ?? {};
    switch (code) {
        case 'NATIONAL_PRESCRIPTION_SYSTEM_UNAVAILABLE':
            return SUBMIT_MSG.NO_ANSWER;
        case 'NATIONAL_PRESCRIPTION_SIGN_IN_REQUIRED':
            return SUBMIT_MSG.SIGN_IN_REQUIRED;
        case 'NATIONAL_PRESCRIPTION_SIGN_IN_FAILED':
            // The national system's own error list (QĐ 808 VI.4), shown as the rejection errors are (UC-92).
            return SUBMIT_MSG.SIGN_IN_FAILED(details.errors);
        case 'PRESCRIBER_NOT_ADDED_TO_FACILITY':
            return SUBMIT_MSG.NOT_ADDED;
        case 'PRESCRIPTION_CHILD_DATA_REQUIRED':
            return SUBMIT_MSG.CHILD_DATA(CHILD_ITEMS[details.item] ?? 'đủ thông tin');
        case 'PRESCRIPTION_INVALID':
            if (details.field === 'address') return SUBMIT_MSG.ADDRESS_TOO_LONG;
            if (details.field === 'accompanyingPerson') return SUBMIT_MSG.ACCOMPANYING_TOO_LONG;
            if (details.field === 'usage' && details.reason === 'TOO_LONG') {
                return SUBMIT_MSG.USAGE_TOO_LONG(Number(details.line ?? 0) + 1);
            }
            return prescriptionError(error).message;
        default:
            return prescriptionError(error).message;
    }
}

/** UC-60 Print Prescription: wording and formatting of the printed form (BR-59-13, docs/uc-59-e-prescription.md). */

const ZONE = 'Asia/Ho_Chi_Minh';

export const PRINT_MSG = {
    NOT_PRINTABLE: 'Gửi đơn thành công trước khi in.', // MSG135 (ASSUMPTION wording)
    // PO 23/11/2026: the conclusion, prescription and appointment are printed once the record is closed.
    RECORD_NOT_CLOSED: 'Vui lòng xác nhận kết luận trước khi in.', // MSG61
    // Luật GDĐT Điều 12 khoản 2: the mark of a paper copy converted from the data message (ASSUMPTION wording, TBD).
    MARK: (code, facility) => `Bản in từ đơn thuốc điện tử ${code} lưu tại ${facility}`,
    PRINTED_BY: (name, time) => `; người in ${name}, ${time}`,
};

/** BR-59-13: "{hoatchat} ({tenthuocvattu}) {hamluong}" for every line until the catalog marks multi-ingredient products. */
export function medicineLabel(line) {
    const ingredient = line.activeIngredient?.trim();
    const name = line.name?.trim();
    const head = ingredient && name && ingredient !== name ? `${ingredient} (${name})` : (ingredient || name || '');
    const strength = line.strength?.trim();
    return strength && !head.includes(strength) ? `${head} ${strength}` : head;
}

/** TT 26 Điều 6 khoản 7a: a quantity below 10 is written with a leading zero. */
export function quantityText(quantity) {
    const value = Number(quantity);
    if (!Number.isFinite(value)) return String(quantity ?? '');
    return Number.isInteger(value) && value >= 0 && value < 10 ? `0${value}` : value.toLocaleString('vi-VN');
}

function parts(value, options) {
    const formatted = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options }).formatToParts(new Date(value));
    return (type) => formatted.find((item) => item.type === type)?.value;
}

/** "05/11/2026" for an ISO date (yyyy-mm-dd). */
export function shortDate(value) {
    if (!value) return '';
    const [year, month, day] = String(value).split('-');
    return `${day}/${month}/${year}`;
}

/** "Ngày 12 tháng 11 năm 2026" for an instant, in the clinic's time zone. */
export function longDate(value) {
    if (!value) return 'Ngày …… tháng …… năm ……';
    const part = parts(value, { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `Ngày ${part('day')} tháng ${part('month')} năm ${part('year')}`;
}

/** "10:05 12/11/2026" for an instant, in the clinic's time zone. */
export function dateTime(value) {
    if (!value) return '';
    const part = parts(value, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return `${part('hour')}:${part('minute')} ${part('day')}/${part('month')}/${part('year')}`;
}

/** The Vietnamese message of a failed UC-60 call. */
export function printError(error) {
    if (error?.errorResponse?.code === 'PRESCRIPTION_NOT_PRINTABLE') return PRINT_MSG.NOT_PRINTABLE;
    if (error?.errorResponse?.code === 'PRINT_RECORD_NOT_CLOSED') return PRINT_MSG.RECORD_NOT_CLOSED;
    return prescriptionError(error).message;
}
