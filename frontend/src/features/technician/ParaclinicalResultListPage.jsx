import {
  FileText,
  Loader2,
} from 'lucide-react';

import { CompletedResultsTab } from './CompletedResultsTab';
import { PendingResultRow } from './PendingResultRow';
import { ResultFilterBar } from './ResultFilterBar';
import { ResultStatCards } from './ResultStatCards';
import { ResultRoomHeader } from './ResultRoomHeader';
import { useParaclinicalResultList } from './useParaclinicalResultList';
import { RoomAssignmentNotice } from './RoomAssignmentNotice';

/**
 * Màn hình Nhập kết quả & Quản lý kết luận CLS (ParaclinicalResultListPage)
 * Dữ liệu 100% kết nối backend qua technicianApi, không dùng mock data:
 * - Sub-Header thông tin phòng máy & bộ chuyển phòng phụ trách (tải từ backend)
 * - 4 thẻ thống kê tổng quan (Summary Metric Cards: Tổng chờ nhập, Chưa nhập, Đang lưu nháp, Quá hạn)
 * - Thanh tìm kiếm và bộ lọc nhanh (Filter Bar: Tìm kiếm, Trạng thái, Phòng gửi, Đặt lại, Làm mới)
 * - Bảng danh sách chờ kết quả 9 cột chuẩn đặc tả
 * - Hiển thị trạng thái rỗng ("chưa có") khi chưa có ca cận lâm sàng nào
 */
export function ParaclinicalResultListPage() {
  const {
    activeTab,
    canManage,
    currentRoom,
    currentRoomId,
    doctorRoomFilter,
    doctorRoomsList,
    groupedResults,
    groupedStats,
    handleOpenResultForm,
    handleRefresh,
    handleResetFilters,
    initialCompletedFilters,
    items,
    loading,
    refreshing,
    roomsLoading,
    searchQuery,
    setActiveTab,
    setDoctorRoomFilter,
    setSearchQuery,
    setStatusFilter,
    statusFilter,
  } = useParaclinicalResultList();

  return (
    <div className="space-y-6 w-full pb-10">
      <RoomAssignmentNotice loading={roomsLoading || loading} hasRoom={Boolean(currentRoom)} canManage={canManage} />
      {/* 2. THANH THÔNG TIN PHÒNG MÁY (SUB-HEADER) */}
      <ResultRoomHeader
        activeTab={activeTab}
        canManage={canManage}
        currentRoom={currentRoom}
        handleRefresh={handleRefresh}
        loading={loading}
        refreshing={refreshing}
        roomsLoading={roomsLoading}
      />

      {/* THANH CHUYỂN TAB: Chờ nhập kết quả / Đã hoàn thành */}
      <div role="tablist" aria-label="Danh sách kết quả cận lâm sàng" className="flex items-center gap-1 border-b border-slate-200">
        {[
          { key: 'PENDING', label: 'Chờ nhập kết quả' },
          { key: 'COMPLETED', label: 'Đã hoàn thành' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`result-tab-${tab.key}`}
            aria-selected={activeTab === tab.key}
            aria-controls={`result-panel-${tab.key}`}
            onClick={() => setActiveTab(tab.key)}
            className={`-mb-px px-4 py-2.5 text-sm font-bold border-b-2 cursor-pointer transition-colors ${
              activeTab === tab.key
                ? 'border-[#0d9488] text-[#0d9488]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'COMPLETED' ? (
        <div role="tabpanel" id="result-panel-COMPLETED" aria-labelledby="result-tab-COMPLETED">
          <CompletedResultsTab key={currentRoomId ?? 'none'} roomId={currentRoom?.id} initialFilters={initialCompletedFilters} />
        </div>
      ) : (
      <div role="tabpanel" id="result-panel-PENDING" aria-labelledby="result-tab-PENDING" className="space-y-6">
      {/* 3. KHUNG THẺ THỐNG KÊ NHANH (SUMMARY METRIC CARDS) */}
      <ResultStatCards currentRoom={currentRoom} groupedStats={groupedStats} items={items} />

      {/* 4. THANH CÔNG CỤ TÌM KIẾM VÀ BỘ LỌC (FILTER BAR) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
        <ResultFilterBar
          doctorRoomFilter={doctorRoomFilter}
          doctorRoomsList={doctorRoomsList}
          handleRefresh={handleRefresh}
          handleResetFilters={handleResetFilters}
          loading={loading}
          refreshing={refreshing}
          searchQuery={searchQuery}
          setDoctorRoomFilter={setDoctorRoomFilter}
          setSearchQuery={setSearchQuery}
          setStatusFilter={setStatusFilter}
          statusFilter={statusFilter}
        />
      </div>

      {/* 5. BẢNG DANH SÁCH CHỜ KẾT QUẢ (PENDING RESULT TABLE) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden w-full">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <th className="py-2.5 px-2 text-left whitespace-nowrap">STT / Mã phiếu</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Ưu tiên</th>
                <th className="py-2.5 px-2 text-left whitespace-nowrap">Bệnh nhân</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Mã BN</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Đối tượng</th>
                <th className="py-2.5 px-2 text-left min-w-[140px] max-w-[200px]">Dịch vụ đã làm</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Thời gian</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Trạng thái</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="w-7 h-7 text-teal-600 animate-spin" />
                      <p className="text-sm font-semibold text-slate-600">
                        Đang tải danh sách kết quả từ hệ thống...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileText className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-600">
                        Chưa có ca cận lâm sàng nào cần nhập kết quả.
                      </p>
                      <p className="text-xs text-slate-400">
                        {searchQuery || statusFilter !== 'ALL' || doctorRoomFilter !== 'ALL'
                          ? 'Không tìm thấy ca phù hợp với bộ lọc hiện tại. Vui lòng bấm "Đặt lại" để tải lại.'
                          : 'Các ca chỉ định sau khi kỹ thuật viên thực hiện xong sẽ tự động hiển thị tại đây.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                groupedResults.map((order) => {
                  const isOverdue = order.anyOverdue;
                  const queueNumStr = order.queueNumber != null
                    ? (order.queueNumber < 10 ? `0${order.queueNumber}` : `${order.queueNumber}`)
                    : '—';
                  const baseCode = order.baseOrderCode || order.orderCode;
                  const hasMultiple = order.services && order.services.length > 1;

                  return (
                    <PendingResultRow
                      key={order.id}
                      baseCode={baseCode}
                      handleOpenResultForm={handleOpenResultForm}
                      hasMultiple={hasMultiple}
                      isOverdue={isOverdue}
                      order={order}
                      queueNumStr={queueNumStr}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer tóm tắt số lượng */}
        <div className="p-4 bg-slate-50/70 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            Đang hiển thị:{' '}
            <strong className="text-slate-800">{groupedResults.length}</strong> bệnh nhân ({items.length} dịch vụ cận lâm sàng)
          </div>
          <div className="text-[11px] text-slate-400 italic">
            * Ca chờ từ 30 phút trở lên có mốc thời gian hiển thị màu đỏ để cảnh báo quá hạn. Các ca ưu tiên được tự động đẩy lên đầu danh sách.
          </div>
        </div>
      </div>
      </div>
      )}
    </div>
  );
}

export default ParaclinicalResultListPage;
