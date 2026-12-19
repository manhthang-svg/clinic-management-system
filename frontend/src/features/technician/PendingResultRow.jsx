// nút nhập kết quả
import { Plus } from 'lucide-react';

export function PendingResultRow({ baseCode, handleOpenResultForm, hasMultiple, isOverdue, order, queueNumStr }) {
  return (
    <tr
      key={order.id}
      className="hover:bg-slate-50/70 transition-colors group"
    >
      {/* Cột 1 – STT / Mã phiếu */}
      <td className="py-2.5 px-3.5 text-left whitespace-nowrap">
        <div className="font-mono font-bold text-slate-800 text-xs">
          #{queueNumStr}
        </div>
        <div className="text-[10.5px] text-slate-400 font-mono mt-0.5">
          {baseCode}
        </div>
      </td>

      {/* Cột 2 – Mức độ ưu tiên */}
      <td className="py-2.5 px-1.5 whitespace-nowrap text-center">
        <div className="flex items-center justify-center">
          {order.priority === 'PRIORITY' ? (
            <span className="w-[74px] h-6 px-1.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 inline-flex items-center justify-start gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 animate-ping" />
              <span>Ưu tiên</span>
            </span>
          ) : (
            <span className="w-[74px] h-6 px-1.5 rounded-full text-[10.5px] font-semibold bg-teal-50 text-teal-700 border border-teal-200/80 inline-flex items-center justify-start gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
              <span>Thường</span>
            </span>
          )}
        </div>
      </td>

      {/* Cột 3 – Bệnh nhân */}
      <td className="py-2.5 px-2 text-left whitespace-nowrap">
        <div className="font-bold text-slate-900 text-xs group-hover:text-teal-700 transition-colors">
          {order.patientName}
        </div>
        <div className="text-[10.5px] text-slate-500 font-medium mt-0.5">
          {order.birthYear ? `${order.birthYear} • ` : ''}{order.age ? `${order.age}t` : ''} • {order.gender}
        </div>
      </td>

      {/* Cột 4 – Mã BN */}
      <td className="py-2.5 px-1.5 whitespace-nowrap text-center">
        <span className="font-mono font-bold text-slate-700 text-xs">
          {order.patientId}
        </span>
      </td>

      {/* Cột 5 – Đối tượng */}
      <td className="py-2.5 px-1.5 whitespace-nowrap text-center">
        <div className="flex items-center justify-center">
          {order.insuranceType === 'BHYT' ? (
            <span className="w-[54px] h-5.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 inline-flex items-center justify-center">
              BHYT
            </span>
          ) : (
            <span className="w-[54px] h-5.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80 inline-flex items-center justify-center">
              Viện phí
            </span>
          )}
        </div>
      </td>

      {/* Cột 6 – Dịch vụ đã làm */}
      <td className="py-2.5 px-2 text-left min-w-[160px] max-w-[240px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-900 line-clamp-1" title={order.services?.[0]?.serviceName || order.serviceName}>
            {order.services?.[0]?.serviceName || order.serviceName}
          </span>
          {hasMultiple && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-50 text-teal-700 border border-teal-200/90 whitespace-nowrap shadow-2xs cursor-help"
              title={order.services.slice(1).map((s) => s.serviceName).join(', ')}
            >
              +{order.services.length - 1} dịch vụ khác
            </span>
          )}
        </div>
        <div className="text-[10.5px] text-slate-500 italic mt-0.5 truncate" title={order.clinicalDiagnosis}>
          {order.clinicalDiagnosis || 'Không có ghi chú lâm sàng'}
        </div>
      </td>

      {/* Cột 7 – Thời gian thực hiện */}
      <td className="py-2.5 px-1.5 whitespace-nowrap text-center">
        <span
          className={`font-mono font-bold text-xs ${
            isOverdue ? 'text-rose-600 font-extrabold' : 'text-slate-800'
          }`}
        >
          {order.completedAtTime}
        </span>
      </td>

      {/* Cột 8 – Trạng thái */}
      <td className="py-2.5 px-1.5 whitespace-nowrap text-center">
        <div className="flex items-center justify-center">
          {order.isAllDraft ? (
            <span className="w-[122px] h-6.5 px-2 rounded-full text-[10.5px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/80 inline-flex items-center justify-start gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              <span>Đang lưu nháp</span>
            </span>
          ) : order.hasDraft ? (
            <span
              className="w-[122px] h-6.5 px-2 rounded-full text-[10.5px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/80 inline-flex items-center justify-start gap-1.5"
              title={`${order.draftCount}/${order.totalCount} dịch vụ đã lưu nháp`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              <span>Lưu nháp ({order.draftCount}/{order.totalCount})</span>
            </span>
          ) : (
            <span className="w-[122px] h-6.5 px-2 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 inline-flex items-center justify-start gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
              <span>Chờ nhập kết quả</span>
            </span>
          )}
        </div>
      </td>

      {/* Cột 9 – Thao tác */}
      <td className="py-2.5 px-2 whitespace-nowrap text-center">
        <div className="flex items-center justify-center gap-1.5">
          {!order.services.some((service) => service.isPerformer) ? (
            <span className="w-[110px] text-[10.5px] text-slate-500">Chỉ xem danh sách</span>
          ) : order.services.some((service) => service.isPerformer && service.status === 'DRAFT') ? (
            <button
              type="button"
              onClick={() => handleOpenResultForm(order)}
              className="w-[110px] h-7 px-2 rounded-xl font-bold text-[10.5px] bg-[#f1e6d8] hover:bg-[#e6d8c7] text-[#714b28] border border-[#e2d2be] active:scale-[0.98] inline-flex items-center justify-start gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs shrink-0"
              title="Tiếp tục nhập kết quả cho bệnh nhân này"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Nhập tiếp</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenResultForm(order)}
              className="w-[110px] h-7 px-2 rounded-xl font-bold text-[10.5px] bg-[#dbe8fd] hover:bg-[#c9ddfc] text-[#2558c4] border border-[#b8d2fa] active:scale-[0.98] inline-flex items-center justify-start gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs shrink-0"
              title="Nhập kết quả cho bệnh nhân này"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Nhập kết quả</span>
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
