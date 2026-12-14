import { useEffect, useId, useMemo, useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import visitApi from '../visits/visitApi';
import { MSG, estimate, filterServices, groupOptions, hasOnDutyRoom, orderErrorMessage, orderItems, screeningErrors, toServiceList } from './clinicalData';
import { PrintOrderButton } from './ParaclinicalOrderSlip';
import { MriScreeningSection } from './MriScreeningSection';
import { SelectedServicesSection } from './SelectedServicesSection';
import { ServiceCatalogSection } from './ServiceCatalogSection';

// Danh mục hiển thị tối đa 10 dịch vụ trên mỗi trang.
const PAGE_SIZE = 10;

// UC-49, UC-50: Khi tạo phiếu thành công, hiển thị số phiếu và cho bác sĩ in hoặc về danh sách chờ.
function OrderCreated({ order, api, onDone }) {
    return (
        <section aria-labelledby="cls-created-title" className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
            <h2 id="cls-created-title" className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />Đã tạo chỉ định cận lâm sàng {order.sophieu}.
            </h2>
            <p className="text-xs text-slate-600">In phiếu chỉ định để bệnh nhân mang đến các phòng cận lâm sàng.</p>
            {/* Truyền ID phiếu vừa tạo để nút in lấy đúng phiếu từ backend. */}
            <PrintOrderButton orderId={order.id} api={api} />
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={onDone}
                    className="min-h-11 rounded-lg bg-teal-700 px-6 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                    Về danh sách chờ
                </button>
            </div>
        </section>
    );
}

/**
 * Nội dung tab Chỉ định cận lâm sàng trong ClinicalExaminationPage.
 * visit và preliminaryDiagnosis lấy từ lượt khám. initialServices là yêu cầu tải danh mục trang cha đã khởi động.
 * blocked báo trang cha đang lưu hồ sơ. onCancel và onCreated để trang cha xử lý khi rời panel.
 * Panel mặc định gọi API qua visitApi.
 */
export function ParaclinicalOrderPanel({
    visit, preliminaryDiagnosis = '', api = visitApi, initialServices = null, blocked = false, onCancel, onCreated,
}) {
    // Tạo ID cho ô tìm kiếm và hai bộ lọc để component con liên kết chúng với nhãn.
    const searchId = useId();
    const typeId = useId();
    const groupId = useId();
    // Danh mục backend trả về và trạng thái đang tải.
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);

    // Từ khóa, loại dịch vụ, nhóm dịch vụ và trang hiện tại của bảng danh mục.
    const [keyword, setKeyword] = useState('');
    const [type, setType] = useState('');
    const [group, setGroup] = useState('');
    const [page, setPage] = useState(1);

    // Lưu ID các dịch vụ đang chọn. created giữ thông tin phiếu backend trả về sau khi tạo.
    const [selectedIds, setSelectedIds] = useState([]);
    const [created, setCreated] = useState(null);

    // Lấy chẩn đoán sơ bộ từ trang khám. Nếu chưa có thì dùng lý do vào viện để gửi kèm phiếu.
    const diagnosis = preliminaryDiagnosis || visit.lydovaovien || '';

    // Theo dõi yêu cầu tạo phiếu, thông báo lỗi và số lần yêu cầu tải lại danh mục.
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    // Lưu riêng câu trả lời sàng lọc của từng dịch vụ MRI theo ID dịch vụ.
    const [screening, setScreening] = useState({});
    // Bật sau lần bấm xác nhận để hiện lỗi cạnh câu hỏi MRI chưa trả lời.
    const [screeningTouched, setScreeningTouched] = useState(false);

    useEffect(() => {
        let active = true;
        // Lần đầu dùng lại Promise từ trang cha nếu có. Khi tải lại, gọi GET /paraclinical-orders/services.
        const request = reloadKey === 0 && initialServices ? initialServices : api.getParaclinicalServices();
        request
            .then((response) => {
                // Chuẩn hóa dữ liệu trả về rồi đưa vào state để bảng danh mục hiển thị.
                if (active) setServices(toServiceList(response));
            })
            .catch(() => {
                if (active) setError(MSG.LOAD_FAILED);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        // Bỏ qua phản hồi cũ nếu effect chạy lại hoặc panel đã rời màn hình.
        return () => {
            active = false;
        };
    }, [api, initialServices, reloadKey]);

    // Tăng reloadKey để useEffect chạy lại và lấy danh mục mới từ backend.
    const reloadServices = () => {
        setLoading(true);
        setReloadKey((key) => key + 1);
    };

    // Tạo lựa chọn nhóm từ danh mục và lọc danh sách theo từ khóa, loại, nhóm ngay trên frontend.
    const groups = useMemo(() => groupOptions(services), [services]);
    const rows = useMemo(
        () => filterServices(services, { keyword, type, groupId: group }),
        [services, keyword, type, group],
    );
    // Tính số trang từ kết quả đã lọc, giới hạn trang hiện tại rồi cắt các dòng của trang đó.
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    // Khi đổi từ khóa hoặc bộ lọc, quay về trang 1 để xem kết quả mới.
    const changeFilter = (setter) => (event) => {
        setter(event.target.value);
        setPage(1);
    };

    // Lấy thông tin BHYT từ lượt khám để ước tính phần quỹ BHYT và bệnh nhân chi trả.
    const insured = visit.doituongbnLoai === 'BHYT';
    const coverage = useMemo(() => (insured && visit.insuranceCoverageRate ? {
        cardRate: visit.insuranceCoverageRate,
        scopeTotal: visit.insuranceScopeTotal ?? 0,
        threshold: visit.coPaymentExemptionThreshold ?? null,
    } : null), [insured, visit.insuranceCoverageRate, visit.insuranceScopeTotal, visit.coPaymentExemptionThreshold]);
    const cost = useMemo(() => estimate(services, selectedIds, coverage), [services, selectedIds, coverage]);

    // Chỉ lấy các dịch vụ đã chọn có yêu cầu sàng lọc MRI.
    const mriSelected = useMemo(
        () => services.filter((service) => service.mriScreening && selectedIds.includes(service.id)),
        [services, selectedIds],
    );
    const shownScreeningErrors = screeningTouched ? screeningErrors(selectedIds, services, screening) : {};
    // Chỉ cập nhật trường vừa nhập của dịch vụ đó, giữ các câu trả lời còn lại.
    const setAnswer = (serviceId, field, value) => setScreening((current) => ({
        ...current, [serviceId]: { ...current[serviceId], [field]: value },
    }));

    // Component con gọi toggle(id) khi bác sĩ chọn hoặc bỏ chọn một dịch vụ.
    const toggle = (id) => {
        const target = services.find((s) => s.id === id);
        // Bỏ qua thao tác nếu dịch vụ hiện thiếu phòng có kỹ thuật viên trực.
        if (target && !hasOnDutyRoom(target)) return;
        setSelectedIds((current) => (
            current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
        ));
    };

    // Chạy khi bác sĩ bấm Xác nhận chỉ định. Kiểm tra dữ liệu rồi mới gửi yêu cầu tạo phiếu.
    const handleSubmit = async (event) => {
        // Giữ trang hiện tại và gửi dữ liệu bằng API.
        event.preventDefault();
        if (selectedIds.length === 0) {
            setError(MSG.NONE_SELECTED);
            return;
        }
        // Mỗi dịch vụ MRI đã chọn phải có câu trả lời Có hoặc Không về dị vật kim loại.
        setScreeningTouched(true);
        if (Object.keys(screeningErrors(selectedIds, services, screening)).length > 0) {
            setError(MSG.METAL_REQUIRED);
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            // visitApi gửi POST /paraclinical-orders với ID lượt khám, chẩn đoán và các dịch vụ đã chọn.
            // orderItems gắn thêm câu trả lời sàng lọc cho những dịch vụ MRI.
            const order = await api.orderParaclinical({
                visitId: visit.id,
                chandoansobo: diagnosis.trim() || undefined,
                items: orderItems(selectedIds, services, screening),
            });
            // Lưu phiếu backend trả về để chuyển sang giao diện tạo phiếu thành công.
            setCreated(order);
        } catch (err) {
            setError(orderErrorMessage(err));
            // I1-D47: Nếu phòng không còn đủ điều kiện, tải lại danh mục để cập nhật thông tin phòng.
            if (err?.errorResponse?.code === 'PARACLINICAL_ROOM_NOT_ELIGIBLE') reloadServices();
            // EF-02: Nếu backend trả ID dịch vụ không còn khả dụng, bỏ chọn dịch vụ đó và tải lại danh mục.
            const inactiveId = err?.errorResponse?.code === 'SERVICE_INACTIVE'
                ? err.errorResponse.details?.serviceId
                : null;
            if (inactiveId) {
                setSelectedIds((current) => current.filter((id) => id !== inactiveId));
                reloadServices();
            }
        } finally {
            setSubmitting(false);
        }
    };

    // Khi có phiếu, hiển thị giao diện in. Nút Về danh sách chờ gọi onCreated của trang cha.
    if (created) {
        return <OrderCreated order={created} api={api} onDone={() => onCreated(created)} />;
    }

    return (
        <form noValidate onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-3">
                {/* Truyền danh mục đã phân trang, giá trị bộ lọc và các hàm xử lý cho bảng chọn dịch vụ. */}
                <ServiceCatalogSection
                  changeFilter={changeFilter}
                  currentPage={currentPage}
                  group={group}
                  groupId={groupId}
                  groups={groups}
                  keyword={keyword}
                  loading={loading}
                  pageCount={pageCount}
                  pageRows={pageRows}
                  rows={rows}
                  searchId={searchId}
                  selectedIds={selectedIds}
                  services={services}
                  setGroup={setGroup}
                  setKeyword={setKeyword}
                  setPage={setPage}
                  setType={setType}
                  toggle={toggle}
                  type={type}
                  typeId={typeId}
                />

                {/* Hiển thị các dịch vụ đã chọn cùng chi phí dự kiến. Nút bỏ chọn dùng chung toggle. */}
                <SelectedServicesSection cost={cost} coverage={coverage} insured={insured} toggle={toggle} />
            </div>

            {/* Chỉ hiện câu hỏi sàng lọc khi có dịch vụ MRI cần sàng lọc trong danh sách đã chọn. */}
            {mriSelected.length > 0 && (
                <MriScreeningSection
                  mriSelected={mriSelected}
                  screening={screening}
                  setAnswer={setAnswer}
                  shownScreeningErrors={shownScreeningErrors}
                />
            )}

            {/* Hiển thị lỗi tải danh mục, lỗi kiểm tra dữ liệu hoặc lỗi backend khi tạo phiếu. */}
            {error && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p>
            )}

            {/* Hủy gọi trang cha. Nút xác nhận bị khóa khi đang tạo phiếu, đang lưu hồ sơ hoặc chưa chọn dịch vụ. */}
            <div className="flex flex-wrap justify-end gap-2">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={submitting}
                    className="min-h-11 rounded-lg border border-slate-300 px-5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                    Hủy
                </button>
                <button
                    type="submit"
                    disabled={submitting || blocked || selectedIds.length === 0}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-6 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {submitting || blocked
                        ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                        : <CheckCircle2 aria-hidden="true" className="h-4 w-4" />}
                    {submitting ? 'Đang tạo chỉ định…' : blocked ? 'Đang lưu hồ sơ khám…' : 'Xác nhận chỉ định'}
                </button>
            </div>
        </form>
    );
}

export default ParaclinicalOrderPanel;
