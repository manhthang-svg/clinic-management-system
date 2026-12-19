import { useLocation, useNavigate, useParams } from 'react-router';
import { EXAMINATION_SECTIONS, clinicalExaminationPath, ROUTES } from '../../routes/routes';
import { useState, useEffect, useMemo } from 'react';
import { validateExamination, examinationErrorMessage, REFERRAL_HEALTH_FACILITY, fieldErrorsFromApi, ORGAN_FIELDS, notesKey, MSG } from './useExamination';
import visitApi from '../visits/visitApi';
import { VISIT_STATUS_LABELS } from '../visits/visitData';
import { toast } from 'sonner';

const EMPTY_FORM = {
    reason: '', referralSource: '', referralDiagnosis: '', generalExam: '', diagnoses: [],
    pulse: '', temperature: '', systolic: '', diastolic: '', respiratoryRate: '',
    weight: '', height: '', spo2: '',
    ...Object.fromEntries(ORGAN_FIELDS.flatMap(([key]) => [[key, ''], [notesKey(key), '']])),
};

/** Chuyển giá trị chuỗi từ ô nhập sang Number; trả về null nếu rỗng/chưa nhập. */
function optionalNumber(value) {
    return value === '' || value === null || value === undefined ? null : Number(value);
}

/** Chuyển dữ liệu chi tiết lượt khám từ API trả về thành object form để đổ lên UI. */
function formFromResponse(data) {
    const findings = Object.fromEntries(ORGAN_FIELDS.flatMap(([key]) => [[key, ''], [notesKey(key), '']]));
    findings.organExam = data?.organFinding ?? '';
    return {
        ...EMPTY_FORM,
        reason: data?.reasonForVisit ?? '',
        referralSource: data?.referralSource ?? '', referralDiagnosis: data?.referralDiagnosis ?? '',
        generalExam: data?.generalFinding ?? '', diagnoses: data?.preliminaryDiagnoses
            ?? (data?.preliminaryDiagnosisIcd10 ? [data.preliminaryDiagnosisIcd10] : []),
        pulse: data?.vitalSigns?.pulse ?? '', temperature: data?.vitalSigns?.temperature ?? '',
        systolic: data?.vitalSigns?.systolicBloodPressure ?? '',
        diastolic: data?.vitalSigns?.diastolicBloodPressure ?? '',
        respiratoryRate: data?.vitalSigns?.respiratoryRate ?? '', weight: data?.vitalSigns?.weight ?? '',
        height: data?.vitalSigns?.height ?? '', spo2: data?.vitalSigns?.spo2 ?? '', ...findings,
    };
}

/** So sánh giá trị theo cách ô nhập hiển thị, để số đã tải và chữ đã gõ của nó được coi là bằng nhau. */
/** Thông báo cấp trang cho lỗi phía client: thông báo chẩn đoán nếu đó là lỗi duy nhất, ngược lại là MSG.CHECK_FIELDS. */
/** Xác định thông báo lỗi tổng của trang khi validate form thất bại. */
function pageErrorFor(errors) {
    const keys = Object.keys(errors);
    if (!keys.length) return '';
    return keys.length === 1 && errors.preliminaryDiagnosis ? errors.preliminaryDiagnosis : MSG.CHECK_FIELDS;
}

/** So sánh form hiện tại với form đã lưu để phát hiện thay đổi chưa lưu. */
function sameForm(left, right) {
    return Object.keys(EMPTY_FORM).every((key) => (key === 'diagnoses'
        ? JSON.stringify(left[key] ?? []) === JSON.stringify(right[key] ?? [])
        : String(left[key] ?? '') === String(right[key] ?? '')));
}

/** Bắt đầu tải danh sách dịch vụ cận lâm sàng; nếu lỗi thì panel chỉ định tự hiện. */
/** Bắt đầu tải trước lấy danh sách dịch vụ cận lâm sàng; panel chỉ định sẽ tự xử lý nếu lỗi. */
export function startServicesRequest() {
    const promise = visitApi.getParaclinicalServices();
    promise.catch(() => { });
    return { promise, at: Date.now() };
}

/**
 * Custom Hook quản lý toàn bộ state và logic cho màn hình Khám lâm sàng:
 * tải dữ liệu lượt khám, tìm kiếm ICD-10, validate và lưu hồ sơ khám, chuyển tab/phòng.
 */
