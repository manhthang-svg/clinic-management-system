import { useContext, useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router';
import { AlertCircle, ArrowLeft, FileCheck, ImageIcon, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { medicalRecordApi } from './medicalRecordApi';
import defaultVisitApi from '../visits/visitApi';
import { AuthContext } from '../../contexts/authContextInstance';
import { ApiError } from '../../apis/apiError';
import { ROUTES } from '../../routes/routes';
import { ExportMedicalRecordDialog } from './ExportMedicalRecordDialog';
import { RECORD_MSG, recordErrorMessage } from './recordData';
import { PrescriptionFollowUpSection } from './PrescriptionFollowUpSection';
import { ParaclinicalResultsSection } from './ParaclinicalResultsSection';
import { ClinicalExamSection } from './ClinicalExamSection';
import { VitalSignsSection } from './VitalSignsSection';
import { VisitAdminSection } from './VisitAdminSection';
import { VisitTimeline } from './VisitTimeline';
import { PatientSummary } from './PatientSummary';
import { RecordDetailHeader } from './RecordDetailHeader';

/**
 * Màn hình Xem chi tiết hồ sơ bệnh án (View Medical Record Detail)
 * Đáp ứng quy tắc chỉ đọc, ngoại lệ chỉnh sửa lượt khám dở dang, danh sách lượt khám để chuyển lượt (BR-52-08),
 * xem tệp kết quả CLS, xuất hồ sơ bệnh án và in kết luận, đơn thuốc, giấy hẹn của hồ sơ đã đóng (UC-57, UC-60, UC-62).
 */
export function MedicalRecordDetailPage({ isVisitRoute = false, printApi = defaultVisitApi, currentAccountId }) {
  const auth = useContext(AuthContext);
  const accountId = currentAccountId ?? auth?.user?.id ?? null;
  const { id, visitId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Target ID xác định theo route. Kết quả nhớ khóa của nó, nên "đang tải" = kết quả chưa khớp khóa.
  const targetId = isVisitRoute ? visitId : id;
  const requestKey = targetId ? `${isVisitRoute ? 'visit' : 'record'}:${targetId}` : null;
  const [result, setResult] = useState({ key: null, data: null, error: null });

  // Modal xem ảnh kết quả CLS phóng to
  const [previewImage, setPreviewImage] = useState(null);
  const [openingFileId, setOpeningFileId] = useState(null);

  // Modal xuất bản sao hồ sơ bệnh án cho Bác sĩ (UC-53: Bản in PDF)
  const [exportModalOpen, setExportModalOpen] = useState(false);

  // BR-52-08: chuyển lượt nhanh thì request cũ bị hủy, kết quả cũ không ghi đè lượt mới.
  useEffect(() => {
    if (!requestKey) return undefined;
    const controller = new AbortController();
    const request = isVisitRoute
      ? medicalRecordApi.getMedicalRecordByVisitId(targetId, controller.signal)
      : medicalRecordApi.getMedicalRecordDetail(targetId, controller.signal);
    request
      .then((data) => setResult({ key: requestKey, data, error: null }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          toast.error(RECORD_MSG.SESSION_EXPIRED);
          navigate('/login');
          return;
        }
        setResult({ key: requestKey, data: null, error: recordErrorMessage(err) });
      });
    return () => controller.abort();
  }, [requestKey, targetId, isVisitRoute, navigate]);

  const loading = Boolean(requestKey) && result.key !== requestKey;
  const recordDetail = result.key === requestKey ? result.data : null;
  const error = result.key === requestKey ? result.error : null;

  // BR-52-08: chuyển sang lượt khác của cùng bệnh nhân.
  const handleSelectTimelineVisit = (timelineVisitId) => {
    if (!timelineVisitId || timelineVisitId === recordDetail?.visitId) return;
    navigate(`${ROUTES.DOCTOR.MEDICAL_RECORDS}/visits/${encodeURIComponent(timelineVisitId)}`);
  };

  // BR-52-06: mỗi lần mở, tệp được tải qua backend (kiểm tra quyền và ghi audit), hiển thị bằng object URL tạm.
  const handleOpenResultImage = async (image, label) => {
    setOpeningFileId(image.imageId);
    try {
      const { blob } = await medicalRecordApi.downloadResultFile(recordDetail.medicalRecordId, image.imageId);
      setPreviewImage({ url: URL.createObjectURL(blob), label, caption: image.caption });
    } catch (err) {
      toast.error(recordErrorMessage(err));
    } finally {
      setOpeningFileId(null);
    }
  };

  // Thu hồi object URL khi đóng hoặc đổi ảnh xem trước, để tệp không ở lại trong bộ nhớ trình duyệt.
  useEffect(() => () => {
    if (previewImage?.url) URL.revokeObjectURL(previewImage.url);
  }, [previewImage]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] p-8 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-[#127e7a] mb-3" />
        <p className="text-sm font-semibold">Đang tải chi tiết hồ sơ bệnh án...</p>
      </div>
    );
  }

  if (error || !recordDetail) {
    return (
      <div className="max-w-4xl mx-auto p-6 mt-8">
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4 shadow-sm">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Không thể hiển thị hồ sơ</h2>
          <p role="alert" className="text-sm text-slate-600 max-w-md mx-auto">{error || RECORD_MSG.RECORD_NOT_FOUND}</p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate(ROUTES.DOCTOR.MEDICAL_RECORDS)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#127e7a] text-white text-sm font-semibold rounded-xl hover:bg-[#0e6360] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại danh sách hồ sơ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const {
    recordNumber,
    storageNumber,
    unlockedAt,
    patientCode,
    patientName,
    age,
    gender,
    address,
    phoneNumber,
    citizenId,
    drugAllergies = [],
    medicalHistorySummary,
    visitCode,
    visitDate,
    registeredAt,
    roomName,
    doctorName,
    visitType,
    insuranceCardNumber,
    isPriority,
    priorityReason,
    visitStatus,
    isAbandoned,
    isEditable,
    reasonForVisit,
    transfers = [],
    vitalSigns,
    clinicalExam,
    paraclinicalOrders = [],
    conclusion,
    prescription,
    followUpAppointment,
    visitTimeline = [],
  } = recordDetail;

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      {/* 1. THANH ĐIỀU HƯỚNG & HÀNH ĐỘNG ĐẦU TRANG */}
      <RecordDetailHeader
        accountId={accountId}
        followUpAppointment={followUpAppointment}
        isEditable={isEditable}
        navigate={navigate}
        prescription={prescription}
        printApi={printApi}
        recordDetail={recordDetail}
        recordNumber={recordNumber}
        registeredAt={registeredAt}
        setExportModalOpen={setExportModalOpen}
        storageNumber={storageNumber}
        unlockedAt={unlockedAt}
        visitCode={visitCode}
      />

      {/* 2. KHU VỰC A: THÔNG TIN TỔNG QUAN BỆNH NHÂN (PATIENT HEADER) */}
      <PatientSummary
        address={address}
        age={age}
        citizenId={citizenId}
        drugAllergies={drugAllergies}
        gender={gender}
        medicalHistorySummary={medicalHistorySummary}
        patientCode={patientCode}
        patientName={patientName}
        phoneNumber={phoneNumber}
      />

      {/* 3. KHU VỰC B: DANH SÁCH LƯỢT KHÁM ĐỂ CHUYỂN LƯỢT (BR-52-08) — mỗi lượt một dòng, mới nhất trước */}
      {visitTimeline.length > 0 && (
        <VisitTimeline
          handleSelectTimelineVisit={handleSelectTimelineVisit}
          recordDetail={recordDetail}
          visitTimeline={visitTimeline}
        />
      )}

      {/* 4. KHU VỰC C: CHI TIẾT LƯỢT KHÁM ĐƯỢC CHỌN (SELECTED VISIT DETAIL) */}
      <div className="space-y-6">
        {/* C.1 Thông tin hành chính lượt khám */}
        <VisitAdminSection
          doctorName={doctorName}
          insuranceCardNumber={insuranceCardNumber}
          isAbandoned={isAbandoned}
          isPriority={isPriority}
          priorityReason={priorityReason}
          roomName={roomName}
          transfers={transfers}
          visitCode={visitCode}
          visitStatus={visitStatus}
          visitType={visitType}
        />

        {/* C.2 Chỉ số sinh hiệu (Vital Signs - 8 chỉ số chuẩn) */}
        <VitalSignsSection vitalSigns={vitalSigns} />

        {/* C.3 Khám lâm sàng */}
        <ClinicalExamSection clinicalExam={clinicalExam} reasonForVisit={reasonForVisit} />

        {/* C.4 Chỉ định & Kết quả Cận lâm sàng (Paraclinical Orders & Results) */}
        <ParaclinicalResultsSection
          handleOpenResultImage={handleOpenResultImage}
          openingFileId={openingFileId}
          paraclinicalOrders={paraclinicalOrders}
        />

        {/* C.5 Chẩn đoán & Kết luận điều trị */}
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            <span>Chẩn đoán & Kết luận điều trị</span>
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <span className="font-bold text-slate-700 block">Chẩn đoán cuối cùng:</span>
              <div className="mt-1 flex items-center gap-2">
                <span className="px-2 py-1 rounded bg-teal-50 text-[#127e7a] font-mono font-bold border border-teal-200 text-sm">
                  {conclusion?.icdCode || '—'}
                </span>
                <span className="text-slate-900 font-bold text-sm">
                  {conclusion?.icdName || conclusion?.diagnosis || 'Chưa kết luận'}
                </span>
              </div>
            </div>

            {conclusion?.treatmentPlan && (
              <div>
                <span className="font-bold text-slate-700 block">Hướng điều trị:</span>
                <p className="text-slate-800 mt-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                  {conclusion.treatmentPlan}
                </p>
              </div>
            )}

            {conclusion?.doctorAdvice && (
              <div>
                <span className="font-bold text-slate-700 block">Lời dặn của bác sĩ:</span>
                <p className="text-slate-800 mt-1 bg-amber-50/60 p-2.5 rounded-xl border border-amber-200/80">
                  {conclusion.doctorAdvice}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* C.6 Đơn thuốc & Hẹn tái khám */}
        <PrescriptionFollowUpSection
          followUpAppointment={followUpAppointment}
          prescription={prescription}
          submissionApi={printApi}
        />
      </div>

      {/* 5. MODAL XEM ẢNH KẾT QUẢ CLS PHÓNG TO */}
      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 animate-in fade-in duration-150">
          <div className="relative max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl space-y-3 p-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>{previewImage.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Đóng xem trước"
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center bg-slate-900/5 rounded-xl overflow-hidden max-h-[70vh]">
              <img
                src={previewImage.url}
                alt={previewImage.label}
                className="object-contain max-h-[65vh] w-auto rounded-lg"
              />
            </div>

            {previewImage.caption && (
              <p className="text-xs text-slate-600 text-center italic">{previewImage.caption}</p>
            )}
          </div>
        </div>
      )}

      {/* 6. HỘP THOẠI XUẤT HỒ SƠ BỆNH ÁN (UC-53) */}
      {exportModalOpen && (
        <ExportMedicalRecordDialog
          medicalRecordId={recordDetail.medicalRecordId}
          visitCode={recordDetail.visitCode}
          onClose={() => setExportModalOpen(false)}
        />
      )}
    </div>
  );
}

export default MedicalRecordDetailPage;
