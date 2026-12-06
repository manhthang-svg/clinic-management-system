import { useId } from 'react';
import { AlertTriangle, History, LoaderCircle, Lock, Pill, Save, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import defaultVisitApi from '../visits/visitApi';
import { BUTTON, formatDateTime } from './clinicalData';
import { LIMITS, MSG, formFromResponse, newLine, SUBMIT_MSG } from './usePrescriptionForm';
import { PrescriptionSubmitDialog } from './PrescriptionSubmitDialog';
import { PrescriptionSubmissionHistory } from './PrescriptionSubmissionHistory';
import { SubmissionResult } from './SubmissionResult';
import { MedicineSearch } from './MedicineSearch';
import { FieldError, MedicineLine } from './MedicineLine';
import { usePrescriptionPanel } from './usePrescriptionPanel';

export const inputClass = 'w-full rounded-lg border bg-white px-2.5 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50';

function NoteField({ label, value, onChange, error, disabled }) {
    const id = useId();
    return (
        <div>
            <label htmlFor={id} className="block text-xs font-semibold text-slate-700">{label}</label>
            <textarea
                id={id}
                rows={2}
                maxLength={LIMITS.notes}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                aria-invalid={error ? 'true' : undefined}
                className={`${inputClass} mt-1 resize-y py-2 ${error ? 'border-rose-400' : 'border-slate-200'}`}
            />
            <FieldError>{error}</FieldError>
        </div>
    );
}

/** "2026-11-10" → "10/11/2026" without a time-zone shift. */
function formatDate(value) {
    if (!value) return '';
    const [year, month, day] = String(value).split('-');
    return `${day}/${month}/${year}`;
}

/** BR-59-07: a child under 72 months needs the age in months, weight and accompanying person; missing ones are marked. */
function ChildData({ child }) {
    const missing = (label) => <span className="font-semibold text-amber-700">Chưa có — {MSG.CHILD_DATA_MISSING(label)}</span>;
    return (
        <section aria-label="Thông tin trẻ dưới 72 tháng tuổi" className="space-y-1 rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-slate-700">
            <h2 className="text-sm font-bold text-sky-900">Trẻ dưới 72 tháng tuổi</h2>
            <p><span className="font-semibold">Tuổi:</span> {child.ageMonths} tháng</p>
            <p><span className="font-semibold">Cân nặng:</span> {child.weightKg != null ? `${Number(child.weightKg).toLocaleString('vi-VN')} kg` : missing('cân nặng')}</p>
            <p><span className="font-semibold">Người đưa trẻ đến khám:</span> {child.accompanyingPerson || missing('thông tin người đưa trẻ đến khám')}</p>
        </section>
    );
}

/**
 * UC-59 Prescribe Medication: one ordinary prescription per visit; the record stays open after saving. UC-90: a saved
 * prescription is sent to the national prescription system (no digital signature, BR-47); UC-91 shows the answer.
 */
// Cot bat buoc cua bang thuoc: hien dau * do canh tieu de
const REQUIRED_COLUMNS = ['Liều mỗi lần', 'Lần/ngày', 'Số ngày', 'SL', 'Cách dùng'];

export function PrescriptionPanel({ visitId, api = defaultVisitApi, onSaved }) {
    const {
      change,
      confirmDelete,
      data,
      deleting,
      dirty,
      errors,
      form,
      loadError,
      loading,
      longTermAllowed,
      pageError,
      prescriptionRef,
      remove,
      saving,
      sending,
      setConfirmDelete,
      setData,
      setForm,
      setLine,
      setReloadKey,
      setSavedForm,
      setSending,
      setShowHistory,
      showHistory,
      submit,
      titleId,
    } = usePrescriptionPanel({ api, onSaved, visitId });

    if (loading) {
        return <div role="status" className="flex min-h-40 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500"><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />Đang tải đơn thuốc…</div>;
    }
    if (loadError) {
        return <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{loadError}</p>;
    }

    // EF-07: without the link codes the form is shown but disabled.
    const linkCodeMessages = [
        data?.prescriberLinkCodeMissing && MSG.LINK_CODE_MISSING(MSG.PRESCRIBER),
        data?.facilityLinkCodeMissing && MSG.LINK_CODE_MISSING(MSG.FACILITY),
    ].filter(Boolean);
    const locked = Boolean(data?.sent) || !data?.conclusionSaved || linkCodeMessages.length > 0;
    const accepted = data?.status ? data.status === 'ACCEPTED' : Boolean(data?.sent);
    // UC-90 step 1: a saved, unchanged prescription that is pending, rejected or sent without an answer.
    // BR-59-17: the facility must have added the Doctor to the national system (UC-93).
    const canSend = Boolean(data?.prescriptionId) && !accepted && !dirty && Boolean(data?.conclusionSaved)
        && linkCodeMessages.length === 0 && !data?.prescriberNotAddedToFacility;
    // UC-59 AF-03 (P03): only a prescription that was never sent.
    const canDelete = Boolean(data?.prescriptionId) && data?.status === 'PENDING';
    // UC-92 step 1: "Sửa đơn" brings the Doctor to the first field of the prescription, which stays editable.
    const editPrescription = () => {
        const section = prescriptionRef.current;
        section?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        section?.querySelector('input:not([disabled]), textarea:not([disabled])')?.focus();
    };
    const finishSending = (prescription) => {
        setSending(false);
        if (!prescription) {
            setReloadKey((key) => key + 1); // AF-02: reload to show the attempt without an answer.
            return;
        }
        const values = formFromResponse(prescription);
        setData(prescription);
        setForm(values);
        setSavedForm(values);
        if (prescription.lastSubmission?.result === 'ACCEPTED') {
            toast.success(SUBMIT_MSG.ACCEPTED(prescription.prescriptionCode));
        }
    };
    const closeSending = () => {
        setSending(false);
        setReloadKey((key) => key + 1); // A refused send may have copied the diagnoses, which changes the version.
    };
    return (
        <>
        <form
            noValidate
            aria-label="Kê đơn thuốc"
            onSubmit={(event) => { event.preventDefault(); void submit(); }}
            className="space-y-3"
        >
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-sm font-bold">Chẩn đoán (theo kết luận)</h2>
                <p className="text-xs text-slate-700">{data?.diagnosis || '—'}</p>
                {data?.diagnoses?.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                        {data.diagnoses.map((item, index) => (
                            <li key={item.code} className={`rounded-md border px-2 py-1 text-xs ${index === 0 ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                                <strong>{item.code}</strong> {item.name}{index === 0 && ' (bệnh chính)'}
                            </li>
                        ))}
                    </ul>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <span className="font-semibold text-slate-500">Dị ứng thuốc:</span>
                    {data?.allergies?.length
                        ? data.allergies.map((allergy) => (
                            <span key={allergy} className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700">
                                <AlertTriangle aria-hidden="true" className="h-3 w-3" />{allergy}
                            </span>
                        ))
                        : <span className="text-xs text-slate-500">Chưa ghi nhận dị ứng thuốc</span>}
                </div>
                <p className="text-xs">
                    <span className="font-semibold text-slate-500">Ngày tái khám:</span>{' '}
                    {data?.followUpDate ? formatDate(data.followUpDate) : <span className="text-slate-500">Chưa hẹn tái khám</span>}
                </p>
            </section>

            {data?.child && <ChildData child={data.child} />}

            {!data?.conclusionSaved && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{MSG.CONCLUSION_REQUIRED}</p>}
            {linkCodeMessages.map((message) => <p key={message} role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{message}</p>)}
            {data?.prescriptionId && !accepted && data?.prescriberNotAddedToFacility && linkCodeMessages.length === 0 && (
                <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{SUBMIT_MSG.NOT_ADDED}</p>
            )}
            <SubmissionResult
                data={data}
                canResend={canSend}
                dirty={dirty}
                onResend={() => setSending(true)}
                onEdit={editPrescription}
            />

            <section ref={prescriptionRef} aria-labelledby={`${titleId}`} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h2 id={titleId} className="flex items-center gap-2 text-base font-bold"><Pill aria-hidden="true" className="h-4 w-4 text-teal-600" />Đơn thuốc</h2>
                        {data?.prescriptionCode
                            ? (
                                <p className="mt-0.5 text-xs text-slate-600">
                                    Mã đơn thuốc <strong className="font-mono text-sm text-slate-900">{data.prescriptionCode}</strong>
                                    {data.prescribedAt && ` · kê lúc ${formatDateTime(data.prescribedAt)}`}
                                    {data.doctorName && ` · ${data.doctorName}`}
                                </p>
                            )
                            : <p className="mt-0.5 text-xs text-slate-500">Mã đơn thuốc được tạo khi lưu đơn lần đầu.</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {!locked && (
                            <button
                                type="submit"
                                disabled={saving}
                                className={BUTTON.primary}
                            >
                                {saving ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Save aria-hidden="true" className="h-4 w-4" />}
                                {saving ? 'Đang lưu…' : 'Lưu đơn thuốc'}
                            </button>
                        )}
                        {canSend && (
                            <button
                                type="button"
                                onClick={() => setSending(true)}
                                className={BUTTON.outline}
                            >
                                <Send aria-hidden="true" className="h-4 w-4" />Gửi đơn
                            </button>
                        )}
                        {data?.lastSubmission && (
                            <button
                                type="button"
                                onClick={() => setShowHistory((open) => !open)}
                                aria-expanded={showHistory}
                                className={BUTTON.neutral}
                            >
                                <History aria-hidden="true" className="h-4 w-4" />Kết quả gửi
                            </button>
                        )}
                        {canDelete && (
                            <button
                                type="button"
                                onClick={() => setConfirmDelete(true)}
                                disabled={deleting || confirmDelete}
                                className={BUTTON.danger}
                            >
                                <Trash2 aria-hidden="true" className="h-4 w-4" />Xóa đơn
                            </button>
                        )}
                    </div>
                </div>
                {data?.prescriptionId && !accepted && dirty && <p className="text-xs text-slate-500">Lưu đơn thuốc trước khi gửi.</p>}

                {confirmDelete && (
                    <div role="alertdialog" aria-label="Xóa đơn thuốc" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm">
                        <p className="text-rose-900">{MSG.DELETE_CONFIRM(data.prescriptionCode)}</p>
                        <div className="mt-2 flex justify-end gap-2">
                            <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-600 disabled:opacity-50">Hủy</button>
                            <button type="button" onClick={() => { void remove(); }} disabled={deleting} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                                {deleting && <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />}
                                {deleting ? 'Đang xóa…' : 'Xóa đơn'}
                            </button>
                        </div>
                    </div>
                )}

                {showHistory && data?.prescriptionId && (
                    <section aria-label="Kết quả gửi" className="space-y-2">
                        <h3 className="text-sm font-bold">Kết quả gửi</h3>
                        <PrescriptionSubmissionHistory key={data.version} prescriptionId={data.prescriptionId} api={api} />
                    </section>
                )}

                {pageError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">{pageError}</p>}

                {!locked && (
                    <MedicineSearch
                        searchMedicines={api.searchMedicines}
                        chosenIds={form.lines.map((line) => line.medicineId)}
                        onPick={(medicine) => change({ ...form, lines: [...form.lines, newLine(medicine)] })}
                    />
                )}

                {form.lines.length === 0
                    ? <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">Chưa có thuốc nào trong đơn.</p>
                    : (
                        <div className="space-y-1.5">
                        <div className="overflow-x-auto border border-slate-200">
                            <table className="w-full min-w-[80rem] table-fixed border-collapse text-left text-sm text-slate-800">
                                <caption className="sr-only">Các thuốc trong đơn</caption>
                                <colgroup>
                                    <col className="w-10" />
                                    <col className="w-48" />
                                    <col className="w-40" />
                                    <col className="w-16" />
                                    <col className="w-24" />
                                    <col className="w-32" />
                                    <col className="w-20" />
                                    <col className="w-20" />
                                    <col className="w-20" />
                                    <col className="w-44" />
                                    <col className="w-28" />
                                    <col className="w-12" />
                                </colgroup>
                                <thead className="bg-slate-100 text-xs font-semibold text-slate-700">
                                    <tr>
                                        {['STT', 'Tên thuốc', 'Hoạt chất', 'ĐVT', 'Đường dùng', 'Liều mỗi lần', 'Lần/ngày', 'Số ngày', 'SL', 'Cách dùng', 'Ghi chú'].map((title) => (
                                            <th key={title} scope="col" className="border border-slate-200 px-2 py-2 text-center">
                                                {title}
                                                {REQUIRED_COLUMNS.includes(title) && <span className="ml-0.5 text-rose-500">*</span>}
                                            </th>
                                        ))}
                                        <th scope="col" className="border border-slate-200 px-2 py-2"><span className="sr-only">Thao tác</span></th>
                                    </tr>
                                </thead>
                                {form.lines.map((line, index) => (
                                    <MedicineLine
                                        key={line.medicineId}
                                        line={line}
                                        index={index}
                                        errors={errors}
                                        disabled={locked}
                                        longTermAllowed={longTermAllowed}
                                        onChange={setLine(index)}
                                        onRemove={() => change({ ...form, lines: form.lines.filter((_, i) => i !== index) })}
                                    />
                                ))}
                            </table>
                        </div>
                        </div>
                    )}
                <FieldError>{errors.lines}</FieldError>

                <div className="grid gap-3 lg:grid-cols-2">
                    <NoteField label="Lưu ý" value={form.notes} onChange={(value) => change({ ...form, notes: value })} error={errors.notes} disabled={locked} />
                    <NoteField label="Lời dặn" value={form.advice} onChange={(value) => change({ ...form, advice: value })} error={errors.advice} disabled={locked} />
                </div>
            </section>
        </form>
        {sending && data && (
            <PrescriptionSubmitDialog
                prescription={data}
                api={api}
                onClose={closeSending}
                onFinished={finishSending}
            />
        )}
        </>
    );
}

export default PrescriptionPanel;
