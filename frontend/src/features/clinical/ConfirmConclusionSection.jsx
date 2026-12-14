import { useId, useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import defaultVisitApi from '../visits/visitApi';
import { ConfirmModal } from '../../components/ConfirmModal';
import { CLOSE_MSG, RETENTION_CATEGORIES, closeError, closureProblems } from './useConclusionForm';

/**
 * UC-58: Kiểm tra điều kiện đóng hồ sơ, mở hộp thoại chọn loại lưu trữ rồi gửi yêu cầu xác nhận.
 * Backend khóa bệnh án và hoàn tất lượt khám khi yêu cầu xác nhận thành công.
 */
export function ConfirmConclusionSection({ visitId, saved, dirty, api = defaultVisitApi, onClosed, onOpenPrescription }) {
    const categoryId = useId();
    const [checking, setChecking] = useState(false);
    const [problems, setProblems] = useState([]);
    const [check, setCheck] = useState(null);
    const [category, setCategory] = useState('STANDARD');
    const [dialogError, setDialogError] = useState('');

    // Khi bác sĩ bấm Xác nhận kết luận trên trang, gọi GET để kiểm tra điều kiện đóng hồ sơ.
    const start = async () => {
        setProblems([]);
        setChecking(true);
        try {
            const result = await api.getConclusionClosure(visitId);
            // Kiểm tra đã lưu kết luận, còn dịch vụ CLS dang dở hay không và đơn thuốc đã được chấp nhận nếu có.
            const found = closureProblems(result);
            if (found.length) {
                setProblems(found);
            } else {
                setCategory('STANDARD');
                setDialogError('');
                // Có dữ liệu check thì ConfirmModal mới mở. Giữ version kết luận để gửi ở bước sau.
                setCheck(result);
            }
        } catch (error) {
            setProblems([closeError(error)]);
        } finally {
            setChecking(false);
        }
    };

    // Khi bác sĩ bấm Xác nhận trong hộp thoại, gửi POST kèm version kết luận và loại lưu trữ.
    const confirm = async () => {
        setDialogError('');
        try {
            const result = await api.confirmConclusion(visitId, {
                conclusionVersion: check?.conclusionVersion ?? null,
                retentionCategory: category,
            });
            // Backend đã đóng hồ sơ. Đóng hộp thoại và trả kết quả cho trang cha để hiển thị phần in.
            setCheck(null);
            toast.success(CLOSE_MSG.closed(result?.visitCode ?? '')); // MSG130
            onClosed?.(result);
        } catch (error) {
            const problem = closeError(error);
            // Lỗi loại lưu trữ hiện trong hộp thoại để bác sĩ chọn lại. Các lỗi khác hiện trên trang.
            if (problem.key === 'category') {
                setDialogError(problem.message);
            } else {
                setCheck(null);
                setProblems([problem]);
            }
        }
    };

    // Chỉ cho kiểm tra khi kết luận đã lưu, form không có thay đổi chưa lưu và không có lần kiểm tra nào đang chạy.
    const disabled = !saved || dirty || checking;
    return (
        <section aria-label="Xác nhận kết luận" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-sm font-bold">Xác nhận kết luận và đóng hồ sơ</h2>
                    <p className="mt-1 text-xs text-slate-500">
                        {dirty ? CLOSE_MSG.SAVE_FIRST : !saved ? CLOSE_MSG.CONCLUSION_REQUIRED
                            : 'Sau khi xác nhận, hồ sơ bệnh án được khóa và lưu trữ; khi đó mới in được kết luận, đơn thuốc và giấy hẹn.'}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => { void start(); }}
                    disabled={disabled}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-700 bg-white px-6 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {checking ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="h-4 w-4" />}
                    {checking ? 'Đang kiểm tra…' : 'Xác nhận kết luận'}
                </button>
            </div>

            {problems.length > 0 && (
                <div role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                    {problems.map((problem) => (
                        <p key={problem.key}>
                            {problem.message}
                            {problem.key === 'prescription' && onOpenPrescription && (
                                <> <button type="button" onClick={onOpenPrescription} className="font-semibold underline">Mở tab Kê đơn</button></>
                            )}
                        </p>
                    ))}
                </div>
            )}

            <ConfirmModal
                isOpen={Boolean(check)}
                title="Xác nhận kết luận"
                description={CLOSE_MSG.CONFIRM}
                confirmText="Xác nhận"
                cancelText="Hủy"
                onConfirm={confirm}
                onClose={() => setCheck(null)}
            >
                <label htmlFor={categoryId} className="block text-xs font-semibold text-slate-700">Loại hồ sơ lưu trữ</label>
                <select
                    id={categoryId}
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                    {RETENTION_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {dialogError && <p role="alert" className="mt-2 text-xs text-rose-700">{dialogError}</p>}
            </ConfirmModal>
        </section>
    );
}

export default ConfirmConclusionSection;
