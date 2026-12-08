import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, LoaderCircle, Printer } from 'lucide-react';
import visitApi from '../visits/visitApi';
import { VISIT_TYPE_LABELS, ageText } from '../visits/visitData';
import { Barcode } from '../technician/Barcode';
import { printErrorMessage } from './clinicalData';
import { OrderSlipPreview } from './OrderSlipPreview';

/** A self-pay visit's services have no room until the payment (BR-50-01, BR-50-02). */
function roomLabel(sheet, insured) {
    if (!sheet.room) return insured ? 'Chưa có phòng thực hiện' : 'Phân phòng sau khi thanh toán';
    return `${sheet.room.roomName}${sheet.room.location ? ` – ${sheet.room.location}` : ''}`;
}

/** Age on the order date in years and months, e.g. "76 tuổi 8 tháng" or "9 tháng", like the examination ticket. */
function ageOf(patient, orderedAt) {
    if (patient.dateOfBirth) return ageText(patient.dateOfBirth, orderedAt ? new Date(orderedAt) : new Date());
    if (patient.age != null) return `${patient.age} tuổi`;
    return patient.birthYear ?? '—';
}

/** Time the slip is printed, e.g. "11:42 17/11/2026" (clinic time). */
function printTime(iso) {
    return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
    }).format(iso ? new Date(iso) : new Date()).replace(',', '');
}

/** Order time as dd/MM/yyyy HH:mm (clinic time). */
function orderTime(iso) {
    if (!iso) return '—';
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(iso));
    const part = (type) => parts.find((item) => item.type === type)?.value;
    return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

/** "31/12/2026" from an ISO date. */
function shortDate(value) {
    if (!value) return '……/……/………';
    const [year, month, day] = String(value).slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
}

/** Year of birth and age, e.g. "1950 (76 tuổi 8 tháng)". */
function birthYearAndAge(patient, orderedAt) {
    const age = ageOf(patient, orderedAt);
    if (patient.birthYear == null) return age;
    return age === patient.birthYear ? String(patient.birthYear) : `${patient.birthYear} (${age})`;
}

function Field({ label, children, className = '' }) {
    return (
        <span className={className}>
            <strong>{label}</strong> {children}
        </span>
    );
}

/**
 * UC-50 Print Paraclinical Order: the whole order on one sheet, each service with its performing room and
 * location (BR-50-04), laid out like the clinic's printed paraclinical forms (header with barcode, priority boxes,
 * patient lines, bordered request table, ordering Doctor's signature). No amounts (BR-50-06) and no queue number
 * (BR-50-02). TBD: printer integration (HW-01); it uses the browser print dialog.
 */
