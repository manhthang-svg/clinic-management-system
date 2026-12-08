import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ChevronRight, House, Lock, Printer, ShieldAlert, Sparkles, UserRound } from 'lucide-react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ResultPrintView } from './ResultPrintView';
import { ResultApiContext, PRINT_FORMS } from './technicianData';
import { Field, INPUT_CLASS } from '../../components/FormFields';
import { KIND_LABEL, MSG, formForSave, formatDateTime, receivedAtError, resultErrorMessage, resultFieldErrors, resultToForm, templateFor, validateResult } from './useResultForm';
import { ResultActionBar } from './ResultActionBar';
import { ResultServiceTabs } from './ResultServiceTabs';

export function ResultSection({ title, description, action, children }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200/70 shadow-2xs p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base! leading-6! font-bold! text-[#1b2533]">{title}</h2>
          {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Info({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-sm font-semibold text-slate-800">{children || '—'}</dd>
    </div>
  );
}

export function ResultBreadcrumb({ title }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-1.5">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
        <House className="w-3.5 h-3.5" />
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <button type="button" onClick={() => navigate('/technician/results')} className="hover:text-[#127e7a] cursor-pointer">
          Nhập kết quả
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-700 font-medium">{title}</span>
      </nav>
      <h1 className="text-2xl! leading-8! font-extrabold! text-[#1b2533] tracking-tight">{title}</h1>
    </div>
  );
}

// khung dung chung cho moi trang ket qua (UC-67, UC-68): thong tin BN, anh, xem truoc, luu nhap / gui / in
// children ve cac truong rieng cua tung loai phieu
export function ResultEditor({ order: initialOrder, api, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [order, setOrder] = useState(initialOrder);

  // cac dich vu cung dot cua benh nhan (cac tab)
  const siblingServices = (order.siblingServices && order.siblingServices.length > 0)
    ? order.siblingServices
    : (location.state?.siblingServices || []);

  // chuyen sang tab dich vu khac
  const handleSwitchTab = (targetId) => {
    if (targetId === order.id) return;
    navigate(`/technician/results/${targetId}`, {
      state: {
        ...location.state,
        reprint: false,
        siblingServices,
      },
    });
  };
  const cameFromCompleted = location.state?.tab === 'COMPLETED';
  const [form, setForm] = useState(() => resultToForm(initialOrder));
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState('');
  const [submitError, setSubmitError] = useState('');
  // loi tung truong tu backend, danh dau o tuong ung tren form
  const [serverErrors, setServerErrors] = useState({});
  const [confirm, setConfirm] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  // mo tu tab "Da hoan thanh" bang nut In lai: phieu luon ghi "BAN SAO" va in ngay (UC-68 AF-01)
  const [reprintCopy] = useState(() => Boolean(location.state?.reprint));
  const autoPrinted = useRef(false);

  const printForm = PRINT_FORMS[order.printForm] ?? PRINT_FORMS.LAB;
  const title = printForm.title.charAt(0) + printForm.title.slice(1).toLowerCase();
  const submitted = order.result?.status === 'SUBMITTED';
  const readOnly = submitted || !order.isPerformer;
  const errors = validateResult(order, form);
  const shownErrors = touched ? { ...serverErrors, ...errors } : serverErrors;
  const template = templateFor(order);
  const saveable = formForSave(order, form);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    // sua o nao thi bo loi backend cu cua o do
    setServerErrors((prev) => {
      if (!(field in prev)) return prev;
      const { [field]: _removed, ...rest } = prev;
      return rest;
    });
  };

  // chay 1 thao tac (luu nhap / gui), bao loi neu that bai
  const run = async (kind, action) => {
    setBusy(kind);
    setSubmitError('');
    setServerErrors({});
    try {
      const saved = await action();
      setOrder(saved);
      setForm(resultToForm(saved));
      return saved;
    } catch (error) {
      setSubmitError(resultErrorMessage(error));
      setServerErrors(resultFieldErrors(error));
      if (error?.code === 'RESULT_ALREADY_SUBMITTED' || error?.code === 'NOT_PERFORMER') {
        try {
          setOrder(await api.get(order.id));
        } catch {
          // giu nguyen form, thong bao da hien loi
        }
      }
      return null;
    } finally {
      setBusy('');
    }
  };

  const saveDraft = async () => {
    // luu nhap cung khong cho gio nhan mau o tuong lai (giong backend)
    const futureReceived = receivedAtError(form, new Date(), order.orderedAt);
    if (futureReceived) {
      setServerErrors({ receivedAt: futureReceived });
      setSubmitError(MSG.fixFields);
      return;
    }
    if (await run('draft', () => api.saveDraft(order.id, saveable))) toast.success(MSG.draftSaved);
  };

  // bam Gui: kiem tra truoc, hop le thi hoi xac nhan
  const askSubmit = () => {
    setTouched(true);
    if (Object.keys(errors).length > 0) {
      setSubmitError(MSG.fixFields);
      return;
    }
    setConfirm('submit');
  };

  const submit = async () => {
    setConfirm(null);
    if (await run('submit', () => api.submit(order.id, saveable))) toast.success(MSG.saved);
  };

  // UC-68: in phieu roi ghi nhan so lan in (lan sau in co chu "Ban sao")
  // chi KTV thuc hien in duoc ket qua da gui; can co thong tin co so
  const printBlocked = !order.isPerformer ? MSG.printerOnly : order.clinic === null ? MSG.clinicMissing : '';
  const print = async () => {
    try {
      window.print();
    } catch {
      toast.error(MSG.printFailed);
      return;
    }
    try {
      setOrder(await api.recordPrint(order.id));
    } catch (error) {
      // da in roi, chi thieu dau ban sao lan sau
      toast.error(resultErrorMessage(error));
    }
  };

  useEffect(() => {
    if (!reprintCopy || autoPrinted.current || !submitted || printBlocked) return;
    autoPrinted.current = true;
    // bo co reprint de tai lai trang khong in them lan nua
    navigate(location.pathname, { replace: true, state: { ...location.state, reprint: false } });
    print();
  });

  // dien mau ket qua binh thuong
  const applyTemplate = () => {
    setConfirm(null);
    setForm((prev) => ({
      ...prev,
      ...(template.sections ? { sections: { ...template.sections } } : {}),
      ...(template.technique ? { technique: template.technique } : {}),
      ...(template.description ? { description: template.description } : {}),
      conclusion: template.conclusion ?? prev.conclusion,
    }));
  };

  const hasContent = form.conclusion?.trim()
    || form.description?.trim()
    || Object.values(form.sections ?? {}).some((value) => value.trim());
  const askTemplate = () => (hasContent ? setConfirm('template') : applyTemplate());

  const templateButton = !readOnly && template && (
    <button
      type="button"
      onClick={askTemplate}
      className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#127e7a] bg-[#e6f5f3] hover:bg-[#d8efec] rounded-xl cursor-pointer"
    >
      <Sparkles className="w-4 h-4" />
      Điền kết quả bình thường
    </button>
  );

  const { patient } = order;
  const statusBadge = submitted
    ? { label: 'Đã gửi', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    : order.result
      ? { label: 'Bản nháp', className: 'bg-amber-50 text-amber-700 border-amber-200' }
      : { label: 'Chưa nhập', className: 'bg-slate-100 text-slate-600 border-slate-200' };

  return (
    <div className="space-y-6 pb-10">
      <ResultBreadcrumb title={title} />

      {/* tab cac dich vu cua benh nhan */}
      {siblingServices.length > 1 && (
        <ResultServiceTabs
          handleSwitchTab={handleSwitchTab}
          order={order}
          siblingServices={siblingServices}
        />
      )}

      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-2xs p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#e6f5f3] text-[#127e7a] flex items-center justify-center shrink-0">
              <UserRound className="w-5 h-5" />
            </div>
            <div>
              <div className="text-lg font-extrabold text-[#1b2533]">{patient.name}</div>
              <div className="text-xs text-slate-500">
                {patient.code} · {patient.age} tuổi · {patient.gender} · {patient.coverage}
                {patient.insuranceNumber ? ` ${patient.insuranceNumber}` : ''}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {order.priority === 'EMERGENCY' && (
              <span className="px-2.5 py-1 rounded-lg border text-xs font-bold bg-rose-50 text-rose-700 border-rose-200">Cấp cứu</span>
            )}
            <span className="px-2.5 py-1 rounded-lg border text-xs font-semibold bg-sky-50 text-sky-700 border-sky-200">{KIND_LABEL[order.kind]}</span>
            <span className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${statusBadge.className}`}>{statusBadge.label}</span>
          </div>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
          <Info label="Yêu cầu">{order.serviceName}</Info>
          <Info label="Mã phiếu">{order.orderCode}</Info>
          <Info label="Bác sĩ / phòng chỉ định">{order.orderingDoctor} – {order.orderingRoom}</Info>
          <Info label="Người thực hiện">{order.performer?.name}</Info>
          <Info label="Chẩn đoán">{order.diagnosis}</Info>
          <Info label="Ghi chú lâm sàng">{order.symptoms ?? order.clinicalNote}</Info>
          <Info label="Thời gian chỉ định">{formatDateTime(order.orderedAt)}</Info>
          <Info label="Thời gian thực hiện">{formatDateTime(order.performedAt)}</Info>
        </dl>
      </section>

      {!order.isPerformer && (
        <div role="status" className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-sm">{MSG.notPerformer}</p>
        </div>
      )}
      {submitted && (
        <div role="status" className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="text-sm">{MSG.submitted} Gửi lúc {formatDateTime(order.result.submittedAt)}.</p>
        </div>
      )}

      <ResultApiContext.Provider value={{
        supportsFiles: api?.supportsFiles !== false,
        // anh tai len / xoa ngay tren server cua phieu dang mo
        uploadImage: api?.uploadImage ? (file, caption) => api.uploadImage(order.id, file, caption) : null,
        deleteImage: api?.deleteImage ? (imageId) => api.deleteImage(order.id, imageId) : null,
      }}>
        {children({ order, form, set, errors: shownErrors, readOnly, templateButton })}
      </ResultApiContext.Provider>

      {(submitted || showPreview) && (
        <ResultSection
          title="Xem trước phiếu in"
          description={submitted
            ? (printBlocked || 'Phiếu in khổ A4 đưa cho người bệnh.')
            : 'Bản nháp chỉ để xem trước. Phải gửi kết quả rồi mới in được.'}
          action={submitted && !printBlocked && (
            <button
              type="button"
              onClick={print}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#127e7a] hover:bg-[#0e6b67] rounded-xl cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {order.printCount || reprintCopy ? 'In lại (bản sao)' : 'In phiếu kết quả'}
            </button>
          )}
        >
          <div className="border border-slate-200 rounded-xl overflow-auto bg-slate-100 p-4">
            <div className="shadow-md w-fit mx-auto">
              <ResultPrintView order={order} form={saveable} copy={reprintCopy} />
            </div>
          </div>
        </ResultSection>
      )}

      <ResultActionBar
        askSubmit={askSubmit}
        busy={busy}
        cameFromCompleted={cameFromCompleted}
        location={location}
        navigate={navigate}
        order={order}
        readOnly={readOnly}
        saveDraft={saveDraft}
        setShowPreview={setShowPreview}
        showPreview={showPreview}
        submitError={submitError}
        submitted={submitted}
      />

      <ConfirmModal
        isOpen={confirm === 'submit'}
        title="Gửi kết quả"
        description={MSG.confirmSubmit}
        confirmText="Gửi kết quả"
        cancelText="Quay lại"
        onConfirm={submit}
        onClose={() => setConfirm(null)}
      />
      <ConfirmModal
        isOpen={confirm === 'template'}
        title="Điền kết quả bình thường"
        description="Nội dung đang nhập sẽ được thay bằng kết quả bình thường. Bạn có muốn tiếp tục?"
        confirmText="Điền mẫu"
        cancelText="Giữ nội dung"
        onConfirm={applyTemplate}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

export default ResultEditor;
