import { dayMonthYear, shortDate } from './useFollowUpForm';
import { longDate } from './usePrescriptionForm';

// BR-124: the appointment is usable for 10 working days from the follow-up date.
const VALIDITY_WORKING_DAYS = 10;

function Line({ label, children }) {
    return <p><span>{label}</span> {children || '……………………'}</p>;
}

/** A printed tick box: "☒" when the patient has this gender, "☐" otherwise. */
function GenderBox({ label, checked }) {
    return <span>{label} <span aria-hidden="true">{checked ? '☒' : '☐'}</span></span>;
}

function diagnosisText(item) {
    return item ? `${item.code} – ${item.name}` : '';
}

/**
 * UC-62 Print Follow-up Appointment: the "Giấy hẹn khám lại" with its 10-working-day validity (BR-124), laid out as
 * the form chosen by the team on 30/11/2026 (mẫu số 05, Nghị định 146/2018/NĐ-CP). That form was replaced by
 * TT 01/2025/TT-BYT Phụ lục V from 01/01/2026 (Điều 15 khoản 5 điểm đ); keeping it is a team decision.
 * The governing body is printed as "Bộ Y tế" (team decision, 30/11/2026); the hour is left as dots. An outpatient visit
 * starts and ends on the visit date, so "Ngày vào viện" and "Ngày ra viện" print that date too.
 */
export function FollowUpSlip({ slip }) {
    const patient = slip.patient ?? {};
    const facility = slip.facility ?? {};
    const insurance = slip.insurance;
    const secondary = (slip.secondaryDiagnoses ?? []).map(diagnosisText).join('; ');
    return (
        <article
            aria-label="Giấy hẹn khám lại"
            className="follow-up-sheet space-y-1.5 rounded-2xl border border-slate-200 bg-white p-6 font-['Times_New_Roman',serif] text-[13px] leading-[1.5] text-black"
        >
            <header className="grid grid-cols-2 gap-4">
                <div className="space-y-0.5 text-center">
                    <div className="uppercase">Bộ Y tế</div>
                    <div className="font-bold uppercase">{facility.name || 'Tên cơ sở khám bệnh chữa bệnh'}</div>
                    {/* "Số": the facility's operating licence number (team decision, 30/11/2026). */}
                    <div>Số: <strong>{facility.licenseNumber || '…………………'}</strong></div>
                </div>
                <div className="text-center">
                    <div className="font-bold uppercase">Cộng hòa xã hội chủ nghĩa Việt Nam</div>
                    <div className="font-bold">Độc lập - Tự do - Hạnh phúc</div>
                </div>
            </header>

            <h2 className="pt-3 text-center text-[20px] font-extrabold uppercase tracking-wide">Giấy hẹn khám lại</h2>
            {/* SRS 11.9: the preview shows the appointment slip number (BR-53). */}
            <p className="pb-2 text-center">Số giấy hẹn: <strong className="font-mono">{slip.slipNumber || '……'}</strong></p>

            <p className="flex flex-wrap justify-between gap-x-6">
                <span>Họ tên người bệnh: <strong className="uppercase">{patient.fullName}</strong></span>
                <span className="flex gap-4">
                    <GenderBox label="Nam" checked={patient.gender === 'Nam'} />
                    <GenderBox label="Nữ" checked={patient.gender === 'Nữ'} />
                </span>
            </p>
            <Line label="Sinh ngày:">{shortDate(patient.birthDate)}</Line>
            <Line label="Địa chỉ:">{patient.address}</Line>
            <Line label="Số thẻ bảo hiểm y tế:">{insurance?.cardNumber}</Line>
            <p>
                Hạn sử dụng: Từ {insurance?.validFrom ? shortDate(insurance.validFrom) : '……/……/………'} Đến{' '}
                {insurance?.validTo ? shortDate(insurance.validTo) : '……/……/………'}
            </p>
            <Line label="Ngày khám bệnh:">{shortDate(slip.visitDate)}</Line>
            <p>
                Ngày vào viện: {shortDate(slip.visitDate) || '……/……/………'} &nbsp;&nbsp; Ngày ra viện:{' '}
                {shortDate(slip.visitDate) || '……/……/………'}
            </p>
            <Line label="Chẩn đoán:">{diagnosisText(slip.diagnosis)}</Line>
            <Line label="Bệnh kèm theo:">{secondary}</Line>
            <p className="indent-8">
                Hẹn khám lại vào ….. giờ <strong>{dayMonthYear(slip.followUpDate)}</strong>, hoặc đến bất kỳ thời gian
                nào trước ngày hẹn khám lại nếu có dấu hiệu (triệu chứng) bất thường.
            </p>
            <p className="indent-8">
                Giấy hẹn khám lại chỉ có giá trị sử dụng 01 lần trong thời hạn {VALIDITY_WORKING_DAYS} ngày làm việc,
                kể từ ngày hẹn khám lại./.
            </p>
            {slip.advice && <p className="whitespace-pre-line">Lời dặn: {slip.advice}</p>}

            <div className="grid grid-cols-2 gap-4 pt-2 text-center">
                <div />
                <div className="italic">………, {longDate(slip.printedAt ?? new Date().toISOString()).replace('Ngày', 'ngày')}</div>
                <div>
                    <div className="font-bold uppercase">Bác sĩ, y sĩ khám bệnh</div>
                    <div className="italic">(Ký tên)</div>
                    <div className="signature-space h-14" />
                    <div className="font-bold">{slip.doctorName}</div>
                </div>
                <div>
                    <div className="font-bold uppercase">Đại diện cơ sở khám bệnh chữa bệnh</div>
                    <div className="italic">(Ký tên, đóng dấu)</div>
                    <div className="signature-space h-14" />
                </div>
            </div>
        </article>
    );
}

export default FollowUpSlip;
