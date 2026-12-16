import { ShieldCheck, ShieldAlert, ShieldQuestion, RefreshCw } from 'lucide-react';
import { INPUT_CLASS, INLINE_OFFSET_CLASS, Field } from '../../components/FormFields';
import { MSG20, CARD_NUMBER_LENGTH, coverageRateOf, isCardNumberFormatValid } from './useVisitForm';
import { formatDate } from './visitData';

const SMALL_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';

// Khung dùng chung để hiện kết quả xác minh thành công hoặc cảnh báo.
function Panel({ tone, icon: Icon, title, className = '', children }) {
  const tones = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
  };
  return (
    <div role={tone === 'warning' ? 'alert' : 'status'} className={`p-3.5 rounded-xl border space-y-2 ${tones[tone]} ${className}`}>
      <p className="flex items-start gap-2 text-sm font-semibold">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        {title}
      </p>
      {children}
    </div>
  );
}

// UC-40, UC-74: Nhận mã và kết quả xác minh từ trang cha, rồi hiển thị ô nhập và các thao tác BHYT.
export function VisitInsuranceField({
  value,
  onChange,
  insurance,
  error,
  onVerify,
  onSwitchToSelfPaid,
  inline = false,
}) {
  const offset = inline ? INLINE_OFFSET_CLASS : '';
  // Chỉ hiển thị trạng thái xác minh nếu mã trong kết quả trùng với mã đang nhập.
  const current = insurance.cardNumber === value ? insurance.status : null;
  const verifying = current === 'VERIFYING';
  const card = insurance.card;
  // Gom CCCD, họ tên và ngày sinh do API trả về để hiển thị khi thông tin thẻ khác hồ sơ bệnh nhân.
  const mismatchSummary = card
    ? [card.identityNumber ? `CCCD ${card.identityNumber}` : null, card.fullName, formatDate(card.dateOfBirth)]
        .filter(Boolean)
        .join(', ')
    : null;

  return (
    <div className="space-y-3">
      <Field
        id="visit-card-number"
        label="Số thẻ BHYT"
        required
        inline={inline}
        error={error}
        hint="Mã BHXH 10 chữ số hoặc thẻ BHYT gồm 2 chữ in hoa và 13 chữ số"
      >
        <div className={`flex gap-2.5 ${inline ? 'md:max-w-xl' : ''}`}>
          {/* Viết hoa, bỏ khoảng trắng và giới hạn độ dài trước khi gửi mã về form của trang cha. */}
          <input
            id="visit-card-number"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase().replace(/\s/g, '').slice(0, CARD_NUMBER_LENGTH))}
            placeholder="VD: 0000000104 hoặc HS4560000000104"
            autoComplete="off"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'visit-card-number-error' : undefined}
            className={`${INPUT_CLASS} font-mono uppercase`}
          />
          {/* Gọi verifyCard qua onVerify. Khóa nút khi mã sai định dạng hoặc đang xác minh mã này. */}
          <button
            type="button"
            onClick={onVerify}
            disabled={verifying || !isCardNumberFormatValid(value)}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#127e7a] bg-[#e6f5f3] border border-[#bfe0dc] rounded-xl hover:bg-[#d8efec] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <ShieldCheck className="w-4 h-4" />
            {verifying ? 'Đang xác minh…' : 'Xác minh'}
          </button>
        </div>
      </Field>

      {/* VALID: Hiện hạn thẻ, mức hưởng và nơi đăng ký KCB ban đầu nếu API có trả về. */}
      {current === 'VALID' && (
        <Panel
          className={offset}
          tone="success"
          icon={ShieldCheck}
          title="Thẻ BHYT hợp lệ."
        >
          <p className="text-xs">
            Hạn thẻ: {card?.validFrom ? `${formatDate(card.validFrom)} – ` : 'đến '}{formatDate(card?.validTo)}
            {' · '}Mức hưởng: {coverageRateOf(card) ?? '—'}%
          </p>
          {card?.primaryCareFacility && (
            <p className="text-xs">Nơi đăng ký KCB ban đầu: {card.primaryCareFacility}</p>
          )}
          {/* Backend yêu cầu đối chiếu trực tiếp khi phải xác minh theo thông tin nhân khẩu. */}
          {card?.manualReviewRequired && (
            <p className="text-xs font-semibold text-amber-700">
              Cổng chưa có CCCD đồng bộ. Vui lòng đối chiếu thẻ BHYT/VssID với bệnh nhân trước khi tiếp tục.
            </p>
          )}
        </Panel>
      )}

      {/* MISMATCH: Cho sửa mã rồi xác minh lại, hoặc chủ động chuyển sang khám dịch vụ. */}
      {current === 'MISMATCH' && (
        <Panel
          className={offset}
          tone="warning"
          icon={ShieldAlert}
          title={card
            ? `Thông tin thẻ BHYT (${mismatchSummary}) không khớp với hồ sơ bệnh nhân. Vui lòng kiểm tra lại.`
            : 'Thông tin thẻ BHYT không khớp với hồ sơ bệnh nhân. Vui lòng kiểm tra lại.'}
        >
          <p className="text-xs">Sửa lại số thẻ rồi xác minh lại, hoặc chuyển sang lượt khám dịch vụ.</p>
          <button type="button" onClick={onSwitchToSelfPaid} className={`${SMALL_BUTTON_CLASS} bg-white border border-amber-300 text-amber-800 hover:bg-amber-100`}>
            Chuyển sang Dịch vụ
          </button>
        </Panel>
      )}

      {/* UNAVAILABLE: Yêu cầu quá thời gian chờ. Lễ tân có thể xác minh lại hoặc chọn Dịch vụ. */}
      {current === 'UNAVAILABLE' && (
        <Panel className={offset} tone="warning" icon={ShieldQuestion} title={MSG20}>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onVerify} className={`${SMALL_BUTTON_CLASS} bg-white border border-amber-300 text-amber-800 hover:bg-amber-100`}>
              <RefreshCw className="w-3.5 h-3.5" />
              Xác minh lại
            </button>
            <button type="button" onClick={onSwitchToSelfPaid} className={`${SMALL_BUTTON_CLASS} bg-amber-600 text-white hover:bg-amber-700`}>
              Chuyển sang Dịch vụ
            </button>
          </div>
        </Panel>
      )}

      {/* ERROR: Hiện thông báo lỗi từ hook và cho thử gọi xác minh lại. */}
      {current === 'ERROR' && (
        <Panel className={offset} tone="warning" icon={ShieldAlert} title={insurance.errorMessage}>
          <button type="button" onClick={onVerify} className={`${SMALL_BUTTON_CLASS} bg-white border border-amber-300 text-amber-800 hover:bg-amber-100`}>
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </Panel>
      )}

    </div>
  );
}
