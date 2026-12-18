import { CalendarDays, ShieldCheck, Eye, ChevronLeft, RotateCcw, ChevronRight, Copy, Clock } from 'lucide-react';

export function ScheduleHeader({ copying, copyDisabledReason, handleCurrentWeek, handleNextWeek, handlePrevWeek, handleRequestCopy, isAdmin, setShiftConfigModalOpen, shiftConfig }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-2xl bg-teal-50 text-teal-600 border border-teal-100 shadow-2xs shrink-0">
          <CalendarDays className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
              Lịch trực nhân viên
            </h1>
            {isAdmin ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                Quản trị viên (Toàn quyền thay đổi)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                <Eye className="w-3.5 h-3.5" />
                Chế độ xem
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? `Quản lý, phân công và thiết lập lịch làm việc theo tuần (Ca Sáng: ${shiftConfig.morningStartTime} - ${shiftConfig.morningEndTime} & Ca Chiều: ${shiftConfig.afternoonStartTime} - ${shiftConfig.afternoonEndTime})`
              : 'Xem lịch phân công làm việc theo tuần của các khoa phòng (Ca Sáng & Ca Chiều)'}
          </p>
        </div>
      </div>

      {/* Nút điều hướng tuần & Nút sao chép tuần trước & Nút chỉnh sửa ca trực (Góc trên bên phải) */}
      <div className="flex items-center gap-2.5 self-start lg:self-center shrink-0 flex-wrap">
        <div className="flex items-center bg-white rounded-full p-1 border border-slate-200/90 shadow-2xs">
          <button
            type="button"
            disabled={copying}
            onClick={handlePrevWeek}
            className="p-1.5 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all cursor-pointer"
            title="Tuần trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={copying}
            onClick={handleCurrentWeek}
            className="px-3 py-1 rounded-full text-xs font-semibold text-slate-700 hover:text-teal-700 hover:bg-teal-50 transition-all flex items-center gap-1 cursor-pointer"
            title="Về tuần hiện tại"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Tuần này</span>
          </button>
          <button
            type="button"
            disabled={copying}
            onClick={handleNextWeek}
            className="p-1.5 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-all cursor-pointer"
            title="Tuần sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleRequestCopy}
            disabled={copying || Boolean(copyDisabledReason)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-teal-300 bg-white hover:bg-teal-50 text-teal-700 text-xs font-semibold transition-all shadow-2xs hover:shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title={copyDisabledReason || "Tạo lịch từ tuần liền trước"}
          >
            <Copy className="w-3.5 h-3.5 text-teal-600" />
            <span>{copying ? 'Đang sao chép...' : 'Sao chép tuần trước'}</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShiftConfigModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-teal-300 bg-white hover:bg-teal-50 text-teal-700 text-xs font-semibold transition-all shadow-2xs hover:shadow-xs cursor-pointer"
            title="Chỉnh sửa khung giờ ca trực (Ca Sáng & Ca Chiều) cho tuần này"
          >
            <Clock className="w-3.5 h-3.5 text-teal-600" />
            <span>Chỉnh sửa ca trực</span>
          </button>
        )}
      </div>
    </div>
  );
}
