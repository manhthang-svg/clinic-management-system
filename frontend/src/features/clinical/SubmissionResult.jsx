import { Pencil, RotateCcw } from 'lucide-react';
import { BUTTON, formatDateTime } from './clinicalData';
import { SUBMIT_MSG } from './usePrescriptionForm';

/** UC-91 step 3: the latest send and its answer. */
export function SubmissionResult({ data, onResend, onEdit, canResend, dirty }) {
    const submission = data?.lastSubmission;
    if (!submission) return null;
    // Gui thanh cong chi bao bang toast luc gui, khong hien khung thong bao
    if (submission.result === 'ACCEPTED') return null;
    if (submission.result === 'REJECTED') {
        return (
            <section role="alert" aria-label="Kết quả gửi đơn thuốc" className="space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <p className="font-semibold">{SUBMIT_MSG.REJECTED}</p>
                <p className="text-xs">{SUBMIT_MSG.REJECTED_ATTEMPT(submission.attemptNo, formatDateTime(submission.respondedAt ?? submission.submittedAt))}</p>
                {/* UC-92 step 1: the errors of the last rejection stay visible while the Doctor corrects the prescription. */}
                <ul className="list-inside list-disc text-xs">
                    {submission.errors.map((error) => <li key={error}>{error}</li>)}
                </ul>
                <p className="text-xs text-rose-900">{SUBMIT_MSG.CORRECT_ELSEWHERE}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button type="button" onClick={onEdit} className={BUTTON.smallRose}>
                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" />Sửa đơn
                    </button>
                    <button type="button" onClick={onResend} disabled={!canResend} className={BUTTON.smallRose}>
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />Gửi lại
                    </button>
                    {dirty && <span className="text-xs">{SUBMIT_MSG.SAVE_BEFORE_RESEND}</span>}
                </div>
            </section>
        );
    }
    return (
        <section role="alert" aria-label="Kết quả gửi đơn thuốc" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span>{SUBMIT_MSG.NO_ANSWER}</span>
            <button type="button" onClick={onResend} disabled={!canResend} className={BUTTON.smallAmber}>
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />Gửi lại
            </button>
        </section>
    );
}
