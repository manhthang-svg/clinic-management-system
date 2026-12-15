import { useEffect } from 'react';
import { DrawerActions } from './DrawerActions';
import { DrawerOrderList } from './DrawerOrderList';
import { DrawerMedicalHistory } from './DrawerMedicalHistory';
import { DrawerClinicalInfo } from './DrawerClinicalInfo';
import { DrawerPatientInfo } from './DrawerPatientInfo';
import { DrawerHeader } from './DrawerHeader';

const FALLBACK_ORDER = {
  id: '',
  queueNumber: 0,
  patientName: '',
  gender: '',
  age: 0,
  patientId: '',
  orderCode: '',
  priority: 'NORMAL',
  priorityLabel: 'Thông thường',
  insuranceType: 'FEE',
  phone: '',
  cccd: '',
  insuranceNumber: '',
  address: '',
  chiefComplaint: '',
  clinicalDiagnosis: '',
  icd10: '',
  physicalExam: '',
  doctorName: '',
  doctorRoom: '',
  hasAllergyAlert: false,
  allergies: 'Không ghi nhận tiền sử dị ứng',
  medicalHistory: 'Chưa ghi nhận bệnh lý đặc biệt',
  allOrdersToday: [],
  status: 'WAITING',
};

export function PatientClinicalDrawer({
  isOpen,
  onClose,
  order,
  canManage = true,
  canComplete = false,
  isActionPending = false,
  onCheckInOrder,
  onStartOrder,
  onSkipOrder,
  onCompleteOrder,
}) {
  const currentOrder = order || FALLBACK_ORDER;

  // Xử lý phím Escape để đóng drawer
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const isCurrentRoomWaiting = currentOrder.status === 'WAITING';
  const isCurrentRoomSkipped = currentOrder.status === 'SKIPPED';
  const isCurrentRoomInProgress = currentOrder.status === 'IN_PROGRESS';
  const isCurrentRoomCompleted = currentOrder.status === 'COMPLETED';
  const isCancelled = currentOrder.status === 'CANCELLED';

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden transition-all duration-500 ease-in-out ${
        isOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none delay-500'
      }`}
      aria-hidden={!isOpen}
    >
      {/* Lớp nền mờ (Backdrop) với hiệu ứng fade mượt mà, không gây giật màn hình chính */}
      <div
        className={`fixed inset-0 bg-slate-900/40 transition-opacity duration-500 ease-in-out ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />

      {/* Khung trượt từ phải qua trái và đóng từ trái qua phải - Tăng kích thước rộng rãi hơn để dễ nhìn */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10 pointer-events-none">
        <div
          className={`w-screen max-w-2xl lg:max-w-[680px] xl:max-w-[720px] bg-white shadow-2xl border-l border-slate-200/90 flex flex-col pointer-events-auto transform transition-transform duration-500 ease-in-out will-change-transform ${
            isOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drawer Header - Rõ ràng, dễ nhìn hơn */}
          <DrawerHeader
            canComplete={canComplete}
            canManage={canManage}
            currentOrder={currentOrder}
            onClose={onClose}
          />

          {/* Drawer Scrollable Content - Tăng cỡ chữ và khoảng cách rộng rãi hơn */}
          <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6 text-sm text-slate-700">
            {/* 1. KHỐI THÔNG TIN HÀNH CHÍNH */}
            <DrawerPatientInfo currentOrder={currentOrder} />

            {/* 2. KHỐI THÔNG TIN LÂM SÀNG (TỪ BÁC SĨ KHÁM CHUYỂN SANG) */}
            <DrawerClinicalInfo currentOrder={currentOrder} />

            {/* 3. KHỐI TIỀN SỬ BỆNH & CẢNH BÁO AN TOÀN (MEDICAL HISTORY & ALLERGIES) */}
            <DrawerMedicalHistory currentOrder={currentOrder} />

            {/* 4. DANH SÁCH TOÀN BỘ CHỈ ĐỊNH TRONG NGÀY CỦA BỆNH NHÂN */}
            <DrawerOrderList currentOrder={currentOrder} />
          </div>

          {/* 5. CỤM NÚT ĐIỀU HƯỚNG HÀNH ĐỘNG (ACTION FOOTER) */}
          <DrawerActions
            canComplete={canComplete}
            isActionPending={isActionPending}
            canManage={canManage}
            currentOrder={currentOrder}
            isCancelled={isCancelled}
            isCurrentRoomInProgress={isCurrentRoomInProgress}
            isCurrentRoomSkipped={isCurrentRoomSkipped}
            isCurrentRoomWaiting={isCurrentRoomWaiting}
            onCheckInOrder={onCheckInOrder}
            onClose={onClose}
            onCompleteOrder={onCompleteOrder}
            onSkipOrder={onSkipOrder}
            onStartOrder={onStartOrder}
          />
        </div>
      </div>
    </div>
  );
}

export default PatientClinicalDrawer;
