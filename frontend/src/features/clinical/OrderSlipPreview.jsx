import { EyeOff } from 'lucide-react';

// UC-50: khung xem truoc phieu chi dinh tren man hinh; khi in thi an di de giay khong bi in 2 lan
export function OrderSlipPreview({ onHide, children }) {
    return (
        <section aria-labelledby="order-slip-preview-title" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left print:hidden">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h3 id="order-slip-preview-title" className="text-sm font-bold text-slate-900">Xem trước phiếu chỉ định</h3>
                    <p className="text-xs text-slate-600">Phiếu in khổ A4 để bệnh nhân mang đến các phòng cận lâm sàng.</p>
                </div>
                <button
                    type="button"
                    onClick={onHide}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                    Ẩn xem trước
                </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-200 bg-white">
                <div className="mx-auto w-[210mm] max-w-full">
                    {children}
                </div>
            </div>
        </section>
    );
}

export default OrderSlipPreview;