export function ParaclinicalOrderSlip({ slip }) {
    const patient = slip.patient ?? {};
    const facility = slip.facility ?? {};
    const visitType = VISIT_TYPE_LABELS[patient.visitType] || patient.visitType;
    const emergency = slip.mucdochidinh === 'Cấp cứu';
    // Dịch vụ theo mã chỉ định tăng dần; ô "Nơi thực hiện" chỉ gộp các dòng liền nhau cùng phòng.
    const rows = slip.sheets
        .flatMap((sheet) => sheet.services.map((service) => ({ service, sheet })))
        .sort((a, b) => a.service.machidinh.localeCompare(b.service.machidinh, 'vi', { numeric: true }))
        .map((row, index, all) => {
            if (index > 0 && all[index - 1].sheet === row.sheet) return { ...row, roomSpan: 0 };
            let roomSpan = 1;
            while (all[index + roomSpan]?.sheet === row.sheet) roomSpan += 1;
            return { ...row, roomSpan };
        });

    return (
        <div className="paraclinical-order-print">
            {/* A4 portrait; only present while this slip is being printed. The page margin is 0 so the browser has no
                room for its own header and footer (date, title, URL); the slip's padding gives the white border. */}
            <style>{'@media print { @page { size: A4 portrait; margin: 0; } .paraclinical-order-print { padding: 12mm 14mm; } }'}</style>
            <article
                aria-label="Phiếu chỉ định cận lâm sàng"
                className="paraclinical-order-sheet flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 font-['Times_New_Roman',serif] text-[14px] leading-[1.5] text-black"
            >
                {/* Print time, small, in the top margin of the page. */}
                <div className="-mt-[8mm] mb-1 text-[10px] leading-none text-slate-600">In lúc: {printTime(slip.printedAt)}</div>
                <header className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="leading-6">
                            <div className="text-[16px] font-extrabold uppercase">{facility.tenCskcb}</div>
                            {facility.diachi && <div className="text-[13px]">Địa chỉ: {facility.diachi}</div>}
                            {facility.sodienthoai && <div className="text-[13px]">SĐT: {facility.sodienthoai}</div>}
                        </div>
                    </div>
                    {/* Pulled into the page margin by its quiet zone so the clinic address has more room on one line. */}
                    <div className="-mr-3 shrink-0 text-right">
                        <div className="pr-3 text-[15px] font-bold">Số: {slip.sophieu}</div>
                        {/* Số phiếu đã in ngay phía trên nên mã vạch không in lại dòng số. */}
                        <Barcode value={slip.sophieu} module={1.1} showValue={false} />
                    </div>
                </header>

                <div className="my-2 text-center">
                    <h2 className="text-[22px] font-extrabold uppercase tracking-wide">Phiếu chỉ định cận lâm sàng</h2>
                    <div className="mt-1 flex items-center justify-center gap-3 text-[14px] italic">
                        <span>Thường</span>
                        <span className="inline-flex h-6 w-6 items-center justify-center border border-black font-bold not-italic">{emergency ? '' : 'X'}</span>
                        <span className="text-red-700">Cấp cứu</span>
                        <span className="inline-flex h-6 w-6 items-center justify-center border border-red-700 font-bold not-italic">{emergency ? 'X' : ''}</span>
                    </div>
                </div>

                <div className="space-y-1">
                    <div className="flex flex-wrap gap-x-6">
                        <Field label="Họ và tên:" className="flex-1"><span className="font-bold uppercase">{patient.fullName}</span></Field>
                        <Field label="Giới tính:">{patient.gender || '—'}</Field>
                        <Field label="Năm sinh:">{birthYearAndAge(patient, slip.orderedAt)}</Field>
                    </div>
                    <div className="flex flex-wrap gap-x-6">
                        <Field label="Mã BN:">{patient.patientCode}</Field>
                        <Field label="Mã lượt khám:">{patient.visitCode || '—'}</Field>
                    </div>
                    <div className="flex flex-wrap gap-x-6">
                        <Field label="Đối tượng:">{visitType}</Field>
                        {patient.insuranceCardNumber && (
                            <Field label="Số thẻ BHYT:" className="flex-1">{patient.insuranceCardNumber}</Field>
                        )}
                    </div>
                    {patient.visitType === 'BHYT' && (
                        <div>
                            <Field label="Hạn thẻ:">
                                từ {shortDate(patient.insuranceValidFrom)} đến {shortDate(patient.insuranceValidTo)}
                            </Field>
                        </div>
                    )}
                    <div><Field label="Địa chỉ:">{patient.address || '—'}</Field></div>
                    <div className="flex flex-wrap gap-x-6">
                        <Field label="Phòng:" className="flex-1">{slip.orderingRoom || '—'}</Field>
                        {slip.orderingDepartment && <span>({slip.orderingDepartment})</span>}
                    </div>
                    <div><Field label="Chẩn đoán:">{slip.chandoansobo || '—'}</Field></div>
                </div>

                <table className="mt-2 w-full border-collapse border border-black">
                    <thead>
                        <tr>
                            <th scope="col" colSpan={4} className="border border-black px-2.5 py-1.5 text-left font-bold">Yêu cầu chỉ định</th>
                        </tr>
                        <tr>
                            <th scope="col" className="w-12 border border-black px-2 py-1.5">STT</th>
                            <th scope="col" className="border border-black px-2.5 py-1.5 text-left">Tên dịch vụ</th>
                            <th scope="col" className="w-16 border border-black px-2 py-1.5">Số lượng</th>
                            <th scope="col" className="w-[32%] border border-black px-2.5 py-1.5 text-left">Nơi thực hiện</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(({ service, sheet, roomSpan }, index) => (
                            <tr key={service.machidinh} className="h-8 align-middle">
                                <td className="border border-black px-2 text-center">{index + 1}</td>
                                <td className="border border-black px-2.5">{service.tenchidinh}</td>
                                <td className="border border-black px-2 text-center tabular-nums">{Number(service.soluong ?? 1).toLocaleString('vi-VN')}</td>
                                {roomSpan > 0 && (
                                    <td rowSpan={roomSpan} className="border border-black px-2.5 font-semibold" data-testid="slip-room">
                                        {roomLabel(sheet, patient.visitType === 'BHYT')}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>

                {/* The signature sits lower on the page instead of right under a short table. */}
                <div className="mt-4 flex justify-end">
                    <div className="w-72 text-center">
                        <div className="italic">Thời gian chỉ định: {orderTime(slip.orderedAt)}</div>
                        <div className="font-bold">Bác sĩ chỉ định</div>
                        <div className="italic text-[13px]">(Ký, ghi rõ họ tên)</div>
                        <div className="h-16" />
                        <div className="font-bold">{slip.doctorName}</div>
                    </div>
                </div>
            </article>
        </div>
    );
}

/**
 * "In phiếu chỉ định": loads the slip and opens the browser print dialog. The print is not logged and every print
 * is the same (no first print / reprint distinction).
 * The slip is rendered straight into `document.body`: inside the page it would sit in the scrolling `main` of the
 * layout, which the print view clips. It is hidden on screen and shown only when printing.
 */
export function PrintOrderButton({ orderId, api = visitApi, className = '' }) {
    const [job, setJob] = useState(null);
    const [printing, setPrinting] = useState(false);
    const [error, setError] = useState('');
    // phieu dang xem truoc tren man hinh (null = dang an)
    const [preview, setPreview] = useState(null);
    const [loadingPreview, setLoadingPreview] = useState(false);

    // Open the dialog only once the slip is in the DOM, then remove it so another order's print does not include it.
    useEffect(() => {
        if (!job) return undefined;
        const done = () => setJob(null);
        window.addEventListener('afterprint', done, { once: true });
        window.print();
        return () => window.removeEventListener('afterprint', done);
    }, [job]);

    const handlePrint = async () => {
        setPrinting(true);
        setError('');
        try {
            const slip = await api.prepareParaclinicalOrderPrint(orderId);
            setJob({ slip, id: Date.now() });
        } catch (err) {
            setError(printErrorMessage(err));
        } finally {
            setPrinting(false);
        }
    };

    // bam lan 1 tai phieu va hien ra, bam lan 2 thi an di (API chi doc, khong ghi gi vao DB)
    const handlePreview = async () => {
        if (preview) {
            setPreview(null);
            return;
        }
        setLoadingPreview(true);
        setError('');
        try {
            setPreview(await api.prepareParaclinicalOrderPrint(orderId));
        } catch (err) {
            setError(printErrorMessage(err));
        } finally {
            setLoadingPreview(false);
        }
    };

    return (
        <div className={`space-y-3 ${className}`}>
            <div className="inline-flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={handlePreview}
                    disabled={loadingPreview}
                    aria-expanded={Boolean(preview)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {loadingPreview
                        ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                        : <Eye aria-hidden="true" className="h-4 w-4" />}
                    {loadingPreview ? 'Đang tải phiếu…' : preview ? 'Ẩn xem trước' : 'Xem trước phiếu'}
                </button>
                <button
                    type="button"
                    onClick={handlePrint}
                    disabled={printing}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-700 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                >
                    {printing
                        ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                        : <Printer aria-hidden="true" className="h-4 w-4" />}
                    {printing ? 'Đang chuẩn bị phiếu…' : 'In phiếu chỉ định'}
                </button>
            </div>
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            {preview && (
                <OrderSlipPreview onHide={() => setPreview(null)}>
                    <ParaclinicalOrderSlip slip={preview} />
                </OrderSlipPreview>
            )}
            {job && createPortal(
                <div className="hidden print:block">
                    <ParaclinicalOrderSlip slip={job.slip} />
                </div>,
                document.body,
            )}
        </div>
    );
}

export default ParaclinicalOrderSlip;
