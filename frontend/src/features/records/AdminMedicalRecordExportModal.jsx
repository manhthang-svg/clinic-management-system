import { Download, FileCode2, FileText, RefreshCw, ShieldCheck, CheckCircle2, X, Building2 } from 'lucide-react';
import { AuthorityRecipientFields } from './AuthorityRecipientFields';
import { PatientRecipientFields } from './PatientRecipientFields';
import { TransferRecipientFields } from './TransferRecipientFields';
import { useRecordExportForm } from './useRecordExportForm';

/**
 * Modal kết xuất dữ liệu điện tử (XML / JSON) EMR dành cho Quản trị viên (UC-80 / BR-43).
 * Tuân thủ Công văn 365/TTYQG-GPQLCL, Thông tư 13/2025/TT-BYT và Điều 69 Luật KBCB 2023.
 */
export function AdminMedicalRecordExportModal({
  isOpen,
  onClose,
  recordId,
  recordNumber,
  visitCode,
  patientName = '',
  patientCccd = '',
}) {
  const {
    authorityDocDate,
    authorityName,
    authorityType,
    authorityTypeOther,
    documentDate,
    documentNotes,
    documentNumber,
    exportSuccessInfo,
    format,
    getFieldError,
    handleExportData,
    handlePurposeChange,
    isExporting,
    markTouched,
    purpose,
    recipientType,
    representativeCccd,
    representativeName,
    setAuthorityDocDate,
    setAuthorityName,
    setAuthorityType,
    setAuthorityTypeOther,
    setDocumentDate,
    setDocumentNotes,
    setDocumentNumber,
    setExportSuccessInfo,
    setFormat,
    setRecipientType,
    setRepresentativeCccd,
    setRepresentativeName,
    setTouched,
    setTransferFacilityCode,
    setTransferFacilityName,
    todayStr,
    transferFacilityCode,
    transferFacilityName,
  } = useRecordExportForm({ patientCccd, patientName, recordId, recordNumber, visitCode });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl overflow-hidden p-4 sm:p-5 space-y-2.5 max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-5 h-5 text-[#127e7a]" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Kết xuất Dữ liệu Bệnh án EMR (Admin)</h3>
              <p className="text-[10px] sm:text-[11px] text-slate-500">Chuẩn trao đổi dữ liệu Công văn 365/TTYQG & TT 13/2025/TT-BYT</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              setExportSuccessInfo(null);
            }}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Định dạng */}
        <div className="grid grid-cols-2 gap-3.5 w-full">
          <button
            type="button"
            onClick={() => {
              setFormat('XML');
              setExportSuccessInfo(null);
            }}
            className={`flex flex-col items-center justify-center py-2.5 sm:py-3 px-4 rounded-xl border text-center transition-all cursor-pointer ${
              format === 'XML'
                ? 'border-[#127e7a] bg-teal-50/70 text-[#127e7a] font-bold ring-1.5 ring-[#127e7a] shadow-xs'
                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <FileCode2 className="w-4.5 h-4.5 text-[#127e7a]" />
              <span className="text-sm font-bold">Dữ liệu XML</span>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Theo Công văn 365/BYT</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormat('JSON');
              setExportSuccessInfo(null);
            }}
            className={`flex flex-col items-center justify-center py-2.5 sm:py-3 px-4 rounded-xl border text-center transition-all cursor-pointer ${
              format === 'JSON'
                ? 'border-[#127e7a] bg-teal-50/70 text-[#127e7a] font-bold ring-1.5 ring-[#127e7a] shadow-xs'
                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <FileText className="w-4.5 h-4.5 text-sky-600" />
              <span className="text-sm font-bold">Dữ liệu JSON</span>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">Chuẩn liên thông EMR</span>
          </button>
        </div>

        {/* Cấu hình mục đích pháp lý */}
        <div className="space-y-2.5 bg-slate-50/80 p-3 rounded-xl border border-slate-100">
          <div className="space-y-1">
            <label htmlFor="adminExportPurpose" className="text-xs font-semibold text-slate-700">
              Mục đích xuất dữ liệu (Điều 69 Luật Khám bệnh, chữa bệnh):
            </label>
            <select
              id="adminExportPurpose"
              value={purpose}
              onChange={(e) => handlePurposeChange(e.target.value)}
              className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#127e7a]"
            >
              <option value="LIEN_THONG">Liên thông y tế / Chuyển tuyến điều trị</option>
              <option value="LUU_TRU">Lưu trữ hồ sơ điện tử cơ sở</option>
              <option value="CUNG_CAP_NGUOI_BENH">Cung cấp cho người bệnh / Người đại diện</option>
              <option value="CO_QUAN_CO_THAM_QUYEN">Cung cấp cho cơ quan có thẩm quyền</option>
            </select>
          </div>

          {/* 1. MỤC ĐÍCH: LIÊN THÔNG Y TẾ / CHUYỂN TUYẾN */}
          {purpose === 'LIEN_THONG' && (
            <TransferRecipientFields
              getFieldError={getFieldError}
              markTouched={markTouched}
              setTransferFacilityCode={setTransferFacilityCode}
              setTransferFacilityName={setTransferFacilityName}
              transferFacilityCode={transferFacilityCode}
              transferFacilityName={transferFacilityName}
            />
          )}

          {/* 2. MỤC ĐÍCH: LƯU TRỮ HỒ SƠ ĐIỆN TỬ CƠ SỞ */}
          {purpose === 'LUU_TRU' && (
            <div className="space-y-2 pt-1 border-t border-slate-200/60 animate-in fade-in duration-150">
              <label className="text-xs font-semibold text-slate-700">Đơn vị tiếp nhận lưu trữ:</label>
              <div className="flex items-center gap-2 p-2.5 bg-slate-100 rounded-lg border border-slate-200 text-slate-600 text-xs">
                <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-semibold text-slate-700">Lưu trữ nội bộ</span>
                <span className="text-[11px] text-slate-400 ml-auto">(Tự động điền - Read only)</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Gói dữ liệu được lưu trữ nội bộ vào kho EMR cơ sở tuân thủ Luật Lưu trữ 2024.
              </p>
            </div>
          )}

          {/* 3. MỤC ĐÍCH: CUNG CẤP CHO NGƯỜI BỆNH / NGƯỜI ĐẠI DIỆN */}
          {purpose === 'CUNG_CAP_NGUOI_BENH' && (
            <PatientRecipientFields
              documentDate={documentDate}
              getFieldError={getFieldError}
              markTouched={markTouched}
              patientCccd={patientCccd}
              patientName={patientName}
              recipientType={recipientType}
              representativeCccd={representativeCccd}
              representativeName={representativeName}
              setDocumentDate={setDocumentDate}
              setRecipientType={setRecipientType}
              setRepresentativeCccd={setRepresentativeCccd}
              setRepresentativeName={setRepresentativeName}
              setTouched={setTouched}
              todayStr={todayStr}
            />
          )}

          {/* 4. MỤC ĐÍCH: CUNG CẤP CHO CƠ QUAN CÓ THẨM QUYỀN */}
          {purpose === 'CO_QUAN_CO_THAM_QUYEN' && (
            <AuthorityRecipientFields
              authorityDocDate={authorityDocDate}
              authorityName={authorityName}
              authorityType={authorityType}
              authorityTypeOther={authorityTypeOther}
              documentNotes={documentNotes}
              documentNumber={documentNumber}
              getFieldError={getFieldError}
              markTouched={markTouched}
              setAuthorityDocDate={setAuthorityDocDate}
              setAuthorityName={setAuthorityName}
              setAuthorityType={setAuthorityType}
              setAuthorityTypeOther={setAuthorityTypeOther}
              setDocumentNotes={setDocumentNotes}
              setDocumentNumber={setDocumentNumber}
              todayStr={todayStr}
            />
          )}

          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#127e7a] shrink-0" />
            <span>
              Tệp được tự động tính mã băm <strong>SHA-256</strong> để bảo đảm tính toàn vẹn và ghi vết kiểm toán theo quy định Bộ Y tế.
            </span>
          </div>
        </div>

        {/* Thông báo kết quả tải file thành công kèm mã SHA-256 */}
        {exportSuccessInfo && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-emerald-900 animate-in fade-in">
            <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Đã kết xuất dữ liệu {exportSuccessInfo.format} thành công.</span>
            </div>
            <p className="text-[10px] text-emerald-700 truncate">
              Tên tệp: <strong>{exportSuccessInfo.fileName}</strong>
            </p>
            {exportSuccessInfo.sha256 && (
              <div className="space-y-0.5 pt-0.5 border-t border-emerald-200/60">
                <span className="text-[9px] font-semibold text-emerald-700 uppercase tracking-wider">
                  Mã băm toàn vẹn (SHA-256):
                </span>
                <p className="font-mono text-[9px] bg-white/80 p-1 rounded border border-emerald-200 text-slate-800 break-all select-all">
                  {exportSuccessInfo.sha256}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Hành động */}
        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              onClose();
              setExportSuccessInfo(null);
            }}
            disabled={isExporting}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleExportData}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#127e7a] hover:bg-[#0e6360] rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isExporting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Đang xử lý kết xuất...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Tải tệp {format}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminMedicalRecordExportModal;
