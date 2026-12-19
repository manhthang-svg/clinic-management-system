// trang khám lâm sàng
import { useId, useState } from 'react';
import { Activity, ArrowRightLeft, CalendarDays, ClipboardList, ClipboardPlus, FileCheck2, FolderHeart, HeartPulse, LoaderCircle, Pill, Save, Stethoscope, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import ParaclinicalOrderPanel from './ParaclinicalOrderPanel';
import ParaclinicalOrderList from './ParaclinicalOrderList';
import { cancelledMessage, createdMessage } from './clinicalData';
import MedicalHistoryPanel from './MedicalHistoryPanel';
import ConclusionPanel from './ConclusionPanel';
import FollowUpPanel from './FollowUpPanel';
import PrescriptionPanel from './PrescriptionPanel';
import { TransferRoomPanel } from './TransferRoomPanel';
import { ClosedRecordPrintDialog } from './ClosedRecordPrint';
import { ConfirmModal } from '../../components/ConfirmModal';
import { REFERRAL_SOURCE_LABELS } from '../visits/visitData';
import visitApi from '../visits/visitApi';
import { MSG, REFERRAL_HEALTH_FACILITY, VITAL_RULES, validateExamination } from './useExamination';
import { useClinicalExamination, startServicesRequest } from './useClinicalExamination';

/** Tính tuổi hiện tại của bệnh nhân dựa trên ngày sinh (dob). */
function ageOf(dob) {
    if (!dob) return '—';
    const birth = new Date(`${dob}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return '—';
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today < new Date(today.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
    return age;
}

/** Định dạng giá trị thời gian sang chuỗi ngày (dd/mm/yyyy) theo locale vi-VN. */
function formatDate(value) {
    if (!value) return '—';
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(value));
}

/** Định dạng giá trị thời gian sang chuỗi giờ:phút (hh:mm) theo locale vi-VN. */
function formatTime(value) {
    if (!value) return '—';
    return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

/** Component hiển thị thông báo lỗi bên dưới từng ô nhập liệu. */
function FieldError({ id, children }) {
    if (!children) return null;
    return <span id={id} className="mt-1 block text-[11px] font-normal text-rose-600">{children}</span>;
}

/** Component ô nhập liệu dạng textarea dùng chung (kèm đếm ký tự và hiển thị lỗi). */
function Field({ label, value, onChange, placeholder, maxLength = 500, rows = 2, error }) {
    const errorId = useId();
    return (
        <label className="block min-w-0 text-xs font-semibold text-slate-700">
            <span>{label}</span>
            <span className="relative mt-1 block">
                <textarea
                    rows={rows}
                    maxLength={maxLength}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={placeholder}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className={`w-full resize-none rounded-lg border bg-white px-3 py-2 pr-14 text-xs font-normal leading-5 text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${error ? 'border-rose-400' : 'border-slate-200'}`}
                />
                <span aria-hidden="true" className="absolute bottom-2 right-2 text-[10px] font-normal text-slate-400">{value.length}/{maxLength}</span>
            </span>
            <FieldError id={errorId}>{error}</FieldError>
        </label>
    );
}

/** Component ô nhập chỉ số sinh hiệu (mạch, nhiệt độ, huyết áp, SpO2...) kèm đơn vị đo. */
// VITAL_RULES
function Vital({ label, value, unit, onChange, error, type = 'number' }) {
    const errorId = useId();
    return (
        <label className="min-w-0 text-[11px] font-semibold text-slate-600">
            {label}
            <span className="mt-1 flex items-center gap-1.5">
                <input type={type} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? errorId : undefined} className={`h-9 min-w-0 flex-1 rounded-lg border px-2 text-xs outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${error ? 'border-rose-400' : 'border-slate-200'}`} />
                <span className="whitespace-nowrap text-[10px] font-normal text-slate-400">{unit}</span>
            </span>
            <FieldError id={errorId}>{error}</FieldError>
        </label>
    );
}

/** Component hiển thị 1 cặp nhãn - giá trị thông tin hành chính của bệnh nhân. */
function Info({ label, children }) {
    return <div className="min-w-0"><p className="text-[10px] leading-4 text-slate-400">{label}</p><p className="truncate text-xs font-semibold leading-5 text-slate-700">{children || '—'}</p></div>;
}

const SERVICES_MAX_AGE_MS = 60_000;

/** UC-47 Khám lâm sàng. */
export default function ClinicalExaminationPage() {
    const {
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
    } = useClinicalExamination();

    // Lượt khám vừa lưu kết luận ở tab Kết luận (dữ liệu khám chưa tải lại nên chưa biết).
    const [concludedVisitId, setConcludedVisitId] = useState(null);

    if (loading) {
        return <div role="status" className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-600"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />Đang mở hồ sơ khám lâm sàng…</div>;
    }

    if (loadError) {
        return (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center">
                <Stethoscope className="mx-auto h-10 w-10 text-rose-600" />
                <h1 className="mt-3 text-lg font-bold text-slate-800">Không thể mở hồ sơ khám</h1>
                <p role="alert" className="mt-1 text-sm text-rose-800">{loadError}</p>
                <button type="button" onClick={goToWaitingList} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">Về danh sách chờ</button>
            </div>
        );
    }

    if (!visit) {
        return (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
                <Stethoscope className="mx-auto h-10 w-10 text-amber-600" />
                <h1 className="mt-3 text-lg font-bold text-slate-800">Chưa chọn lượt khám</h1>
                <p className="mt-1 text-sm text-slate-600">Vui lòng bắt đầu một bệnh nhân từ danh sách chờ khám.</p>
                <button type="button" onClick={goToWaitingList} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">Về danh sách chờ</button>
            </div>
        );
    }

    // Chỉ sửa được phiếu khám khi bệnh nhân đang ở trong phòng; khi đang chờ cận lâm sàng hoặc quay lại
    // để kết luận thì bác sĩ chỉ xem lại.
    const waitingParaclinical = visit.status === 'WAITING_PARACLINICAL';
    const waitingConclusion = visit.status === 'WAITING_CONCLUSION';
    const readOnly = visit.status !== 'IN_EXAMINATION';
    // UC-56: không còn dịch vụ cận lâm sàng nào đang chờ (BR-30, BR-41).
    const concludable = visit.status === 'IN_EXAMINATION' || waitingConclusion;
    const transferable = clinicalData?.version === 0 && !loadError && !readOnly;
    // Đã lưu kết luận thì không chỉ định thêm CLS (quyết định 06/12/2026): backend bỏ PARACLINICAL khỏi availableNextSteps.
    const conclusionSaved = concludedVisitId === visit.id
        || (Array.isArray(clinicalData?.availableNextSteps) && !clinicalData.availableNextSteps.includes('PARACLINICAL'));
    // UC-49 AF-04: khi lượt khám chờ kết luận vẫn chỉ định thêm dịch vụ được (BF-04), cho đến khi lưu kết luận.
    const orderable = (visit.status === 'IN_EXAMINATION' || waitingConclusion) && !conclusionSaved;
    // Tab chuyển phòng chỉ mở khi lượt khám còn chuyển được (ví dụ khi tải lại trang bằng link).
    // Khi không chỉ định mới được nữa, tab chỉ định hiện danh sách đã chỉ định.
    let shownSection = activeSection;//showsection là tab hiện tại , active section là tab muốn mở
    if (activeSection === 'transfer' && !transferable) shownSection = 'clinical';
    if (activeSection === 'paraclinical' && !orderable) shownSection = 'orders';
    if ((activeSection === 'conclusion' || activeSection === 'prescription' || activeSection === 'follow-up') && !concludable) shownSection = 'clinical';
    // SRS 11.6, 11.8: tab Kê đơn / Hẹn tái khám vẫn mở được; khi chưa lưu kết luận, panel báo MSG105 / MSG127
    // và không cho lưu.
    const openConclusion = () => {
        if (shownSection === 'conclusion') return;
        if (readOnly) {
            setActiveSection('conclusion');
            return;
        }
        // UC-47 "Lưu và tiếp tục": phiếu khám phải hợp lệ; nếu không thì hiện lỗi và giữ nguyên tab.
        if (Object.keys(validateExamination(form, 'CONTINUE', icdQuery)).length) {
            save('CONTINUE', 'CONCLUSION');
            return;
        }
        setActiveSection('conclusion');
        save('CONTINUE', 'CONCLUSION');
    };
    const openParaclinical = () => {
        if (shownSection === 'paraclinical' || shownSection === 'orders' && !orderable) return;
        if (!orderable) {
            setActiveSection('orders');
            return;
        }
        if (readOnly) {
            // Đang chờ kết luận: phiếu khám không sửa nữa nên không cần lưu trước.
            if (!servicesRequest || Date.now() - servicesRequest.at > SERVICES_MAX_AGE_MS) {
                setServicesRequest(startServicesRequest());
            }
            setActiveSection('paraclinical');
            return;
        }
        // AF-04: phiếu khám phải hợp lệ (bắt buộc có chẩn đoán); nếu không thì hiện lỗi và giữ nguyên tab.
        if (Object.keys(validateExamination(form, 'CONTINUE', icdQuery)).length) {
            save('CONTINUE', 'PARACLINICAL');
            return;
        }
        // Danh sách đã tải khi mở trang; chỉ tải lại khi dữ liệu đã cũ.
        if (!servicesRequest || Date.now() - servicesRequest.at > SERVICES_MAX_AGE_MS) {
            setServicesRequest(startServicesRequest());
        }
        // Mở tab chỉ định ngay và lưu ngầm; việc chỉ định phải chờ lưu xong (xem `blocked`).
        setActiveSection('paraclinical');
        save('CONTINUE', 'PARACLINICAL');
    };
    const tabs = [
        [Stethoscope, 'Khám lâm sàng', 'clinical', () => setActiveSection('clinical')],
        [ClipboardPlus, 'Chỉ định cận lâm sàng', 'paraclinical', conclusionSaved ? null : openParaclinical],
        // Các chỉ định đã có của lượt khám, kèm hủy dịch vụ bệnh nhân từ chối (BR-25, BR-41).
        [ClipboardList, 'Danh sách đã chỉ định', 'orders', () => setActiveSection('orders')],
        // UC-56 Kết luận khám, UC-59 Kê đơn thuốc, UC-61 Tạo lịch hẹn tái khám.
        [FileCheck2, 'Kết luận', 'conclusion', concludable ? openConclusion : null],
        [Pill, 'Kê đơn', 'prescription', concludable ? () => setActiveSection('prescription') : null],
        [CalendarDays, 'Hẹn tái khám', 'follow-up', concludable ? () => setActiveSection('follow-up') : null],
        // UC-48: chỉ trước khi phiếu khám được lưu lần đầu (OQ-05, Q-33).
        [ArrowRightLeft, 'Chuyển phòng', 'transfer', transferable ? openTransfer : null],
    ];

    return (
        <main className="mx-auto max-w-[1600px] space-y-3 pb-8 text-slate-800">
            <header className="-mt-4">
                <div className="flex items-center gap-3"><Stethoscope className="h-7 w-7 text-teal-600" /><div><h1 className="text-2xl font-extrabold">Khám lâm sàng</h1><p className="flex items-center text-xs text-slate-400"><button type="button" onClick={returnToWaitingList} className="cursor-pointer font-semibold text-teal-700 hover:text-teal-900 hover:underline">Khám bệnh</button><span className="px-1">›</span><span>Khám lâm sàng</span></p></div></div>
            </header>

            {waitingParaclinical && <p role="status" className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-800">Bệnh nhân đang chờ thực hiện cận lâm sàng. Hồ sơ khám lâm sàng chỉ để xem.</p>}

            {pageError && <div role="alert" tabIndex={-1} className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{pageError}</div>}

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="grid gap-px bg-slate-100 md:grid-cols-3 xl:grid-cols-6">
                    <div className="flex items-center justify-between gap-2.5 bg-white px-3 py-1.5 xl:col-span-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                                <UserRound className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-bold leading-5">{visit.patientName}</p>
                                <p className="text-[11px] leading-4 text-slate-500">Mã BN: <strong>{visit.patientCode}</strong></p>
                            </div>
                        </div>
                        {visit.patientId && (
                            <button
                                type="button"
                                onClick={() => navigate(`/doctor/medical-records?patientId=${encodeURIComponent(visit.patientId)}`)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#127e7a] bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                title="Xem lịch sử khám của bệnh nhân"
                            >
                                <FolderHeart className="h-3.5 w-3.5" />
                                <span>Lịch sử khám</span>
                            </button>
                        )}
                    </div>
                    <div className="bg-white px-3 py-1.5"><Info label="Ngày sinh / Tuổi">{formatDate(visit.patientDob)} ({ageOf(visit.patientDob)} tuổi)</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Giới tính">{visit.patientGender}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Loại khám">{visitTypeLabel}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Số thẻ BHYT">{visit.mabhyt}</Info></div>
                </div>
                <div className="grid gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white px-3 py-1.5"><Info label="Nghề nghiệp">{visit.occupation}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Dân tộc">{visit.ethnicity}</Info></div>
                    <div className="bg-white px-3 py-1.5 lg:col-span-2"><Info label="Địa chỉ">{visit.address}</Info></div>
                </div>
                <div className="grid gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-3 lg:grid-cols-6">
                    <div className="bg-white px-3 py-1.5"><Info label="Mã lượt khám">{visit.sovaovien}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Số thứ tự">{visit.queueNumber}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Phòng khám">{queueInfo?.roomName}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Bác sĩ khám">{queueInfo?.doctorName}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Giờ bắt đầu khám">{formatTime(visit.denkhambenhluc)}</Info></div>
                    <div className="bg-white px-3 py-1.5"><Info label="Trạng thái lượt khám">{statusLabel}</Info></div>
                </div>
            </section>

            <nav className="flex gap-2 overflow-x-auto" aria-label="Các bước khám bệnh">
                {tabs.map(([Icon, label, id, action]) => <button key={label} type="button" onClick={action ?? undefined} disabled={!action || saving} className={`inline-flex min-w-40 items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold ${shownSection === id ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-white text-slate-500 disabled:opacity-60'}`}><Icon className="h-4 w-4" />{label}</button>)}
            </nav>

            {shownSection === 'prescription' ? (
                <PrescriptionPanel visitId={visit.id} />
            ) : shownSection === 'follow-up' ? (
                <FollowUpPanel visitId={visit.id} />
            ) : shownSection === 'conclusion' ? (
                <ConclusionPanel visitId={visit.id} onSaved={() => setConcludedVisitId(visit.id)} onClosed={setClosure} onOpenPrescription={() => setActiveSection('prescription')} />
            ) : shownSection === 'transfer' ? (
                <TransferRoomPanel visit={visit} currentRoomName={queueInfo?.roomName} onCancel={() => setActiveSection('clinical')} onDone={goToWaitingList} onVisitChanged={() => setReloadKey((key) => key + 1)} />
            ) : shownSection === 'orders' ? (
                <ParaclinicalOrderList
                    visitId={visit.id}
                    onCancelled={(result) => {
                        // BR-41: không còn dịch vụ nào phải làm nên lượt khám chuyển sang chờ kết luận.
                        if (result?.visitStatus === 'WAITING_CONCLUSION') {
                            toast.success(cancelledMessage(result));
                            goToWaitingList();
                        }
                    }}
                />
            ) : shownSection === 'paraclinical' ? (
                // UC-49: sau khi chỉ định, lượt khám chuyển sang Chờ cận lâm sàng nên phiếu khám đóng lại (MSG67).
                // render giao diện chỉ định cls
                <ParaclinicalOrderPanel visit={visit} initialServices={servicesRequest?.promise} blocked={saving} preliminaryDiagnosis={form.diagnoses.map((item) => item.name).join('; ')} onCancel={() => setActiveSection('clinical')} onCreated={(order) => { toast.success(createdMessage(order)); goToWaitingList(); }} />
            ) : <><div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_260px]">
                <fieldset disabled={readOnly} className="min-w-0 space-y-3">
                    {form.referralSource === REFERRAL_HEALTH_FACILITY && (
                        // BR-129; TT 32/2023/TT-BYT mẫu 15/BV1 mục I.13: nhập khi tiếp đón, sửa được ở đây.
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-2 text-sm font-bold">Nơi giới thiệu: {REFERRAL_SOURCE_LABELS[form.referralSource]}</h2><Field label="Chẩn đoán của nơi giới thiệu *" value={form.referralDiagnosis} onChange={set('referralDiagnosis')} placeholder="Ghi theo giấy giới thiệu..." maxLength={1000} error={fieldErrors.referralDiagnosis} /></section>
                    )}
                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-2 text-sm font-bold">Lý do vào viện</h2><Field label="Lý do khám / triệu chứng chính *" value={form.reason} onChange={set('reason')} placeholder="Nhập lý do khám, triệu chứng chính..." maxLength={1000} error={fieldErrors.reason} /></section>

                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-bold">Lịch sử khám bệnh</h2>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500"><tr><th className="w-12 px-4 py-2.5 text-center font-semibold">STT</th><th className="w-32 px-4 py-2.5 font-semibold">Ngày khám</th><th className="px-4 py-2.5 font-semibold">Lý do vào viện</th><th className="px-4 py-2.5 font-semibold">Chẩn đoán</th></tr></thead>
                                <tbody className="divide-y divide-slate-100 text-slate-700">
                                    {(clinicalData?.visitHistory ?? []).map((item, index) => <tr key={item.visitId}><td className="px-4 py-3 text-center text-slate-400">{index + 1}</td><td className="whitespace-nowrap px-4 py-3">{formatDate(item.visitedAt)}</td><td className="px-4 py-3">{item.reasonForVisit || '—'}</td><td className="px-4 py-3">{item.diagnosis || '—'}</td></tr>)}
                                    {!clinicalData?.visitHistory?.length && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">Chưa có lịch sử khám trước đó.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <MedicalHistoryPanel visitId={visit.id} />

                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <h2 className="mb-3 text-sm font-bold">Khám bệnh</h2>
                        <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-3"><div className="mb-3 flex items-center gap-2 text-xs font-bold text-teal-800"><HeartPulse className="h-4 w-4" />Sinh hiệu <span className="font-normal text-slate-400">• Thời điểm đo: {formatTime(clinicalData?.vitalSigns?.measuredAt ?? new Date())}</span></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(VITAL_RULES).map(([key, [label, unit]]) => <Vital key={key} label={label} value={form[key]} onChange={set(key)} unit={unit} error={fieldErrors[key]} />)}</div>{fieldErrors.vitals && <p className="mt-2 text-[11px] text-rose-600">{fieldErrors.vitals}</p>}<div className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Activity className="h-4 w-4 text-teal-600" />BMI: <strong className="text-slate-700">{bmi.value}</strong> kg/m²{bmi.category && <strong className="text-teal-700">({bmi.category})</strong>}</div></div>
                        <div className="mt-4"><Field label="1. Toàn thân" value={form.generalExam} onChange={set('generalExam')} placeholder="Mô tả tình trạng toàn thân..." maxLength={4000} rows={3} error={fieldErrors.generalExam} /></div>
                        <div className="mt-4"><Field label="2. Khám bộ phận" value={form.organExam} onChange={set('organExam')} placeholder="Nhập kết quả khám bộ phận..." maxLength={2000} rows={4} error={fieldErrors.organExam} /></div>
                        <div className="mt-4"><label className="block text-xs font-semibold text-slate-700">Chẩn đoán ban đầu (ICD-10)<input value={icdQuery} onChange={(event) => changeIcdQuery(event.target.value)} onKeyDown={(event) => {
                            if (event.key === 'Enter' && icdOptions.length) {
                                event.preventDefault();
                                addDiagnosis(icdOptions[0]);
                            }
                        }} placeholder="Nhập mã hoặc tên bệnh để tìm..." aria-invalid={fieldErrors.preliminaryDiagnosis ? 'true' : undefined} className={`mt-1 h-11 w-full rounded-lg border bg-white px-3 text-xs font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${fieldErrors.preliminaryDiagnosis ? 'border-rose-400' : 'border-slate-200'}`} /></label>
                            {icdQuery.trim().length >= 2 && icdOptions.length > 0 && <div className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">{icdOptions.map((option) => <button key={option.code} type="button" onClick={() => addDiagnosis(option)} disabled={form.diagnoses.some((item) => item.code === option.code)} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-xs hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40"><strong className="w-20 shrink-0 text-teal-700">{option.code}</strong><span>{option.name}</span></button>)}</div>}
                            {fieldErrors.preliminaryDiagnosis && <FieldError>{fieldErrors.preliminaryDiagnosis}</FieldError>}
                            <div className="mt-2 space-y-2">{form.diagnoses.map((item) => <div key={item.code} className="flex items-center gap-3 rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 text-xs"><strong className="w-20 shrink-0 text-teal-800">{item.code}</strong><span className="min-w-0 flex-1 text-slate-700">{item.name}</span><button type="button" onClick={() => set('diagnoses')(form.diagnoses.filter((diagnosis) => diagnosis.code !== item.code))} aria-label={`Xóa ${item.code}`} className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"><X className="h-4 w-4" /></button></div>)}</div>
                            <p className="mt-1 text-[10px] font-normal text-slate-500">Có thể chọn nhiều mã ICD-10.</p>
                        </div>
                    </section>
                </fieldset>

                <aside className="sticky top-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="flex items-center gap-2 text-sm font-bold"><CalendarDays className="h-4 w-4 text-teal-600" />Thông tin lượt khám</h2><dl className="mt-4 space-y-3 text-xs">{[['Mã lượt khám', visit.sovaovien], ['Ngày khám', formatDate(visit.thoigianvaovien)], ['Giờ đăng ký', formatTime(visit.thoigianvaovien)], ['Giờ bắt đầu khám', formatTime(visit.denkhambenhluc)], ['Số thứ tự', visit.queueNumber], ['Loại khám', visitTypeLabel], ['Phòng khám', queueInfo?.roomName], ['Bác sĩ khám', queueInfo?.doctorName]].map(([label, value]) => <div key={label} className="grid grid-cols-[88px_1fr] gap-2"><dt className="text-slate-400">{label}</dt><dd className="font-semibold text-slate-700">{value || '—'}</dd></div>)}</dl><div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />{statusLabel}</div></aside>
            </div>

                <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={returnToWaitingList} disabled={saving} className="min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-600 disabled:opacity-50">Quay lại danh sách</button>{!readOnly && <button type="button" onClick={saveDraft} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{saving ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Save aria-hidden="true" className="h-4 w-4" />}{saving ? 'Đang lưu…' : 'Lưu'}</button>}</div>
            </>}

            <ConfirmModal
                isOpen={Boolean(pendingLeave)}
                title="Rời khỏi trang khám?"
                description={MSG.UNSAVED_CHANGES}
                confirmText="Loại bỏ"
                cancelText="Tiếp tục chỉnh sửa"
                variant="destructive"
                onConfirm={() => { const leave = pendingLeave; setPendingLeave(null); leave?.(); }}
                onClose={() => setPendingLeave(null)}
            />
            {closure && <ClosedRecordPrintDialog closure={closure} api={visitApi} onDone={goToWaitingList} />}
        </main>
    );
}
