import { ShieldCheck, Clock, RotateCcw, Eye, UserCheck, Play, SkipForward } from 'lucide-react';
import { serviceForAction } from './technicianData';

const MSG48 = 'Bạn không được phân công phòng khám này hoặc đang ngoài ca trực.';

export function QueueRow({ actionLoadingId, activeTab, completableService, detailLoadingId, handleCheckInOrder, handleCompleteOrder, handleOpenDetail, handleOpenReacceptModal, handleOpenReturn, handleSkipOrder, handleStartOrder, handleUnskipOrder, manageableService, openResult, order }) {
  const isPriority = order.priority === 'PRIORITY';
  const isWaiting = order.status === 'WAITING';
  const isSkipped = order.isSkipped || order.status === 'SKIPPED';
  const isInProgress = order.status === 'IN_PROGRESS';
  const orderService = manageableService(order);
  const canManageOrder = Boolean(orderService);
  const canComplete = isInProgress && Boolean(completableService(order));
  const isPendingResult = order.status === 'PENDING_RESULT';
  const isCompleted = order.status === 'COMPLETED';
  const isCancelled = order.status === 'CANCELLED';
  const isRowBusy = actionLoadingId === order.id;

  return (
    <tr
      key={order.id}
      onClick={() => handleOpenDetail(order)}
      aria-busy={detailLoadingId === order.id}
      className={`hover:bg-slate-50/80 transition-colors cursor-pointer group ${
        isSkipped ? 'bg-slate-50/40 text-slate-400' : ''
      } ${isRowBusy ? 'opacity-50 pointer-events-none' : ''}`}
    >
      {/* STT & Mã phiếu */}
      <td className="py-3 px-3.5 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          {activeTab === 'waiting_unconfirmed' ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 select-none">
              Chờ có mặt
            </span>
          ) : activeTab === 'skipped' ? (
            <span className="font-extrabold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 text-xs tracking-tight">
              #{order.queueNumber != null ? (order.queueNumber < 10 ? `0${order.queueNumber}` : order.queueNumber) : '---'}
            </span>
          ) : (
            <span className="font-extrabold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200/80 text-xs tracking-tight">
              #{order.queueNumber < 10 ? `0${order.queueNumber}` : order.queueNumber}
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-400 block font-mono">
          {order.orderCode?.replace(/-\d+$/, '') || order.orderCode}
        </span>
      </td>

      {/* Mức ưu tiên */}
      <td className="py-3 px-2.5 whitespace-nowrap text-center">
        {isPriority ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            Ưu tiên
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 text-slate-600">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
            Thường
          </span>
        )}
      </td>

      {/* Bệnh nhân (Họ tên, tuổi, giới tính) */}
      <td className="py-3 px-3 whitespace-nowrap">
        <div className="font-bold text-slate-900 group-hover:text-[#0d9488] transition-colors">
          {order.patientName}
        </div>
        <div className="text-[11px] text-slate-400">
          {order.age ? `${order.age}t` : ''} • {order.gender || '---'}
        </div>
      </td>

      {/* Mã bệnh nhân (Patient ID) */}
      <td className="py-3 px-2.5 whitespace-nowrap font-mono text-slate-600 font-semibold text-[11px]">
        {order.patientId}
      </td>

      {/* Đối tượng BHYT / Viện phí */}
      <td className="py-3 px-2.5 whitespace-nowrap text-center">
        {order.insuranceType === 'BHYT' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
            BHYT
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/70">
            Dịch vụ
          </span>
        )}
      </td>

      {/* Dịch vụ thực hiện */}
      <td className="py-3 px-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-900 line-clamp-1">
            {order.roomServices?.[0]?.serviceName || order.serviceName}
          </span>
          {order.roomServices && order.roomServices.length > 1 && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-50 text-teal-700 border border-teal-200/90 whitespace-nowrap shadow-2xs"
              title={order.roomServices.slice(1).map((s) => s.serviceName).join(', ')}
            >
              +{order.roomServices.length - 1} dịch vụ khác
            </span>
          )}
        </div>
        <div className="text-[11px] text-slate-400 line-clamp-1 italic mt-0.5">
          {order.clinicalDiagnosis || order.chiefComplaint || 'Không có ghi chú lâm sàng'}
        </div>
      </td>

      {/* Bác sĩ & Phòng chỉ định */}
      <td className="py-3 px-3 whitespace-nowrap">
        <div className="font-semibold text-slate-800">
          {order.doctorName || 'Chưa ghi nhận'}
        </div>
        <div className="text-[11px] text-slate-400">
          {order.doctorRoom || 'Phòng khám'}
        </div>
      </td>

      {/* Thời gian */}
      <td className="py-3 px-2.5 whitespace-nowrap text-center text-slate-600 font-medium">
        {activeTab === 'skipped' ? (
          <div className="flex flex-col items-center justify-center gap-0.5 text-[11px]">
            <div className="flex items-center gap-1 text-slate-500 font-medium" title="Thời gian đăng ký / gọi">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{order.orderTime || order.checkedInAtTime || '--:--'}</span>
            </div>
            <div className="flex items-center gap-1 text-rose-600 font-bold" title="Thời điểm hệ thống ghi nhận bỏ qua">
              <span>Bỏ qua: {order.skippedAtTime || '--:--'}</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1 text-[11px]">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>{order.orderTime || '--:--'}</span>
          </div>
        )}
      </td>

      {/* Trạng thái tiếp nhận */}
      <td className="py-3 px-2.5 whitespace-nowrap text-center">
        {activeTab === 'waiting_unconfirmed' ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Chưa đến
          </span>
        ) : activeTab === 'skipped' ? (
          <div className="inline-flex flex-col items-center">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Đã bỏ qua
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5 font-medium">Chờ thực hiện CLS</span>
          </div>
        ) : (
          <>
            {isSkipped && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Đã bỏ qua
              </span>
            )}
            {isWaiting && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                Đang chờ gọi
              </span>
            )}
            {isInProgress && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                Đang thực hiện
              </span>
            )}
            {isPendingResult && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                Chờ nhập kết quả
              </span>
            )}
            {isCompleted && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Đã hoàn thành
              </span>
            )}
            {isCancelled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                Đã từ chối
              </span>
            )}
          </>
        )}
      </td>

      {/* Thao tác */}
      <td className="py-3 px-3.5 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
        {activeTab === 'skipped' ? (
          /* Thao tác Tab 3: Tiếp nhận lại (Re-accept UC-46) */
          <div className="flex items-center justify-center">
            <button
              type="button"
              disabled={!canManageOrder || isRowBusy}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenReacceptModal(order);
              }}
              className={`h-7 inline-flex items-center gap-1 px-2.5 text-[10.5px] font-bold rounded-lg shadow-2xs transition-all shrink-0 ${
                !canManageOrder
                  ? 'opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 border border-slate-200'
                  : 'text-white bg-[#0d9488] hover:bg-[#0f766e] cursor-pointer active:scale-95'
              }`}
              title={!canManageOrder ? MSG48 : 'Tiếp nhận lại bệnh nhân quay lại hàng đợi phục vụ'}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Tiếp nhận lại</span>
            </button>
          </div>
        ) : !canManageOrder && !canComplete ? (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void handleOpenDetail(order);
              }}
              disabled={detailLoadingId === order.id}
              aria-busy={detailLoadingId === order.id}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 text-[10.5px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg shadow-2xs transition-all cursor-pointer shrink-0"
              title="Xem chi tiết lâm sàng & y lệnh"
            >
              <Eye className="w-3 h-3 text-slate-500 shrink-0" />
              <span>{detailLoadingId === order.id ? 'Đang tải…' : 'Chi tiết'}</span>
            </button>
          </div>
        ) : activeTab === 'waiting_unconfirmed' ? (
          /* Thao tác Tab 1: Xác nhận có mặt */
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => handleCheckInOrder(order, e)}
              className="h-7 inline-flex items-center gap-1 px-2.5 text-[10.5px] font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
              title="Bệnh nhân đã đến cửa phòng: Bấm xác nhận có mặt để cấp số thứ tự và chuyển sang hàng đợi"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Xác nhận có mặt</span>
            </button>
          </div>
        ) : (
          /* Thao tác Tab 2: Tiếp nhận, Bỏ qua / Nhận lại / Đã thực hiện */
          <div className="flex items-center justify-center gap-1.5">
            {/* Nút Tiếp nhận (khi WAITING) */}
            {isWaiting && (
              <button
                type="button"
                onClick={(e) => handleStartOrder(order, e)}
                className="h-7 inline-flex items-center gap-1 px-2 text-[10.5px] font-bold text-white bg-[#0d9488] hover:bg-[#0f766e] rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Tiếp nhận bệnh nhân vào phòng máy"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>Tiếp nhận</span>
              </button>
            )}

            {/* Nút Bỏ qua (khi WAITING) */}
            {isWaiting && (
              <button
                type="button"
                onClick={(e) => handleSkipOrder(order, e)}
                className="h-7 inline-flex items-center gap-1 px-1.5 text-[10.5px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200/90 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Bỏ qua lượt bệnh nhân vắng mặt"
              >
                <SkipForward className="w-3 h-3 text-slate-500 shrink-0" />
                <span>Bỏ qua</span>
              </button>
            )}

            {/* Nút Nhận lại (khi SKIPPED) */}
            {isSkipped && (
              <button
                type="button"
                onClick={(e) => handleUnskipOrder(order, e)}
                className="h-7 inline-flex items-center gap-1 px-2 text-[10.5px] font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200/80 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Khôi phục bệnh nhân về hàng đợi"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>Nhận lại</span>
              </button>
            )}

            {/* Đã thực hiện xong: chỉ còn nhập kết quả (UC-67) */}
            {isPendingResult && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); openResult(serviceForAction(order)); }}
                className="h-7 inline-flex items-center gap-1 px-2 text-[10.5px] font-bold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0"
                title="Mở phiếu nhập kết quả"
              >
                <span>Nhập KQ</span>
              </button>
            )}

            {canComplete && (
              <button type="button" disabled={isRowBusy} onClick={(e) => { e.stopPropagation(); handleOpenReturn(order); }} className="px-2 py-1 text-xs font-semibold text-amber-800 border border-amber-300 rounded-lg disabled:opacity-50">
                Trả về
              </button>
            )}
            {canComplete && (
              <button
                type="button"
                disabled={isRowBusy}
                onClick={(e) => { e.stopPropagation(); handleCompleteOrder(order); }}
                className="h-7 inline-flex items-center gap-1 px-2.5 text-[10.5px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0 disabled:opacity-50"
                title="Xác nhận đã thực hiện xong dịch vụ"
              >
                <span>Đã thực hiện</span>
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
