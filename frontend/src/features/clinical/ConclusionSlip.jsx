import { shortDate } from './useFollowUpForm';
import { longDate } from './usePrescriptionForm';
import { Barcode } from '../technician/Barcode';

function Line({ label, children }) {
    return <p><span>{label}</span> {children || '……………………'}</p>;
}

function diagnosisText(item) {
    return item ? `${item.code} – ${item.name}` : '';
}

/**
 * UC-57 Print Conclusion: the conclusion slip of a closed record with the content of Report 3 UC-57 step 2 (facility,
 * patient, visit code and date, examination room, diagnoses with ICD-10 codes, treatment plan and outcome, advice, the
 * Doctor's academic title and name). No legal form is named for it, so the layout follows the follow-up slip
 * (ASSUMPTION, docs/uc-57-print-conclusion.md). A reprint carries "Bản sao" (PO 23/11/2026).
 */
export function ConclusionSlip({ slip }) {
    const patient = slip.patient ?? {};
    const facility = slip.facility ?? {};
    const secondary = (slip.secondaryDiagnoses ?? []).map(diagnosisText).join('; ');
    return (
        <article
            aria-label="Phiếu kết luận khám bệnh"
            className="conclusion-sheet space-y-1.5 rounded-2xl border border-slate-200 bg-white p-6 font-['Times_New_Roman',serif] text-[13px] leading-[1.5] text-black"
        >
            {/* Thong tin co so ben trai (khong xuong dong), ma vach + ma luot kham ben phai */}
            <header className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-0.5 whitespace-nowrap">
                    <div className="font-bold uppercase">{facility.name}</div>
                    {facility.address && <div className="text-[12px]">Địa chỉ: {facility.address}</div>}
                    {facility.phone && <div className="text-[12px]">Điện thoại: {facility.phone}</div>}
                    {facility.code && <div className="text-[12px]">Mã cơ sở KBCB: {facility.code}</div>}
                </div>
                {slip.visitCode && (
                    <div className="flex shrink-0 flex-col items-center">
                        <Barcode value={slip.visitCode} module={1.1} showValue={false} />
                        <div>Mã lượt khám: <strong className="font-mono">{slip.visitCode}</strong></div>
                    </div>
                )}
            </header>

            <h2 className="py-3 text-center text-[20px] font-extrabold uppercase tracking-wide">Kết luận</h2>

            <p className="flex flex-wrap justify-between gap-x-6">
                <span>Họ và tên: <strong className="uppercase">{patient.fullName}</strong></span>
                <span>Giới tính: {patient.gender || '……'}</span>
            </p>
            <p>Ngày sinh: {shortDate(patient.birthDate) || '……/……/………'}</p>
            <Line label="Địa chỉ:">{patient.address}</Line>
            {/* Chi luot kham BHYT moi co so the va han the */}
            {patient.insuranceNumber && (
                <p className="flex flex-wrap justify-between gap-x-6">
                    <span>Số thẻ BHYT: <strong className="font-mono">{patient.insuranceNumber}</strong></span>
                    <span>Hạn thẻ: từ {shortDate(patient.insuranceValidFrom) || '……'} đến {shortDate(patient.insuranceValidTo) || '……'}</span>
                </p>
            )}
            <p className="flex flex-wrap justify-between gap-x-6">
                <span>Ngày khám bệnh: {shortDate(slip.visitDate)}</span>
                <span>Phòng khám: {slip.roomName || '……'}</span>
            </p>
            <Line label="Chẩn đoán:">{diagnosisText(slip.diagnosis)}</Line>
            <Line label="Bệnh kèm theo:">{secondary}</Line>
            <Line label="Hướng điều trị:">{slip.treatmentPlan}</Line>
            {/* Chu tu do (V63), co the nhieu dong; de trong thi khong in dong nay */}
            {slip.treatmentResult?.trim() && (
                <p className="whitespace-pre-line"><span>Kết quả điều trị:</span> {slip.treatmentResult}</p>
            )}
            {slip.advice && <p className="whitespace-pre-line">Lời dặn: {slip.advice}</p>}

            <div className="flex justify-end pt-2">
                <div className="w-72 text-center">
                    <div className="italic">………, {longDate(slip.printedAt ?? new Date().toISOString()).replace('Ngày', 'ngày')}</div>
                    <div className="font-bold">Bác sĩ khám bệnh</div>
                    <div className="italic">(ký, ghi rõ họ tên)</div>
                    <div className="signature-space h-14" />
                    <div className="font-bold">{slip.doctorName}</div>
                </div>
            </div>
        </article>
    );
}

export default ConclusionSlip;