export function useClinicalExamination() {
    const location = useLocation();
    const navigate = useNavigate();
    const navigationVisit = location.state?.visit ?? null;
    const navigationQueueInfo = location.state?.queueInfo ?? null;
    const returnTab = location.state?.returnTab;
    // Lượt khám và tab đang mở nằm trong link (/doctor/clinical-examination/{visitId}/{tab}), nên tải lại trang hoặc
    // mở link được chia sẻ vẫn ra đúng lượt khám và tab. Link cũ chỉ mang lượt khám trong state điều hướng.
    const { visitId: routeVisitId, section: routeSection } = useParams();
    const visitId = routeVisitId ?? location.state?.visitId ?? navigationVisit?.id ?? null;
    const activeSection = EXAMINATION_SECTIONS.includes(routeSection) ? routeSection : 'clinical';
    const setActiveSection = (section, { replace = false } = {}) => {
        if (visitId) navigate(clinicalExaminationPath(visitId, section), { replace, state: location.state });
    };
    const initialForm = { ...EMPTY_FORM, reason: navigationVisit?.lydovaovien ?? '' };
    const [form, setForm] = useState(initialForm);
    const [savedForm, setSavedForm] = useState(initialForm);
    const [clinicalData, setClinicalData] = useState(null);
    const [loading, setLoading] = useState(Boolean(visitId));
    // UC-48 EF-04: tăng giá trị này để tải lại thông tin lượt khám khi lượt khám vừa bị thay đổi.
    const [reloadKey, setReloadKey] = useState(0);
    const [loadError, setLoadError] = useState('');
    const [saving, setSaving] = useState(false);
    const [pageError, setPageError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [validationMode, setValidationMode] = useState(null);
    const [pendingLeave, setPendingLeave] = useState(null);
    // UC-58 → UC-57, UC-60, UC-62: các phiếu được in khi bệnh án đã đóng (PO 23/11/2026).
    const [closure, setClosure] = useState(null);
    const [icdOptions, setIcdOptions] = useState([]);
    const [icdQuery, setIcdQuery] = useState('');
    // Danh sách dịch vụ cận lâm sàng tải cùng lúc với trang, nên khi mở tab chỉ định thường đã có sẵn.
    const [servicesRequest, setServicesRequest] = useState(() => (visitId ? startServicesRequest() : null));

    // Link cũ không có mã lượt khám thì chuyển sang link riêng của lượt khám.
    useEffect(() => {
        if (!routeVisitId && visitId) {
            navigate(clinicalExaminationPath(visitId), { replace: true, state: location.state });
        }
    }, [location.state, navigate, routeVisitId, visitId]);
    const revalidate = (next, query) => {
        if (!validationMode) return;
        const errors = validateExamination(next, validationMode, query);
        setFieldErrors(errors);
        setPageError(pageErrorFor(errors));
        if (!Object.keys(errors).length) setValidationMode(null);
    };
    const set = (key) => (value) => {
        const next = { ...form, [key]: value };
        setForm(next);
        revalidate(next, icdQuery);
    };
    // hàm cập nhật icd
    const changeIcdQuery = (value) => {
        setIcdQuery(value);
        revalidate(form, value);
    };
    // thêm mã icd vào form
    const addDiagnosis = (option) => {
        if (!option || form.diagnoses.some((item) => item.code === option.code)) return;
        const next = { ...form, diagnoses: [...form.diagnoses, option] };
        setForm(next);
        setIcdQuery('');
        setIcdOptions([]);
        revalidate(next, '');
    };
    const dirty = !sameForm(form, savedForm);
    const bmi = useMemo(() => {
        const weight = Number(form.weight);
        const heightM = Number(form.height) / 100;
        if (!(weight > 0 && heightM > 0)) return { value: '—', category: '' };
        const value = weight / (heightM * heightM);
        let category = 'Béo phì';
        if (value < 18.5) category = 'Người gầy (thiếu cân)';
        else if (value < 25) category = 'Người bình thường';
        else if (value < 30) category = 'Thừa cân';
        return { value: value.toFixed(1), category };
    }, [form.height, form.weight]);

    const goToWaitingList = () => navigate(ROUTES.DOCTOR.WAITING_LIST, {
        state: returnTab ? { activeTab: returnTab } : undefined,
    });
    // AF-06: hiện MSG38 trước khi rời trang còn thay đổi chưa lưu; dữ liệu đã lưu vẫn nằm trên server.
    const returnToWaitingList = () => {
        if (dirty) setPendingLeave(() => goToWaitingList);
        else goToWaitingList();
    };

    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (event) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    useEffect(() => {
        if (!visitId) return undefined;
        const controller = new AbortController();
        visitApi.openClinicalExamination(visitId, controller.signal)
            .then((data) => {
                const loaded = formFromResponse(data);
                setClinicalData(data);
                setForm(loaded);
                setSavedForm(loaded);
                setLoadError('');
            })
            .catch((error) => {
                // EF-06 / EF-07 / EF-09: không cho sửa khi không mở được bệnh án.
                if (error?.name !== 'AbortError') setLoadError(examinationErrorMessage(error));
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [visitId, reloadKey]);

    // tìm kiếm icd
    useEffect(() => {
        const keyword = icdQuery.trim();
        if (keyword.length < 2) {
            return undefined;
        }
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            visitApi.searchIcd10(keyword, controller.signal)
                .then(setIcdOptions)
                .catch((error) => {
                    if (error?.name !== 'AbortError') setIcdOptions([]);
                });
        }, 300);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [icdQuery]);

    const visit = clinicalData ? {
        ...navigationVisit,
        id: clinicalData.visitId, patientId: clinicalData.patientId ?? navigationVisit?.patientId, sovaovien: clinicalData.visitCode, queueNumber: clinicalData.queueNumber,
        status: clinicalData.visitStatus, thoigianvaovien: clinicalData.registeredAt,
        denkhambenhluc: clinicalData.examinationStartedAt, doituongbnLoai: clinicalData.visitType,
        mabhyt: clinicalData.insuranceCardNumber, insuranceCoverageRate: clinicalData.insuranceCoverageRate,
        insuranceScopeTotal: clinicalData.insuranceScopeTotal,
        coPaymentExemptionThreshold: clinicalData.coPaymentExemptionThreshold,
        patientName: clinicalData.patientName,
        patientCode: clinicalData.patientCode, patientDob: clinicalData.patientDateOfBirth,
        patientGender: clinicalData.patientGender, lydovaovien: clinicalData.reasonForVisit,
        occupation: clinicalData.occupation, ethnicity: clinicalData.ethnicity, address: clinicalData.address,
    } : navigationVisit;
    const queueInfo = clinicalData ? {
        roomId: clinicalData.roomId, roomName: clinicalData.roomName, doctorName: clinicalData.doctorName,
    } : navigationQueueInfo;
    const statusLabel = VISIT_STATUS_LABELS[visit?.status] ?? '—';
    const visitTypeLabel = visit?.doituongbnLoai === 'BHYT' ? 'Khám BHYT' : 'Khám dịch vụ';

    /** Tạo payload JSON chuẩn từ dữ liệu form hiện tại để gửi lên API lưu khám lâm sàng. */
    // tạo payload cho form khám lâm sàng
    const payload = (mode, nextStep = null) => ({
        mode, nextStep, reasonForVisit: form.reason,
        referralDiagnosis: form.referralSource === REFERRAL_HEALTH_FACILITY ? form.referralDiagnosis : null,
        presentIllness: clinicalData?.presentIllness ?? null,
        generalFinding: form.generalExam,
        vitalSigns: {
            pulse: optionalNumber(form.pulse), temperature: optionalNumber(form.temperature),
            systolicBloodPressure: optionalNumber(form.systolic),
            diastolicBloodPressure: optionalNumber(form.diastolic),
            respiratoryRate: optionalNumber(form.respiratoryRate), weight: optionalNumber(form.weight),
            height: optionalNumber(form.height), spo2: optionalNumber(form.spo2),
            measuredAt: clinicalData?.vitalSigns?.measuredAt ?? new Date().toISOString(),
        },
        organFinding: form.organExam,
        preliminaryDiagnosis: form.diagnoses.map((item) => item.name).join('; ') || null,
        preliminaryDiagnosisIcd10Code: form.diagnoses[0]?.code ?? null,
        preliminaryDiagnosisIcd10Codes: form.diagnoses.map((item) => item.code),
        treatmentCarePerformed: null, version: clinicalData?.version ?? null,
    });

    /** Validate form và gọi API lưu hồ sơ khám lâm sàng (nháp hoặc chính thức). */
    const save = async (mode, nextStep = null) => {
        const errors = validateExamination(form, mode, icdQuery);
        setFieldErrors(errors);
        if (Object.keys(errors).length) {
            setValidationMode(mode);
            setPageError(pageErrorFor(errors));
            return;
        }
        setValidationMode(null);
        setSaving(true);
        setPageError('');
        try {
            const saved = await visitApi.saveClinicalExamination(visitId, payload(mode, nextStep));
            const savedValues = formFromResponse(saved);
            setClinicalData(saved);
            setForm(savedValues);
            setSavedForm(savedValues);
            // MSG03 khi bấm lưu; mở tab chỉ định hoặc kết luận thì lưu ngầm, tab mở ra là đã lưu được.
            if (!nextStep) toast.success('Hồ sơ khám lâm sàng cập nhật thành công.');
        } catch (error) {
            setFieldErrors(fieldErrorsFromApi(error));
            setPageError(examinationErrorMessage(error));
            // Tab tiếp theo đã mở trước khi lưu xong: quay lại để bác sĩ thấy chỗ cần sửa.
            if (nextStep) setActiveSection('clinical', { replace: true });
        } finally {
            setSaving(false);
        }
    };

    /** Lưu nhanh hồ sơ khám ở chế độ nháp (DRAFT). */
    const saveDraft = () => save('DRAFT');

    /** Xóa lỗi form hiện tại và chuyển sang tab chuyển phòng khám. */
    const openTransfer = () => {
        setPageError('');
        setFieldErrors({});
        setValidationMode(null);
        setActiveSection('transfer');
    };

    return {
        activeSection,
        addDiagnosis,
        bmi,
        changeIcdQuery,
        clinicalData,
        closure,
        fieldErrors,
        form,
        goToWaitingList,
        icdOptions,
        icdQuery,
        loadError,
        loading,
        navigate,
        openTransfer,
        pageError,
        pendingLeave,
        queueInfo,
        returnToWaitingList,
        save,
        saveDraft,
        saving,
        servicesRequest,
        set,
        setActiveSection,
        setClosure,
        setPendingLeave,
        setReloadKey,
        setServicesRequest,
        statusLabel,
        visit,
        visitId,
        visitTypeLabel,
    };
}
