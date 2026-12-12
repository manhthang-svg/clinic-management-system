import { Eye, UserCheck, Play, SkipForward, Ban, CheckCircle2 } from 'lucide-react';

export function DrawerActions({ canComplete, canManage, currentOrder, isCancelled, isCurrentRoomInProgress, isCurrentRoomSkipped, isCurrentRoomWaiting, onCheckInOrder, onClose, onCompleteOrder, onReturnOrder, onSkipOrder, onStartOrder }) {
  return (
    <div className="p-4 sm:p-5 px-6 border-t border-slate-200 bg-slate-50/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
      {!canManage && !canComplete ? (
        <div className="flex items-center justify-between w-full gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200/90 rounded-xl text-amber-800 text-xs font-semibold">
            <Eye className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Chế độ chỉ xem: Bạn không phụ trách phòng máy này nên không thể thao tác y lệnh.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-2xs shrink-0"
          >
            Đóng
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 ml-auto">
            {isCurrentRoomWaiting && !currentOrder.isCheckedIn && onCheckInOrder && (
              <button
                type="button"
                onClick={() => onCheckInOrder(currentOrder)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-extrabold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-sm hover:shadow transition-all cursor-pointer active:scale-95"
              >
                <UserCheck className="w-4 h-4" />
                <span>Xác nhận có mặt</span>
              </button>
            )}

            {isCurrentRoomWaiting && currentOrder.isCheckedIn && (
              <>
                <button
                  type="button"
                  onClick={() => onStartOrder(currentOrder)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-extrabold text-white bg-[#0d9488] hover:bg-[#0f766e] rounded-xl shadow-sm hover:shadow transition-all cursor-pointer active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Tiếp nhận</span>
                </button>
                {onSkipOrder && (
                  <button
                    type="button"
                    onClick={() => onSkipOrder(currentOrder)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-2xs active:scale-95"
                  >
                    <SkipForward className="w-4 h-4 text-slate-600" />
                    <span>Bỏ qua</span>
                  </button>
                )}
              </>
            )}

            {isCurrentRoomSkipped && (
              <div className="flex items-center gap-2">
                <span className="px-4 py-2.5 text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 shadow-2xs">
                  <SkipForward className="w-4 h-4 text-amber-600" />
                  Đã bỏ qua
                </span>
                <button
                  type="button"
                  onClick={() => onStartOrder(currentOrder)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white bg-[#0d9488] hover:bg-[#0f766e] rounded-xl shadow-sm hover:shadow transition-all cursor-pointer active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Tiếp nhận lại</span>
                </button>
              </div>
            )}

            {isCancelled && (
              <span className="px-5 py-2.5 text-sm font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 shadow-2xs">
                <Ban className="w-4 h-4 text-rose-600" />
                Đã từ chối y lệnh
              </span>
            )}

            {canComplete && isCurrentRoomInProgress && onReturnOrder && (
              <button type="button" onClick={() => onReturnOrder(currentOrder)} className="px-5 py-2.5 border border-amber-300 rounded-xl text-amber-800 font-semibold">Trả về</button>
            )}
            {canComplete && isCurrentRoomInProgress && onCompleteOrder && (
              <button
                type="button"
                onClick={() => onCompleteOrder(currentOrder)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm hover:shadow transition-all cursor-pointer active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Hoàn thành kỹ thuật</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-2xs"
            >
              Đóng
            </button>
          </div>
        </>
      )}
    </div>
  );
}
