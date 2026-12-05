import { Link } from 'react-router';
import { ArrowLeft, Printer, Banknote, QrCode } from 'lucide-react';
import { PRINT_MSG, MSG } from './paymentData';
import paymentApi from './paymentApi';
import { PrintOrderButton } from '../clinical/ParaclinicalOrderSlip';

// nut in phieu chi dinh dung chung voi bac si, chi khac API lay phieu
const orderPrintApi = { prepareParaclinicalOrderPrint: (id) => paymentApi.prepareOrderPrint(id) };

export function PaymentActions({ handleOpenPayosQr, handlePrint, isPrintable, openQueueTicket, payment, setCashModalOpen, ticketVisitId }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link
            to="../payments"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d5e0dc] bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-[#edf5f3]"
        >
            <ArrowLeft size={16} /> Quay lại danh sách
        </Link>

        <div className="flex flex-wrap items-center gap-3">
            <button
                onClick={() => void handlePrint()}
                disabled={!isPrintable}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
            >
                <Printer size={16} /> In phiếu thu
            </button>
            {ticketVisitId && (
                <button
                    type="button"
                    onClick={openQueueTicket}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#127e7a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0e6b67] shadow-xs"
                >
                    <Printer size={16} /> In phiếu khám
                </button>
            )}
            {/* Phieu CLS da thu: in phieu chi dinh co phong thuc hien de benh nhan di lam */}
            {payment.type === 'PARACLINICAL_FEE' && isPrintable && (
                <PrintOrderButton orderId={payment.id} api={orderPrintApi} />
            )}
            {!isPrintable && (
                <span className="text-xs text-slate-500">{PRINT_MSG.NOT_PAID}</span>
            )}

            {payment.status === 'PENDING' && payment.awaitingConclusion && (
                <span className="text-sm font-medium text-amber-800">{MSG.AWAITS_CONCLUSION}</span>
            )}

            {payment.status === 'PENDING' && !payment.awaitingConclusion && (
                <>
                    <button
                        onClick={() => setCashModalOpen(true)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                    >
                        <Banknote size={16} /> Thu tiền mặt tại quầy
                    </button>
                    <button
                        onClick={handleOpenPayosQr}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
                    >
                        <QrCode size={16} /> Thanh toán QR PayOS
                    </button>
                </>
            )}
        </div>
    </div>
  );
}
