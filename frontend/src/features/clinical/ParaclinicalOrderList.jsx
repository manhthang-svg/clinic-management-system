import { Fragment, useEffect, useId, useState } from 'react';
import { ChevronDown, ClipboardList, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import visitApi from '../visits/visitApi';
import { ORDERED_SERVICE_STATUS_LABELS as SERVICE_STATUS_LABELS } from '../visits/visitData';
import { resultApi as defaultResultApi } from '../technician/paraclinicalResultApi';
import { ResultPrintView } from '../technician/ResultPrintView';
import { formForSave, resultToForm } from '../technician/useResultForm';
import { cancelErrorMessage, cancelledMessage, isPrintable } from './clinicalData';
import { PrintOrderButton } from './ParaclinicalOrderSlip';

// UC-54, UC-55: Thông báo khi tải danh sách chỉ định hoặc phiếu kết quả thất bại.
const LOAD_FAILED = 'Đã xảy ra lỗi. Vui lòng thử lại hoặc liên hệ quản trị viên.';
const RESULT_LOAD_FAILED = LOAD_FAILED;
// UC-54 EF-01: không phải bác sĩ của lượt khám thì backend trả 403 (MSG13).
const FORBIDDEN = 'Bạn không có quyền thực hiện thao tác này.';
const REASON_LENGTH = 'Lý do hủy từ 5 đến 500 ký tự.';

const thClass = 'whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500';
const tdClass = 'px-3 py-2.5 align-middle';

// BR-25: Dịch vụ đang chờ nhập kết quả vẫn hiện là “Đang thực hiện” trên màn bác sĩ.
function statusLabel(detail) {
    if (detail.status === 'PENDING_RESULT') return SERVICE_STATUS_LABELS.IN_PROGRESS;
    return SERVICE_STATUS_LABELS[detail.status] ?? '—';
}

// UC-54: Hiển thị thời điểm chỉ định theo giờ phòng khám, định dạng ngày/tháng/năm giờ:phút.
function formatDateTime(value) {
    if (!value) return '—';
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(value));
    const part = (type) => parts.find((item) => item.type === type)?.value;
    return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

// BR-25, BR-41: Khi bệnh nhân từ chối dịch vụ, hộp thoại yêu cầu bác sĩ nhập lý do hủy.
function CancelServiceDialog({ detail, api, onClose, onCancelled, onRefused }) {
    const reasonId = useId();
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const trimmed = reason.trim();

    // Kiểm tra lý do rồi gọi API hủy theo ID của dòng dịch vụ đang chọn.
    const handleSubmit = async (event) => {
        event.preventDefault();
        if (trimmed.length < 5) { // BR-97
            setError(REASON_LENGTH);
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            onCancelled(await api.cancelParaclinicalService(detail.id, trimmed));
        } catch (err) {
            // UC-51: Nếu backend báo dịch vụ không còn được hủy, đóng hộp thoại và tải lại danh sách.
            if (err?.errorResponse?.code === 'PARACLINICAL_SERVICE_NOT_CANCELLABLE') {
                onRefused(cancelErrorMessage(err));
                return;
            }
            setError(cancelErrorMessage(err));
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <form
                role="dialog"
                aria-modal="true"
                aria-label={`Hủy dịch vụ ${detail.tenchidinh}`}
                noValidate
                onSubmit={handleSubmit}
                className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
            >
                <h3 className="text-base font-bold">Hủy dịch vụ {detail.tenchidinh}</h3>
                <p className="text-xs text-slate-600">Chỉ hủy khi bệnh nhân từ chối thực hiện. Khoản thu sẽ được tính lại.</p>
                <label htmlFor={reasonId} className="block text-xs font-semibold text-slate-700">
                    Lý do hủy *
                    <textarea
                        id={reasonId}
                        rows={3}
                        maxLength={500}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal"
                    />
                </label>
                {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
                    >
                        Đóng
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || trimmed.length === 0}
                        className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                        {submitting ? 'Đang hủy…' : 'Xác nhận hủy'}
                    </button>
                </div>
            </form>
        </div>
    );
}

/**
 * Lưu yêu cầu tải và kết quả theo ID chi tiết chỉ định. Tải trước và mở phiếu dùng chung yêu cầu.
 * Nếu tải thất bại, xóa mục đó để lần mở sau có thể gọi lại API.
 */
function createResultCache(resultApi) {
    const entries = new Map();
    return {
        // Trả phiếu đã tải xong để component xem kết quả hiển thị ngay.
        ready: (detailId) => entries.get(detailId)?.order ?? null,
        // Dùng lại Promise nếu dịch vụ này đã có yêu cầu tải trong bộ nhớ.
        load(detailId) {
            if (!entries.has(detailId)) {
                const entry = {};
                entry.promise = resultApi.viewForDoctor(detailId).then(
                    (order) => { entry.order = order; return order; },
                    (error) => { entries.delete(detailId); throw error; },
                );
                entries.set(detailId, entry);
            }
            return entries.get(detailId).promise;
        },
    };
}

// UC-68: Xem nội dung kết quả của một dịch vụ bằng mẫu in dùng ở màn kỹ thuật viên.
function ResultPreview({ detailId, results }) {
    // Nếu kết quả đã được tải trước hoặc từng mở, lấy ngay từ bộ nhớ để hiển thị.
    const [state, setState] = useState(() => {
        const ready = results.ready(detailId);
        return ready ? { loading: false, order: ready, error: '' } : { loading: true, order: null, error: '' };
    });

    // Nếu cần chờ kết quả, cập nhật màn xem khi yêu cầu tải trả về.
    useEffect(() => {
        if (!state.loading) return undefined;
        let active = true;
        results.load(detailId)
            .then((order) => active && setState({ loading: false, order, error: '' }))
            .catch(() => active && setState({ loading: false, order: null, error: RESULT_LOAD_FAILED }));
        return () => { active = false; };
    }, [detailId, results, state.loading]);

    if (state.loading) {
        return (
            <p role="status" className="flex items-center gap-2 text-xs text-slate-600">
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />Đang tải phiếu kết quả…
            </p>
        );
    }
    if (state.error) return <p role="alert" className="text-xs text-rose-700">{state.error}</p>;
    return (
        <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4">
            <div className="mx-auto w-fit shadow-md">
                <ResultPrintView order={state.order} form={formForSave(state.order, resultToForm(state.order))} />
            </div>
        </div>
    );
}

// Hiển thị một phiếu chỉ định và từng dòng dịch vụ, kèm thao tác in, xem kết quả hoặc hủy khi được phép.
function OrderCard({ order, api, results, onCancel }) {
    // openId là ID của dòng đang mở phiếu kết quả bên dưới.
    const [openId, setOpenId] = useState(null);
    // Bấm lại dòng đang mở thì thu gọn. Bấm dòng khác thì chuyển sang kết quả của dòng đó.
    const toggle = (detail) => setOpenId((current) => (current === detail.id ? null : detail.id));

    return (
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <header className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-sm font-bold">Phiếu chỉ định {order.sophieu}</h3>
                    <p className="mt-1 text-xs text-slate-600">Chẩn đoán sơ bộ: <strong>{order.chandoansobo || '—'}</strong></p>
                </div>
                <div className="flex flex-col items-end gap-2">
                    <p className="text-xs text-slate-500">Chỉ định lúc {formatDateTime(order.createdAt)}</p>
                    {/* UC-50: Chỉ hiện nút in khi phiếu đủ điều kiện theo isPrintable(). */}
                    {isPrintable(order) && <PrintOrderButton orderId={order.id} api={api} className="text-right" />}
                </div>
            </header>

            <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                            <th scope="col" className={thClass}>Mã chỉ định</th>
                            <th scope="col" className={thClass}>Tên dịch vụ</th>
                            <th scope="col" className={thClass}>Phòng thực hiện</th>
                            <th scope="col" className={thClass}>Trạng thái</th>
                            <th scope="col" className={thClass}><span className="sr-only">Thao tác</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {order.details.map((detail) => {
                            // Chỉ dòng COMPLETED cho phép mở phiếu kết quả ngay dưới dòng đó.
                            const hasResult = detail.status === 'COMPLETED';
                            const open = openId === detail.id;
                            return (
                            <Fragment key={detail.id}>
                            <tr
                                className={`border-b border-slate-100 ${hasResult ? 'cursor-pointer hover:bg-teal-50/60' : ''} ${open ? 'bg-teal-50/60' : ''}`}
                                onClick={hasResult ? () => toggle(detail) : undefined}
                                onKeyDown={hasResult ? (event) => { if (event.key === 'Enter') toggle(detail); } : undefined}
                                tabIndex={hasResult ? 0 : undefined}
                                aria-expanded={hasResult ? open : undefined}
                                aria-label={hasResult ? `Xem kết quả ${detail.tenchidinh}` : undefined}
                            >
                                <td className={tdClass}>{detail.machidinh}</td>
                                <td className={tdClass}>{detail.tenchidinh}</td>
                                <td className={tdClass}>
                                    {detail.roomName ?? (detail.status === 'PENDING_PAYMENT' ? 'Phân phòng sau khi thanh toán' : 'Chưa xếp phòng')}
                                    {detail.roomLocation && (
                                        <span className="block text-[11px] text-slate-500">{detail.roomLocation}</span>
                                    )}
                                </td>
                                <td className={tdClass}>
                                    {statusLabel(detail)}
                                    {detail.cancelReason && (
                                        <span className="block text-[11px] text-slate-500">Lý do: {detail.cancelReason}</span>
                                    )}
                                </td>
                                <td className={`${tdClass} text-right`}>
                                    {detail.cancellable && (
                                        <button
                                            type="button"
                                            onClick={() => onCancel(detail)}
                                            aria-label={`Hủy ${detail.tenchidinh}`}
                                            className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                                        >
                                            Hủy
                                        </button>
                                    )}
                                    {hasResult && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                                            {open ? 'Ẩn kết quả' : 'Xem kết quả'}
                                            <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
                                        </span>
                                    )}
                                </td>
                            </tr>
                            {open && (
                                <tr className="border-b border-slate-100 print:hidden">
                                    <td colSpan={5} className="bg-slate-50 p-3">
                                        <ResultPreview detailId={detail.id} results={results} />
                                    </td>
                                </tr>
                            )}
                            </Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

        </article>
    );
}

/**
 * Nội dung tab Danh sách đã chỉ định của bác sĩ. Lấy các phiếu CLS theo visitId của lượt khám.
 * Bác sĩ theo dõi trạng thái từng dịch vụ, xem kết quả đã gửi, in phiếu hoặc hủy dịch vụ đủ điều kiện.
 */
export function ParaclinicalOrderList({ visitId, api = visitApi, resultApi = defaultResultApi, onCancelled }) {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [cancelling, setCancelling] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    // Tạo bộ nhớ kết quả dùng chung cho các phiếu hiển thị trong danh sách này.
    const [results] = useState(() => createResultCache(resultApi));

    // Tải danh sách khi mở tab, đổi lượt khám hoặc cần làm mới sau thao tác hủy.
    useEffect(() => {
        const controller = new AbortController();
        api.getParaclinicalOrders(visitId, controller.signal)
            .then((response) => {
                // UC-54: Sắp các phiếu mới tạo lên đầu danh sách.
                setOrders([...(response ?? [])].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))));
                // Tải trước kết quả của các dịch vụ COMPLETED để bác sĩ mở xem nhanh hơn.
                (response ?? []).forEach((item) => item.details
                    ?.filter((detail) => detail.status === 'COMPLETED')
                    .forEach((detail) => results.load(detail.id).catch(() => {})));
            })
            .catch((err) => {
                if (err?.name === 'AbortError') return;
                setError(err?.status === 403 ? FORBIDDEN : LOAD_FAILED);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [api, visitId, reloadKey, results]);

    // Hủy thành công thì đóng hộp thoại, tải lại danh sách và báo kết quả cho trang cha.
    const handleCancelled = (result) => {
        setCancelling(null);
        toast.success(cancelledMessage(result)); // MSG70, shown for a few seconds like the other screens
        setReloadKey((key) => key + 1);
        onCancelled?.(result);
    };

    // Khi backend từ chối vì dịch vụ hết điều kiện hủy, báo lỗi và tải lại trạng thái mới.
    const handleRefused = (message) => {
        setCancelling(null);
        toast.error(message); // MSG30
        setReloadKey((key) => key + 1);
    };

    if (loading) {
        return (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />Đang tải chỉ định cận lâm sàng…
            </p>
        );
    }

    if (error) {
        return <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>;
    }

    return (
        <section aria-labelledby="cls-orders-title" className="space-y-3">
            <h2 id="cls-orders-title" className="flex items-center gap-2 text-sm font-bold">
                <ClipboardList aria-hidden="true" className="h-4 w-4 text-teal-600" />Chỉ định cận lâm sàng đã chỉ định
            </h2>
            {orders.length === 0
                // UC-54 AF-01: MSG92.
                ? <p className="text-sm text-slate-500">Chưa có dữ liệu để hiển thị.</p>
                : orders.map((order) => <OrderCard key={order.id} order={order} api={api} results={results} onCancel={setCancelling} />)}
            {cancelling && (
                <CancelServiceDialog
                    detail={cancelling}
                    api={api}
                    onClose={() => setCancelling(null)}
                    onCancelled={handleCancelled}
                    onRefused={handleRefused}
                />
            )}
        </section>
    );
}

export default ParaclinicalOrderList;
