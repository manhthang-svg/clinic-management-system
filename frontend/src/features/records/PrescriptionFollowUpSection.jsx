import { useState } from 'react';
import { Pill, Calendar, History } from 'lucide-react';
import { PrescriptionSubmissionHistory } from '../clinical/PrescriptionSubmissionHistory';
import { PRESCRIPTION_STATUS_LABELS } from './recordData';

/** UC-52 prescription and follow-up of a visit; UC-91 AF-03: status and send results, read-only. */
export function PrescriptionFollowUpSection({ followUpAppointment, prescription, submissionApi }) {
  const [showSubmissions, setShowSubmissions] = useState(false);
  const statusLabel = PRESCRIPTION_STATUS_LABELS[prescription?.status];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Đơn thuốc (2 cột) */}
      <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Pill className="w-4 h-4 text-teal-600" />
            <span>Đơn thuốc (Prescription)</span>
          </h3>
          {prescription?.prescriptionCode && (
            <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
              Mã: {prescription.prescriptionCode}
            </span>
          )}
        </div>

        {prescription && prescription.items && prescription.items.length > 0 ? (
          <div className="space-y-3">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px]">
                    <th className="py-2 px-3">STT</th>
                    <th className="py-2 px-3">Tên thuốc / Hoạt chất</th>
                    <th className="py-2 px-3">Số lượng</th>
                    <th className="py-2 px-3">Cách dùng & Liều lượng</th>
                  </tr>
                </thead>
                <tbody>
                  {prescription.items.map((med, idx) => (
                    <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <strong className="text-slate-900 block">{med.medicineName}</strong>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {med.activeIngredient} {med.strength}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-800">
                        {med.quantity} {med.unit}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        <span>{med.usageInstructions || 'Uống theo chỉ định'}</span>
                        {med.durationDays > 0 && (
                          <span className="block text-[11px] text-slate-400 mt-0.5 font-mono">
                            Ngày {med.timesPerDay} lần • Dùng trong {med.durationDays} ngày
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {prescription.advice && (
              <p className="text-xs text-slate-600 italic">
                <strong>Lời dặn đơn thuốc:</strong> {prescription.advice}
              </p>
            )}

            {statusLabel && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  <strong className="text-slate-700">Trạng thái gửi đơn:</strong> {statusLabel}
                </span>
                {prescription.prescriptionId && submissionApi && (
                  <button
                    type="button"
                    onClick={() => setShowSubmissions((shown) => !shown)}
                    aria-expanded={showSubmissions}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <History aria-hidden="true" className="h-4 w-4" />Kết quả gửi
                  </button>
                )}
              </div>
            )}
            {showSubmissions && (
              <section aria-label="Kết quả gửi" className="space-y-2">
                <PrescriptionSubmissionHistory prescriptionId={prescription.prescriptionId} api={submissionApi} />
              </section>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 italic">Không có đơn thuốc trong đợt khám này.</p>
        )}
      </section>

      {/* Lịch hẹn tái khám (1 cột) */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <Calendar className="w-4 h-4 text-blue-600" />
          <span>Hẹn tái khám</span>
        </h3>

        {followUpAppointment?.followUpDate ? (
          <div className="space-y-3 text-xs">
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-center">
              <span className="text-slate-500 block text-[11px] font-medium">Ngày hẹn khám lại</span>
              <strong className="text-lg font-black text-blue-900 font-mono mt-0.5 block">
                {new Date(followUpAppointment.followUpDate).toLocaleDateString('vi-VN')}
              </strong>
              {followUpAppointment.appointmentNumber && (
                <span className="text-[10px] text-blue-700 font-mono mt-1 block">
                  Số phiếu: {followUpAppointment.appointmentNumber}
                </span>
              )}
            </div>

            {followUpAppointment.doctorAdvice && (
              <div>
                <span className="font-bold text-slate-700 block">Lời dặn tái khám:</span>
                <p className="text-slate-800 mt-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                  {followUpAppointment.doctorAdvice}
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 italic">Không có lịch hẹn tái khám.</p>
        )}
      </section>
    </div>
  );
}
