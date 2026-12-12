import { Microscope, Loader2 } from 'lucide-react';
import { CheckInTicketModal } from './CheckInTicketModal';
import { PatientClinicalDrawer } from './PatientClinicalDrawer';
import { ReacceptSkippedModal } from './ReacceptSkippedModal';
import { QueueRow } from './QueueRow';
import { SkippedPagination } from './SkippedPagination';
import { QueueEmptyRow } from './QueueEmptyRow';
import { QueueToolbar } from './QueueToolbar';
import { QueueTabs } from './QueueTabs';
import { QueueStatCards } from './QueueStatCards';
import { QueueHeader } from './QueueHeader';
import { useTechnicianQueue } from './useTechnicianQueue';
import { ReturnToWaitingDialog } from './ReturnToWaitingDialog';
import { RoomAssignmentNotice } from './RoomAssignmentNotice';

export function TechnicianQueuePage() {
  const {
    actionLoadingId,
    activeQueueList,
    activeTab,
    canManage,
    completableService,
    currentRoom,
    detailLoadingId,
    displayedOrders,
    doctorRoomFilter,
    doctorRoomsList,
    handleCheckInOrder,
    handleCompleteOrder,
    handleConfirmReaccept,
    handleManualRefresh,
    handleOpenDetail,
    handleOpenReacceptModal,
    handleResetFilters,
    handleSkipOrder,
    handleStartOrder,
    handleUnskipOrder,
    hasOwnWork,
    isDrawerOpen,
    isInitialLoading,
    isTicketModalOpen,
    kpiStats,
    manageableService,
    openResult,
    orderToReaccept,
    orderToReturn,
    setOrderToReturn,
    handleOpenReturn,
    handleReturn,
    queueLoading,
    reacceptModalOpen,
    refreshing,
    rooms,
    roomsLoading,
    searchQuery,
    selectedOrder,
    setActiveTab,
    setDoctorRoomFilter,
    setIsDrawerOpen,
    setIsTicketModalOpen,
    setOrderToReaccept,
    setReacceptModalOpen,
    setSearchQuery,
    setSkippedInsuranceFilter,
    setSkippedPage,
    setSkippedPageSize,
    setStatusFilter,
    skippedEndIndex,
    skippedInsuranceFilter,
    skippedList,
    skippedPageSize,
    skippedStartIndex,
    statusFilter,
    ticketModalData,
    totalSkippedPages,
    totalSkippedRecords,
    unconfirmedList,
    validSkippedPage,
  } = useTechnicianQueue();

  if (!roomsLoading && rooms.length === 0) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
        <Microscope className="w-10 h-10 text-slate-400 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">
          Bạn chưa được phân công vào phòng nào. Vui lòng liên hệ quản trị viên.
        </h3>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-10">
      <RoomAssignmentNotice loading={roomsLoading || queueLoading || isInitialLoading} hasRoom={Boolean(currentRoom)} canManage={canManage} />
      {/* 1. HEADER & BỘ CHỌN PHÒNG MÁY (ROOM SCOPE HEADER) */}
      <QueueHeader
        canManage={canManage}
        currentRoom={currentRoom}
        handleManualRefresh={handleManualRefresh}
        hasOwnWork={hasOwnWork}
        queueLoading={queueLoading}
        refreshing={refreshing}
      />

      {/* 2. 4 THẺ THỐNG KÊ THEO PHÒNG HIỆN TẠI (REUSING METRICCARD WITH ADMIN PALETTE) */}
      <QueueStatCards
        currentRoom={currentRoom}
        kpiStats={kpiStats}
        setActiveTab={setActiveTab}
        setSkippedPage={setSkippedPage}
      />

      {/* 3. BẢNG DANH SÁCH CHỜ CẬN LÂM SÀNG VỚI 3 TABS PHÂN TÁCH */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
        {/* Tabs phân tách ở ngay trên bảng dữ liệu */}
        <QueueTabs
          activeQueueList={activeQueueList}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          setSkippedPage={setSkippedPage}
          skippedList={skippedList}
          unconfirmedList={unconfirmedList}
        />

        {/* Toolbar lọc & tìm kiếm */}
        <QueueToolbar
          activeTab={activeTab}
          doctorRoomFilter={doctorRoomFilter}
          doctorRoomsList={doctorRoomsList}
          handleResetFilters={handleResetFilters}
          searchQuery={searchQuery}
          setDoctorRoomFilter={setDoctorRoomFilter}
          setSearchQuery={setSearchQuery}
          setSkippedInsuranceFilter={setSkippedInsuranceFilter}
          setSkippedPage={setSkippedPage}
          setStatusFilter={setStatusFilter}
          skippedInsuranceFilter={skippedInsuranceFilter}
          statusFilter={statusFilter}
        />

        {/* Bảng danh sách */}
        <div className="rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3.5 whitespace-nowrap">STT / Hàng đợi</th>
                  <th className="py-3 px-2.5 whitespace-nowrap text-center">Ưu tiên</th>
                  <th className="py-3 px-3 whitespace-nowrap">Bệnh nhân</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Mã BN</th>
                  <th className="py-3 px-2.5 whitespace-nowrap text-center">Loại khám</th>
                  <th className="py-3 px-3 min-w-[200px]">Dịch vụ</th>
                  <th className="py-3 px-3 whitespace-nowrap">Bác sĩ & Phòng</th>
                  <th className="py-3 px-2.5 whitespace-nowrap text-center">
                    {activeTab === 'skipped' ? 'Thời gian (Gọi / Bỏ qua)' : 'Thời gian'}
                  </th>
                  <th className="py-3 px-2.5 whitespace-nowrap text-center">Trạng thái</th>
                  <th className="py-3 px-3.5 whitespace-nowrap text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {(isInitialLoading || queueLoading) && displayedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <Loader2 className="w-8 h-8 text-[#0d9488] animate-spin mx-auto mb-2" />
                      <p className="text-xs font-semibold">
                        {isInitialLoading ? 'Đang nạp dữ liệu hàng đợi cận lâm sàng...' : 'Đang cập nhật danh sách...'}
                      </p>
                    </td>
                  </tr>
                ) : displayedOrders.map((order) => (
                  <QueueRow
                    key={order.id}
                    actionLoadingId={actionLoadingId}
                    activeTab={activeTab}
                    completableService={completableService}
                    detailLoadingId={detailLoadingId}
                    handleCheckInOrder={handleCheckInOrder}
                    handleCompleteOrder={handleCompleteOrder}
                    handleOpenReturn={handleOpenReturn}
                    handleOpenDetail={handleOpenDetail}
                    handleOpenReacceptModal={handleOpenReacceptModal}
                    handleSkipOrder={handleSkipOrder}
                    handleStartOrder={handleStartOrder}
                    handleUnskipOrder={handleUnskipOrder}
                    manageableService={manageableService}
                    openResult={openResult}
                    order={order}
                  />
                ))}

                {!queueLoading && displayedOrders.length === 0 && (
                  <QueueEmptyRow
                    activeTab={activeTab}
                    currentRoom={currentRoom}
                    handleResetFilters={handleResetFilters}
                    searchQuery={searchQuery}
                    setActiveTab={setActiveTab}
                    skippedList={skippedList}
                    statusFilter={statusFilter}
                    unconfirmedList={unconfirmedList}
                  />
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang dành riêng cho Tab 3 (Đã bỏ qua) */}
          {activeTab === 'skipped' && totalSkippedRecords > 0 && (
            <SkippedPagination
              setSkippedPage={setSkippedPage}
              setSkippedPageSize={setSkippedPageSize}
              skippedEndIndex={skippedEndIndex}
              skippedPageSize={skippedPageSize}
              skippedStartIndex={skippedStartIndex}
              totalSkippedPages={totalSkippedPages}
              totalSkippedRecords={totalSkippedRecords}
              validSkippedPage={validSkippedPage}
            />
          )}

          {/* Footer thống kê số lượng đang hiển thị */}
          <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-medium">
            <div className="flex items-center gap-2">
              <span>
                Đang hiển thị:{' '}
                <strong className="text-slate-900">{displayedOrders.length}</strong> bệnh nhân
                {activeTab === 'waiting_unconfirmed'
                  ? ' (chưa đến phòng)'
                  : activeTab === 'skipped'
                  ? ' (đã bỏ qua)'
                  : ' (trong hàng đợi)'}
              </span>
              {(searchQuery ||
                (activeTab === 'active_queue' && statusFilter !== 'ALL') ||
                (activeTab === 'skipped' && skippedInsuranceFilter !== 'ALL') ||
                doctorRoomFilter !== 'ALL') && (
                <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-semibold border border-amber-200/60 text-[11px]">
                  Đang áp dụng bộ lọc tùy chỉnh
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-400">
              * Nhấn trực tiếp vào dòng bệnh nhân để mở Drawer chi tiết lâm sàng & y lệnh
            </div>
          </div>
        </div>
      </section>

      {/* 5. NGĂN KÉO CHI TIẾT BỆNH NHÂN & Y LỆNH (PATIENT & CLINICAL DRAWER) */}
      <PatientClinicalDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        order={selectedOrder}
        canManage={Boolean(selectedOrder && manageableService(selectedOrder))}
        canComplete={Boolean(selectedOrder && completableService(selectedOrder))}
        onCheckInOrder={(order) => handleCheckInOrder(order)}
        onStartOrder={(order) => handleStartOrder(order)}
        onSkipOrder={(order) => handleSkipOrder(order)}
        onCompleteOrder={(order) => handleCompleteOrder(order)}
        onReturnOrder={handleOpenReturn}
      />

      <ReturnToWaitingDialog key={orderToReturn?.id ?? 'closed'} order={orderToReturn} onClose={() => setOrderToReturn(null)} onConfirm={handleReturn} />
      {/* 7. POP-UP PHIẾU SỐ THỨ TỰ SAU KHI XÁC NHẬN CÓ MẶT */}
      <CheckInTicketModal
        isOpen={isTicketModalOpen}
        onClose={() => setIsTicketModalOpen(false)}
        ticketData={ticketModalData}
      />

      {/* 8. MODAL TIẾP NHẬN LẠI BỆNH NHÂN BỎ QUA (UC-46) */}
      <ReacceptSkippedModal
        isOpen={reacceptModalOpen}
        onClose={() => {
          setReacceptModalOpen(false);
          setOrderToReaccept(null);
        }}
        order={orderToReaccept}
        room={currentRoom}
        onConfirmReaccept={handleConfirmReaccept}
      />
    </div>
  );
}

export default TechnicianQueuePage;
