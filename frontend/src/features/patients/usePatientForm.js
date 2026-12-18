import { ageOn } from './patientData';
import { useCallback, useState, useEffect } from 'react';
import { generatePath, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import defaultPatientApi from './patientApi';
import { clinicToday } from '../visits/useVisitForm';
import { ROUTES } from '../../routes/routes';

// UC-37, UC-38: gia tri form, kiem tra truong va thong bao (backend kiem tra lai)


export const ADULT_AGE = 18;
export const IDENTIFICATION_AGE = 14;
export const MAX_AGE_YEARS = 120;
export const MAX_NAME_LENGTH = 100;
// Email khong bat buoc; dung de gui email nhac lich tai kham (UC-75). Backend kiem tra lai (@Email, toi da 100).
export const MAX_EMAIL_LENGTH = 100;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Ho va ten chi gom chu cai (Unicode), khoang trang, dau gach noi va dau nhay don (cho ten dong bao dan toc)
export const NAME_REGEX = /^(?=.*\p{L})[\p{L}\s'-]+$/u;

// Chuan hoa viet hoa chu cai dau (Title Case) cho Ho va ten, thu gon khoang trang thua
export function formatFullName(name) {
    if (!name || typeof name !== 'string') return '';
    return name
        .trim()
        .toLowerCase()
        .replace(/(?:^|[\s'-])\p{L}/gu, (match) => match.toUpperCase())
        .replace(/\s+/g, ' ');
}

// Danh muc cac dan toc Viet Nam cua Tong cuc Thong ke (nso.gov.vn), ma 2 chu so cho dantoc_ma (CV 365).
// Le tan chon ten, o Ma dan toc tu dien theo ten.
export const ETHNICITIES = [
    ['01', 'Kinh'], ['02', 'Tày'], ['03', 'Thái'], ['04', 'Hoa'], ['05', 'Khơ-me'], ['06', 'Mường'],
    ['07', 'Nùng'], ['08', 'HMông'], ['09', 'Dao'], ['10', 'Gia-rai'], ['11', 'Ngái'], ['12', 'Ê-đê'],
    ['13', 'Ba na'], ['14', 'Xơ-Đăng'], ['15', 'Sán Chay'], ['16', 'Cơ-ho'], ['17', 'Chăm'], ['18', 'Sán Dìu'],
    ['19', 'Hrê'], ['20', 'Mnông'], ['21', 'Ra-glai'], ['22', 'Xtiêng'], ['23', 'Bru-Vân Kiều'], ['24', 'Thổ'],
    ['25', 'Giáy'], ['26', 'Cơ-tu'], ['27', 'Gié Triêng'], ['28', 'Mạ'], ['29', 'Khơ-mú'], ['30', 'Co'],
    ['31', 'Tà-ôi'], ['32', 'Chơ-ro'], ['33', 'Kháng'], ['34', 'Xinh-mun'], ['35', 'Hà Nhì'], ['36', 'Chu ru'],
    ['37', 'Lào'], ['38', 'La Chí'], ['39', 'La Ha'], ['40', 'Phù Lá'], ['41', 'La Hủ'], ['42', 'Lự'],
    ['43', 'Lô Lô'], ['44', 'Chứt'], ['45', 'Mảng'], ['46', 'Pà Thẻn'], ['47', 'Co Lao'], ['48', 'Cống'],
    ['49', 'Bố Y'], ['50', 'Si La'], ['51', 'Pu Péo'], ['52', 'Brâu'], ['53', 'Ơ Đu'], ['54', 'Rơ măm'],
    ['55', 'Người nước ngoài'], ['56', 'Không rõ'],
].map(([code, name]) => ({ code, name }));

// ten cu da luu truoc khi dung ten chinh thuc
const ETHNICITY_ALIASES = { Khmer: '05' };

// ma dan toc theo ten, khong co trong danh muc thi tra null
export function ethnicityCode(name) {
    return ETHNICITIES.find((item) => item.name === name)?.code ?? ETHNICITY_ALIASES[name] ?? null;
}

// lua chon cho o Dan toc; ho so cu luu ten ngoai danh muc (vd "Khác") van hien de khong mat du lieu
export function ethnicityOptions(current) {
    const options = ETHNICITIES.map(({ name }) => ({ value: name, label: name }));
    return current && !ETHNICITIES.some((item) => item.name === current) ? [{ value: current, label: current }, ...options] : options;
}

// Ma nghe nghiep theo thanh phan xa hoi (QD 4069/2001/QD-BYT, Phu luc 6), ma cho nghenghiep_ma (CV 365).
export const OCCUPATIONS = [
    ['01', 'Trẻ dưới 6 tuổi đi học, dưới 15 tuổi không đi học'],
    ['02', 'Sinh viên, học sinh'],
    ['03', 'Hưu và trên 60 tuổi'],
    ['04', 'Công nhân'],
    ['05', 'Nông dân'],
    ['06', 'Lực lượng vũ trang'],
    ['07', 'Trí thức'],
    ['08', 'Hành chính, sự nghiệp'],
    ['09', 'Y tế'],
    ['10', 'Dịch vụ'],
    ['11', 'Việt kiều'],
    ['12', 'Ngoại kiều'],
    ['99', 'Khác'],
].map(([code, name]) => ({ code, name }));

// ma nghe nghiep theo ten, khong co trong danh muc thi tra null
export function occupationCode(name) {
    return OCCUPATIONS.find((item) => item.name === name)?.code ?? null;
}

// lua chon cho o Nghe nghiep (khong bat buoc); nghe nghiep cu go tu do van hien de khong mat du lieu
export function occupationOptions(current) {
    const options = [{ value: '', label: 'Chưa chọn' },
    ...OCCUPATIONS.map(({ name }) => ({ value: name, label: name }))];
    return current && !occupationCode(current) ? [options[0], { value: current, label: current }, ...options.slice(1)]
        : options;
}

// ma nghe nghiep "Ngoai kieu": chi khi do moi chon nuoc o o Ngoai kieu
export const FOREIGNER_OCCUPATION_CODE = '12';

// Bang ma mot so nuoc (QD 4069/2001/QD-BYT, Phu luc 7), ma cho ngoaikieu_ma (CV 365).
// Giu ten khop COUNTRIES trong backend CountryCatalog.java.
export const COUNTRIES = [
    ['01', 'Anh'], ['02', 'Brunei'], ['03', 'Campuchia'], ['04', 'Canada'], ['05', 'Cuba'],
    ['06', 'Đài Loan'], ['07', 'Đức'], ['08', 'Hà Lan'], ['09', 'Hàn Quốc'], ['10', 'Hoa Kỳ'],
    ['11', 'Indonesia'], ['12', 'Lào'], ['13', 'Malaysia'], ['14', 'Myanmar'], ['15', 'Nga'],
    ['16', 'Nhật'], ['17', 'Pháp'], ['18', 'Philippines'], ['19', 'Singapore'], ['20', 'Thái Lan'],
    ['21', 'Trung Quốc'], ['99', 'Khác'],
].map(([code, name]) => ({ code, name }));

// ma nuoc theo ten, khong co trong danh muc thi tra null
export function countryCode(name) {
    return COUNTRIES.find((item) => item.name === name)?.code ?? null;
}

// o Ngoai kieu chi mo khi nghe nghiep la Ngoai kieu
export function isForeigner(form) {
    return form.nghenghiepMa === FOREIGNER_OCCUPATION_CODE;
}

// lua chon cho o Quoc tich; ten cu ngoai danh muc van hien de nguoi dung thay va chon lai.
// Khong phai ngoai kieu thi o trong nghia la quoc tich Viet Nam; ngoai kieu phai chon nuoc khac Viet Nam
// (danh muc nuoc khong co Viet Nam).
export function countryOptions(current, foreigner = true) {
    const options = [{ value: '', label: foreigner ? 'Chưa chọn' : 'Việt Nam' },
    ...COUNTRIES.map(({ name }) => ({ value: name, label: name }))];
    return current && !countryCode(current) ? [options[0], { value: current, label: current }, ...options.slice(1)]
        : options;
}

// khi doi ten dan toc / nghe nghiep / nuoc thi tu dien ma tuong ung
export function withDerivedCodes(previous, name, value) {
    if (name === 'dantoc') return { ...previous, dantoc: value, dantocMa: ethnicityCode(value) ?? previous.dantocMa };
    if (name === 'nghenghiep') {
        const next = { ...previous, nghenghiep: value, nghenghiepMa: value ? occupationCode(value) ?? previous.nghenghiepMa : '' };
        // chon Ngoai kieu thi xoa CCCD (ngoai kieu khong co CCCD, BR-83); bo chon thi xoa nuoc da chon
        return isForeigner(next) ? { ...next, cccdSo: '' } : { ...next, ngoaikieu: '', ngoaikieuMa: '' };
    }
    if (name === 'ngoaikieu') return { ...previous, ngoaikieu: value, ngoaikieuMa: countryCode(value) ?? '' };
    return { ...previous, [name]: value };
}

export const INITIAL_PATIENT_FORM = {
    hoten: '',
    ngaysinh: '',
    gioitinh: '1',
    cccdSo: '',
    hochieuSo: '',
    nghenghiep: '',
    nghenghiepMa: '',
    dantoc: 'Kinh',
    dantocMa: '01',
    ngoaikieu: '',
    ngoaikieuMa: '',
    diachi: '',
    xaphuong: '',
    xaphuongMa: '',
    tinhthanh: '',
    tinhthanhMa: '',
    noilamviec: '',
    sodienthoai: '',
    email: '',
    yeutorh: '',
    nhommau: '',
    hotennguoithan: '',
    nguoithanQuanhe: '',
    diachinguoithan: '',
    sodienthoainguoithan: '',
};

// ma loi tung truong (giong ma loi backend); thong bao hien thi lay tu fieldMessage
export const FIELD_MSG = {
    IDENTIFICATION_REQUIRED: 'IDENTIFICATION_REQUIRED',
    NOT_ALLOWED: 'NOT_ALLOWED',
    REQUIRED: 'REQUIRED',
    INVALID_FORMAT: 'INVALID_FORMAT',
    TOO_LONG: 'TOO_LONG',
};

// ten truong dung trong MSG02 / MSG05
export const FIELD_LABELS = {
    hoten: 'Họ và tên',
    ngaysinh: 'Ngày sinh',
    gioitinh: 'Giới tính',
    cccdSo: 'CCCD',
    hochieuSo: 'Số hộ chiếu',
    sodienthoai: 'Số điện thoại',
    email: 'Email',
    dantoc: 'Dân tộc',
    nhommau: 'Nhóm máu',
    yeutorh: 'Yếu tố Rh',
    nghenghiep: 'Nghề nghiệp',
    noilamviec: 'Nơi làm việc',
    ngoaikieu: 'Quốc tịch',
    tinhthanh: 'Tỉnh/thành phố',
    xaphuong: 'Xã/phường',
    diachi: 'Địa chỉ',
    hotennguoithan: 'Họ tên người thân',
    nguoithanQuanhe: 'Quan hệ',
    sodienthoainguoithan: 'Số điện thoại người thân',
    diachinguoithan: 'Địa chỉ người thân',
};

// do dai toi da cua tung truong (MSG08)
export const FIELD_MAX_LENGTH = {
    hoten: 100,
    email: 100,
    hotennguoithan: 255,
    diachi: 1024,
    xaphuong: 1024,
    tinhthanh: 1024,
    noilamviec: 1024,
    diachinguoithan: 1024,
    nghenghiep: 100,
    dantoc: 50,
    nguoithanQuanhe: 50,
    yeutorh: 5,
};

// doi ma loi cua mot truong thanh thong bao theo bang System Messages
export function fieldMessage(field, code) {
    const label = FIELD_LABELS[field] ?? field;
    if (code === FIELD_MSG.REQUIRED || code === FIELD_MSG.IDENTIFICATION_REQUIRED) return `${label} là bắt buộc.`; // MSG02
    if (code === FIELD_MSG.TOO_LONG) {
        const max = FIELD_MAX_LENGTH[field];
        return max ? `Vượt quá độ dài tối đa ${max} ký tự.` : `${label} không đúng định dạng.`; // MSG08
    }
    if (code === FIELD_MSG.NOT_ALLOWED) return 'Ngoại kiều không nhập CCCD.';
    return `${label} không đúng định dạng.`; // MSG05
}

function fieldErrorMessages(errors) {
    return Object.fromEntries(Object.entries(errors).map(([field, code]) => [field, fieldMessage(field, code)]));
}

export function clearPatientFieldErrors(errors, name, form, today, validate = validatePatientForm) {
    const next = { ...errors };
    delete next[name];
    if (name === 'nghenghiep') delete next.ngoaikieu;
    if (['nghenghiep', 'ngaysinh', 'cccdSo', 'hochieuSo'].includes(name)) {
        const currentErrors = validate(form, today);
        for (const field of Object.keys(next)) {
            const message = next[field];
            if (message === fieldMessage(field, FIELD_MSG.REQUIRED) && currentErrors[field] !== message) {
                delete next[field];
            }
        }
    }
    return next;
}
export const MSG = {
    CREATED: 'Tạo thành công hồ sơ bệnh nhân.', // MSG04
    UPDATED: 'Hồ sơ bệnh nhân cập nhật thành công.', // MSG03
    STALE: 'Hồ sơ bệnh nhân vừa được cập nhật. Vui lòng tải lại và thử lại.', // MSG75
    NOT_FOUND: 'Không tìm thấy hồ sơ bệnh nhân.', // MSG39
    FIX_FIELDS: 'Vui lòng kiểm tra lại các trường được đánh dấu.',
    DISCARD: 'Bạn có các thay đổi chưa được lưu. Bạn có muốn loại bỏ những thay đổi này không?',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.',
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.',
};

// MSG101: canh bao ho so co the trung
export const msg57 = (count) =>
    `Đã có ${count} hồ sơ trùng họ tên và ngày sinh. Vui lòng kiểm tra trước khi tạo hồ sơ mới.`;

// MSG19: CCCD / ho chieu da thuoc ho so khac
export const msg19 = (field, code, name) => `Đã có bệnh nhân với số định danh này (${code} – ${name}).`;

// tinh tuoi tu ngay sinh tren form, sai ngay thi tra null
// Tính tuổi từ ngày sinh hợp lệ. Trả null nếu ngày sai định dạng, ở tương lai hoặc vượt giới hạn 120 tuổi.
export function formAge(form, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.ngaysinh) || form.ngaysinh > today) return null;
    const birthDate = new Date(`${form.ngaysinh}T00:00:00Z`);
    if (!Number.isFinite(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== form.ngaysinh) return null;

    const [year, month] = today.split('-').map(Number);
    const cutoff = new Date(`${today}T00:00:00Z`);
    cutoff.setUTCFullYear(year - MAX_AGE_YEARS);
    if (cutoff.getUTCMonth() !== month - 1) cutoff.setUTCDate(cutoff.getUTCDate() - 1);
    if (birthDate < cutoff) return null;
    return ageOn(form.ngaysinh, today);
}

const TEXT_LENGTH_LIMITS = {
    diachi: 1024,
    xaphuong: 1024,
    tinhthanh: 1024,
    noilamviec: 1024,
    diachinguoithan: 1024,
    nghenghiep: 100,
    dantoc: 50,
    nguoithanQuanhe: 50,
};

// Kiểm tra dữ liệu form và trả lỗi theo tên trường. Object rỗng nghĩa là form hợp lệ.
export function validatePatientForm(form, today) {
    const errors = {};
    const text = (field) => (form[field] ?? '').trim();
    const require = (field) => { if (!text(field)) errors[field] = FIELD_MSG.REQUIRED; };

    // Kiểm tra các trường hành chính bắt buộc, định dạng họ tên và giá trị giới tính.
    require('hoten');
    if (text('hoten').length > MAX_NAME_LENGTH) errors.hoten = FIELD_MSG.TOO_LONG;
    else if (text('hoten') && !NAME_REGEX.test(text('hoten'))) errors.hoten = FIELD_MSG.INVALID_FORMAT;
    require('diachi');
    require('gioitinh');
    if (text('gioitinh') && !/^[123]$/.test(text('gioitinh'))) errors.gioitinh = FIELD_MSG.INVALID_FORMAT;
    // Địa chỉ bắt buộc với mọi bệnh nhân. Tỉnh/thành và xã/phường bắt buộc với người ngoài diện ngoại kiều.
    if (!isForeigner(form)) {
        require('tinhthanh');
        require('xaphuong');
    }
    require('nghenghiep');
    require('dantoc');
    // Nếu thiếu mã dân tộc, gắn lỗi vào ô Dân tộc vì form dùng chung ô chọn tên và mã.
    if (!errors.dantoc && !text('dantocMa')) errors.dantoc = FIELD_MSG.REQUIRED;
    // Ngoại kiều phải chọn quốc gia trong danh mục. Các đối tượng còn lại để trống thông tin này.
    if (isForeigner(form)) {
        if (!text('ngoaikieu')) errors.ngoaikieu = FIELD_MSG.REQUIRED;
        else if (!countryCode(text('ngoaikieu'))) errors.ngoaikieu = FIELD_MSG.INVALID_FORMAT;
    } else if (text('ngoaikieu') || text('ngoaikieuMa')) {
        errors.ngoaikieu = FIELD_MSG.INVALID_FORMAT;
    }

    // Phân biệt lỗi bỏ trống ngày sinh và lỗi ngày sinh không hợp lệ.
    const age = formAge(form, today);
    if (!form.ngaysinh) errors.ngaysinh = FIELD_MSG.REQUIRED;
    else if (age === null) errors.ngaysinh = FIELD_MSG.INVALID_FORMAT;

    // Áp dụng giới hạn độ dài riêng của từng trường văn bản.
    for (const [field, limit] of Object.entries(TEXT_LENGTH_LIMITS)) {
        if (text(field).length > limit) errors[field] = FIELD_MSG.TOO_LONG;
    }

    // Kiểm tra định dạng giấy tờ, số điện thoại và email khi có dữ liệu nhập.
    if (text('cccdSo') && !/^\d{12}$/.test(text('cccdSo'))) errors.cccdSo = FIELD_MSG.INVALID_FORMAT;
    if (text('hochieuSo') && !/^[A-Za-z0-9]{1,15}$/.test(text('hochieuSo'))) errors.hochieuSo = FIELD_MSG.INVALID_FORMAT;
    if (text('sodienthoai') && !/^\d{10}$/.test(text('sodienthoai'))) errors.sodienthoai = FIELD_MSG.INVALID_FORMAT;
    if (text('email').length > MAX_EMAIL_LENGTH) errors.email = FIELD_MSG.TOO_LONG;
    else if (text('email') && !EMAIL_REGEX.test(text('email'))) errors.email = FIELD_MSG.INVALID_FORMAT;
    if (text('sodienthoainguoithan') && !/^\d{10}$/.test(text('sodienthoainguoithan'))) {
        errors.sodienthoainguoithan = FIELD_MSG.INVALID_FORMAT;
    }

    // Từ đủ 18 tuổi cần số điện thoại bệnh nhân. Dưới 18 tuổi cần họ tên, quan hệ và số điện thoại người thân.
    if (age !== null && age >= ADULT_AGE && !text('sodienthoai')) errors.sodienthoai = FIELD_MSG.REQUIRED;
    if (age !== null && age < ADULT_AGE) {
        require('hotennguoithan');
        require('nguoithanQuanhe');
        require('sodienthoainguoithan');
    }
    if (text('hotennguoithan')) {
        if (text('hotennguoithan').length > 255) errors.hotennguoithan = FIELD_MSG.TOO_LONG;
        else if (!NAME_REGEX.test(text('hotennguoithan'))) errors.hotennguoithan = FIELD_MSG.INVALID_FORMAT;
    }
    // BR-12, BR-83: Ngoại kiều để trống CCCD và cần hộ chiếu từ đủ 14 tuổi.
    // Các đối tượng còn lại từ đủ 14 tuổi cần ít nhất một trong hai giấy tờ.
    const identificationAge = age !== null && age >= IDENTIFICATION_AGE;
    if (isForeigner(form)) {
        if (text('cccdSo')) errors.cccdSo = FIELD_MSG.NOT_ALLOWED;
        if (identificationAge && !text('hochieuSo')) errors.hochieuSo = FIELD_MSG.REQUIRED;
    } else if (identificationAge && !text('cccdSo') && !text('hochieuSo')) {
        errors.cccdSo = FIELD_MSG.IDENTIFICATION_REQUIRED;
    }
    return fieldErrorMessages(errors);
}

// Form tạo mới dùng bộ quy tắc kiểm tra hành chính chung của hồ sơ bệnh nhân.
export function validateCreatePatientForm(form, today) {
    return validatePatientForm(form, today);
}

// tao body gui len: bo khoang trang, truong rong thanh null, chuan hoa Title Case ho ten
export function buildPatientPayload(form) {
    const payload = {};
    Object.keys(INITIAL_PATIENT_FORM).forEach((field) => {
        let value = (form[field] ?? '').trim();
        if ((field === 'hoten' || field === 'hotennguoithan') && value) {
            value = formatFullName(value);
        }
        payload[field] = value || null;
    });
    payload.gioitinh = Number(form.gioitinh);
    return payload;
}

// UC-38: doi ho so da luu thanh gia tri form
export function toFormValues(patient) {
    return Object.fromEntries(Object.keys(INITIAL_PATIENT_FORM).map((field) => {
        const value = patient?.[field];
        return [field, value === null || value === undefined ? '' : String(value)];
    }));
}

// o ma chi doc: loi cua ma hien o o ten tuong ung
const CODE_FIELD_OWNER = { dantocMa: 'dantoc', nghenghiepMa: 'nghenghiep', ngoaikieuMa: 'ngoaikieu' };

// doi ma loi backend thanh loi tung truong
export function serverFieldErrors(details) {
    return Object.fromEntries(Object.entries(details ?? {})
        .filter(([field]) => field in INITIAL_PATIENT_FORM)
        .map(([field, code]) => {
            const owner = CODE_FIELD_OWNER[field] ?? field;
            return [owner, fieldMessage(owner, FIELD_MSG[code] ?? FIELD_MSG.INVALID_FORMAT)];
        }));
}

// form da bi sua so voi ban dau chua
export function isDirty(form, initial) {
    return Object.keys(INITIAL_PATIENT_FORM).some((field) => (form[field] ?? '') !== (initial[field] ?? ''));
}

// thong bao loi chung (khong thuoc truong nao)
export function createErrorMessage(error) {
    if (error?.status === 401) return MSG.SESSION_EXPIRED;
    if (error?.status === 403) return MSG.FORBIDDEN;
    if (error?.errorResponse?.code === 'REQUEST_VALIDATION_FAILED') return MSG.FIX_FIELDS;
    return MSG.SYSTEM_ERROR;
}

// UC-37: state form tao ho so, kiem tra, canh bao trung va luu
export function useCreatePatient(patientApi = defaultPatientApi) {
    const navigate = useNavigate();
    const location = useLocation();

    // tu khoa tim khong ra duoc dien san vao form
    const [initialForm] = useState(() => ({ ...INITIAL_PATIENT_FORM, ...(location.state?.prefill ?? {}) }));
    const [form, setForm] = useState(initialForm);
    const [fieldErrors, setFieldErrors] = useState({});
    const [error, setError] = useState('');
    const [conflict, setConflict] = useState(null);
    const [duplicates, setDuplicates] = useState(null);
    const [discardDestination, setDiscardDestination] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    const handleChange = useCallback((event) => {
        const { name, value } = event.target;
        setForm((previous) => withDerivedCodes(previous, name, value));
        const nextForm = withDerivedCodes(form, name, value);
        const today = clinicToday();
        setFieldErrors((previous) => clearPatientFieldErrors(previous, name, nextForm, today, validateCreatePatientForm));
        setError('');
        if (name === 'cccdSo' || name === 'hochieuSo') setConflict(null);
    }, [form]);

    const handleBlur = useCallback((event) => {
        const { name } = event.target;
        if (!name) return;

        let nextForm = form;
        if ((name === 'hoten' || name === 'hotennguoithan') && form[name]) {
            const formatted = formatFullName(form[name]);
            if (formatted !== form[name]) {
                nextForm = { ...form, [name]: formatted };
                setForm(nextForm);
            }
        }

        // Khi rời ô nhập, kiểm tra form rồi cập nhật lỗi hiển thị riêng của ô vừa rời.
        const errors = validateCreatePatientForm(nextForm, clinicToday());
        const fieldError = errors[name];
        setFieldErrors((previous) => {
            if (fieldError) {
                return { ...previous, [name]: fieldError };
            }
            if (previous[name]) {
                const next = { ...previous };
                delete next[name];
                return next;
            }
            return previous;
        });
    }, [form]);

    const openProfile = useCallback((patientId) => {
        navigate(generatePath(ROUTES.RECEPTIONIST.PATIENT_DETAIL, { id: patientId }));
    }, [navigate]);

    // luu ho so, xong thi mo trang ho so (MSG04)
    const save = useCallback(async (formToSave = form) => {
        setDuplicates(null);
        setSubmitting(true);
        try {
            // PatientController tiếp nhận req
            const res = await patientApi.create(buildPatientPayload(formToSave));
            const created = res?.data || res;
            toast.success(MSG.CREATED);
            navigate(generatePath(ROUTES.RECEPTIONIST.PATIENT_DETAIL, { id: created.id }), { replace: true });
        } catch (err) {
            const details = err?.errorResponse?.details;
            if (err?.errorResponse?.code === 'PATIENT_IDENTIFICATION_EXISTS' && details) {
                // trung CCCD / ho chieu: hien MSG19 + nut mo ho so
                setConflict(details);
                setFieldErrors((previous) => ({
                    ...previous,
                    [details.field]: msg19(details.field, details.patientCode, details.fullName),
                }));
            } else {
                setFieldErrors(serverFieldErrors(details));
                setError(createErrorMessage(err));
            }
        } finally {
            setSubmitting(false);
        }
    }, [form, navigate, patientApi]);

    const handleSubmit = useCallback(async (event) => {
        event.preventDefault();
        if (submitting) return;
        setError('');
        setConflict(null);

        let currentForm = form;
        const formattedHoten = formatFullName(form.hoten);
        const formattedNguoithan = formatFullName(form.hotennguoithan);
        if (formattedHoten !== form.hoten || formattedNguoithan !== form.hotennguoithan) {
            currentForm = {
                ...form,
                hoten: formattedHoten,
                hotennguoithan: formattedNguoithan,
            };
            setForm(currentForm);
        }

        // Khi bấm Lưu, hiện tất cả lỗi và dừng trước các yêu cầu tìm trùng hoặc tạo hồ sơ nếu form sai.
        const errors = validateCreatePatientForm(currentForm, clinicToday());
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
            setError(MSG.FIX_FIELDS);
            return;
        }

        // canh bao ho so trung ho ten + ngay sinh truoc khi luu
        setSubmitting(true);
        try {
            const res = await patientApi.possibleDuplicates(currentForm.hoten.trim(), currentForm.ngaysinh);
            const list = res?.data ?? res ?? [];
            if (list.length > 0) {
                setDuplicates(list);
                setSubmitting(false);
                return;
            }
        } catch {
            // chi canh bao, van cho tao tiep
        }
        await save(currentForm);
    }, [form, patientApi, save, submitting]);

    // huy khi da nhap du lieu thi hoi xac nhan (MSG40)
    const leaveForm = (destination) => {
        if (submitting) return;
        if (isDirty(form, initialForm)) setDiscardDestination(destination);
        else navigate(destination);
    };

    return {
        form,
        fieldErrors,
        error,
        conflict,
        duplicates,
        confirmCancel: Boolean(discardDestination),
        submitting,
        handleChange,
        handleBlur,
        handleSubmit,
        goBack: () => leaveForm(ROUTES.RECEPTIONIST.PATIENTS),
        goToOverview: () => leaveForm(ROUTES.RECEPTIONIST.OVERVIEW),
        openProfile,
        createAnyway: save,
        closeDuplicates: () => setDuplicates(null),
        keepEditing: () => setDiscardDestination(null),
        discard: () => navigate(discardDestination),
    };
}

// UC-38: tai ho so, kiem tra, luu cac truong da sua, quay ve ho so
export function useUpdatePatient(patientId, patientApi = defaultPatientApi) {
    const navigate = useNavigate();
    const [patient, setPatient] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [initialForm, setInitialForm] = useState(null);
    const [form, setForm] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const [error, setError] = useState('');
    const [conflict, setConflict] = useState(null);
    const [discardDestination, setDiscardDestination] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    const profilePath = useCallback(
        (id) => generatePath(ROUTES.RECEPTIONIST.PATIENT_DETAIL, { id }), []);

    // tai ho so hien tai vao form
    useEffect(() => {
        const controller = new AbortController();
        patientApi.detail(patientId, controller.signal)
            .then((res) => {
                const loaded = res?.data ?? res;
                const values = toFormValues(loaded);
                setPatient(loaded);
                setInitialForm(values);
                setForm(values);
            })
            .catch((err) => {
                if (err?.name === 'AbortError') return;
                setLoadError(err?.status === 404 ? MSG.NOT_FOUND : createErrorMessage(err));
            });
        return () => controller.abort();
    }, [patientApi, patientId]);

    const handleChange = useCallback((event) => {
        const { name, value } = event.target;
        setForm((previous) => withDerivedCodes(previous, name, value));
        const nextForm = withDerivedCodes(form, name, value);
        const today = clinicToday();
        setFieldErrors((previous) => clearPatientFieldErrors(previous, name, nextForm, today));
        setError('');
        if (name === 'cccdSo' || name === 'hochieuSo') setConflict(null);
    }, [form]);

    const handleBlur = useCallback((event) => {
        const { name } = event.target;
        if (!name || !form) return;

        let nextForm = form;
        if ((name === 'hoten' || name === 'hotennguoithan') && form[name]) {
            const formatted = formatFullName(form[name]);
            if (formatted !== form[name]) {
                nextForm = { ...form, [name]: formatted };
                setForm(nextForm);
            }
        }

        const errors = validatePatientForm(nextForm, clinicToday());
        const fieldError = errors[name];
        setFieldErrors((previous) => {
            if (fieldError) {
                return { ...previous, [name]: fieldError };
            }
            if (previous[name]) {
                const next = { ...previous };
                delete next[name];
                return next;
            }
            return previous;
        });
    }, [form]);

    const handleSubmit = useCallback(async (event) => {
        event.preventDefault();
        if (submitting || !form) return;
        setError('');
        setConflict(null);

        let currentForm = form;
        const formattedHoten = formatFullName(form.hoten);
        const formattedNguoithan = formatFullName(form.hotennguoithan);
        if (formattedHoten !== form.hoten || formattedNguoithan !== form.hotennguoithan) {
            currentForm = {
                ...form,
                hoten: formattedHoten,
                hotennguoithan: formattedNguoithan,
            };
            setForm(currentForm);
        }

        // khong sua gi thi quay ve, khong luu
        if (!isDirty(currentForm, initialForm)) {
            navigate(profilePath(patientId));
            return;
        }
        // kiem tra giong luc tao ho so
        const errors = validatePatientForm(currentForm, clinicToday());
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
            setError(MSG.FIX_FIELDS);
            return;
        }

        setSubmitting(true);
        try {
            await patientApi.update(patientId, { ...buildPatientPayload(currentForm), version: patient.version });
            // luu xong: MSG03 va quay ve ho so
            toast.success(MSG.UPDATED);
            navigate(profilePath(patientId), { replace: true });
        } catch (err) {
            const code = err?.errorResponse?.code;
            const details = err?.errorResponse?.details;
            if (code === 'PATIENT_IDENTIFICATION_EXISTS' && details) {
                // trung CCCD / ho chieu: hien MSG19, khong luu
                setConflict(details);
                setFieldErrors((previous) => ({
                    ...previous,
                    [details.field]: msg19(details.field, details.patientCode, details.fullName),
                }));
            } else if (code === 'CONCURRENT_MODIFICATION') {
                setError(MSG.STALE);
            } else {
                setFieldErrors(serverFieldErrors(details));
                setError(createErrorMessage(err));
            }
        } finally {
            setSubmitting(false);
        }
    }, [form, initialForm, navigate, patient, patientApi, patientId, profilePath, submitting]);

    // huy khi da sua thi hoi xac nhan (MSG40)
    const leaveForm = (destination) => {
        if (submitting) return;
        if (form && isDirty(form, initialForm)) setDiscardDestination(destination);
        else navigate(destination);
    };

    return {
        patient,
        loadError,
        form,
        fieldErrors,
        error,
        conflict,
        confirmCancel: Boolean(discardDestination),
        submitting,
        handleChange,
        handleBlur,
        handleSubmit,
        goBack: () => leaveForm(profilePath(patientId)),
        goToPatients: () => leaveForm(ROUTES.RECEPTIONIST.PATIENTS),
        goToOverview: () => leaveForm(ROUTES.RECEPTIONIST.OVERVIEW),
        openProfile: (id) => navigate(profilePath(id)),
        keepEditing: () => setDiscardDestination(null),
        discard: () => navigate(discardDestination),
    };
}

// UC-35: loai tim kiem va quy tac tu khoa (giong backend, backend kiem tra lai)

export const SEARCH_TYPES = [
    { value: 'CITIZEN_ID', label: 'CCCD', placeholder: 'Đủ 12 chữ số trên thẻ', prefillField: 'cccdSo' },
    { value: 'PASSPORT', label: 'Hộ chiếu', placeholder: 'Đủ số hộ chiếu (tối đa 15 ký tự)', prefillField: 'hochieuSo' },
    { value: 'PATIENT_CODE', label: 'Mã bệnh nhân', placeholder: 'Đủ mã bệnh nhân, ví dụ: BN0000001' },
    { value: 'PHONE', label: 'Số điện thoại', placeholder: 'Đủ 10 chữ số', prefillField: 'sodienthoai' },
    { value: 'NAME', label: 'Họ tên', placeholder: 'Ít nhất 2 ký tự, có dấu hoặc không dấu', prefillField: 'hoten' },
    { value: 'INSURANCE_CARD', label: 'Số thẻ BHYT', placeholder: 'Đủ 15 ký tự trên thẻ' },
];

export const DEFAULT_SEARCH_TYPE = 'CITIZEN_ID';

// thong bao theo bang System Messages
export const SEARCH_MSG = {
    NO_RESULT: 'Không tìm thấy kết quả.',
    REQUIRED: 'Từ khóa là bắt buộc.', // MSG02
    INVALID_FORMAT: 'Từ khóa không đúng định dạng.', // MSG05
    TOO_MANY: 'Có hơn 50 bệnh nhân phù hợp, hệ thống chỉ hiển thị 50 kết quả đầu. Vui lòng nhập từ khóa cụ thể hơn.', // MSG100
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    SESSION_EXPIRED: 'Phiên đăng nhập của bạn đã hết hạn. Vui lòng đăng nhập lại.',
    SYSTEM_ERROR: 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.',
};

// CCCD, ho chieu, ma BN, SDT, BHYT nhap du; ho ten nhap 1 phan (giong backend)
const RULES = {
    CITIZEN_ID: (keyword) => /^\d{12}$/.test(keyword),
    PASSPORT: (keyword) => /^[A-Za-z0-9]{1,15}$/.test(keyword),
    INSURANCE_CARD: (keyword) => /^[A-Za-z0-9]{15}$/.test(keyword),
    PATIENT_CODE: (keyword) => /^[A-Za-z0-9-]{1,20}$/.test(keyword),
    PHONE: (keyword) => /^\d{10}$/.test(keyword),
    NAME: (keyword) => keyword.length >= 2 && keyword.length <= 100,
};

// kiem tra tu khoa theo loai tim, hop le thi tra ''
export function validateKeyword(type, keyword) {
    const value = keyword.trim();
    if (!value) return SEARCH_MSG.REQUIRED;
    return RULES[type](value) ? '' : SEARCH_MSG.INVALID_FORMAT;
}

// doi loi API thanh thong bao tieng Viet
export function searchErrorMessage(error) {
    if (error?.status === 401) return SEARCH_MSG.SESSION_EXPIRED;
    if (error?.status === 403) return SEARCH_MSG.FORBIDDEN;
    const keywordError = error?.errorResponse?.details?.keyword;
    if (keywordError === 'REQUIRED') return SEARCH_MSG.REQUIRED;
    if (keywordError === 'INVALID_FORMAT') return SEARCH_MSG.INVALID_FORMAT;
    return SEARCH_MSG.SYSTEM_ERROR;
}

// tim khong ra thi dien san tu khoa vao form tao ho so moi
export function createPrefill(type, keyword) {
    const field = SEARCH_TYPES.find((item) => item.value === type)?.prefillField;
    return field ? { [field]: keyword.trim() } : {};
}
