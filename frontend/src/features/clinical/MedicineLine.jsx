import { useId } from 'react';
import { Trash2 } from 'lucide-react';
import { LIMITS, MSG, isCountedUnit, suggestedQuantity } from './usePrescriptionForm';

export function FieldError({ children }) {
    if (!children) return null;
    return <span className="mt-1 block text-xs text-rose-600">{children}</span>;
}

const cellClass = 'border border-slate-200 px-2 py-1.5 align-top';

/**
 * An input inside a grid cell: flat until focused, red when invalid. The column header names it on screen; the
 * visually hidden label names it with the medicine, and the message below the row describes it.
 */
function CellInput({
    label, value, onChange, invalid, describedBy, type = 'text', disabled, placeholder, align = 'left', readOnly = false,
}) {
    const id = useId();
    return (
        <>
            <label htmlFor={id} className="sr-only">{label}</label>
            <input
                id={id}
                type={type}
                inputMode={type === 'number' ? 'numeric' : undefined}
                min={type === 'number' ? 1 : undefined}
                step={type === 'number' ? 1 : undefined}
                value={value}
                disabled={disabled}
                readOnly={readOnly}
                placeholder={placeholder}
                onChange={(event) => onChange(event.target.value)}
                aria-invalid={invalid ? 'true' : undefined}
                aria-describedby={invalid ? describedBy : undefined}
                className={`h-8 w-full rounded border px-1.5 text-sm tabular-nums text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 disabled:bg-transparent ${align === 'right' ? 'text-right' : ''} ${invalid ? 'border-rose-400 bg-rose-50' : readOnly ? 'border-transparent bg-transparent font-semibold' : 'border-transparent bg-slate-50 hover:border-slate-300'}`}
            />
        </>
    );
}

// Viên/Gói/Ống: chi ghi so; don vi khac: ghi ro luong dung
function dosePlaceholder(line, counted) {
    if (!counted) return 'VD: 2 nhát, 1 giọt,...';
    const unit = String(line.unit ?? '').trim().toLocaleLowerCase('vi');
    return `Số ${unit}, VD: ${unit === 'viên' ? '0,5' : '1'}`;
}

const LINE_FIELDS = [
    ['medicine', 'Thuốc'], ['dosePerTime', 'Liều mỗi lần'], ['timesPerDay', 'Số lần/ngày'], ['days', 'Số ngày'],
    ['quantity', 'Số lượng'], ['usage', 'Cách dùng'],
];

/**
 * One medicine of the prescription (BR-59-04) as one grid row, like a hospital prescription grid; the catalog
 * columns are read-only. Errors and the more-than-30-days notice go in a row below, so the columns stay narrow.
 */
export function MedicineLine({ line, index, errors, disabled, longTermAllowed, onChange, onRemove }) {
    const messagesId = useId();
    const key = (field) => `lines.${index}.${field}`;
    const counted = isCountedUnit(line);
    const update = (field) => (value) => {
        const next = { ...line, [field]: value };
        // Viên/Gói/Ống: doi lieu, lan/ngay, so ngay thi tinh lai SL = lieu x lan/ngay x so ngay; bac si van sua lai
        // duoc o SL. Don vi khac bac si tu nhap.
        if (counted && ['dosePerTime', 'timesPerDay', 'days'].includes(field)) {
            const suggested = suggestedQuantity(next);
            next.quantity = suggested == null ? '' : String(suggested);
        }
        onChange(next);
    };
    const label = (field) => `${field} – ${line.name}`;
    const messages = LINE_FIELDS
        .filter(([field]) => errors[key(field)])
        .map(([field, name]) => ({ key: field, name, text: errors[key(field)], tone: 'error' }));
    // AF-05 / EF-04: more than 30 days is explained only when it is typed, unless the days field has an error.
    if (Number(line.days) > LIMITS.daysWithoutLongTerm && !errors[key('days')]) {
        messages.push(longTermAllowed
            ? { key: 'longTerm', name: 'Số ngày', text: MSG.LONG_TERM_ALLOWED, tone: 'info' }
            : { key: 'longTerm', name: 'Số ngày', text: MSG.LONG_TERM, tone: 'warning' });
    }
    const input = (field, props) => (
        <CellInput
            label={label(props.name)}
            value={line[field]}
            onChange={update(field)}
            invalid={Boolean(errors[key(field)])}
            describedBy={messagesId}
            disabled={disabled}
            {...props}
        />
    );
    const toneClass = { error: 'text-rose-700', warning: 'text-amber-800', info: 'text-teal-800' };
    return (
        <tbody>
            <tr className="hover:bg-slate-50/60">
                <td className={`${cellClass} text-center tabular-nums text-slate-600`}>{index + 1}</td>
                <td className={cellClass}>
                    <span className="block font-medium text-slate-900">{line.name}</span>
                    {line.code && <span className="block text-xs text-slate-500">{line.code}</span>}
                </td>
                <td className={cellClass}>{[line.activeIngredient, line.strength].filter(Boolean).join(' ')}</td>
                <td className={`${cellClass} text-center`}>{line.unit}</td>
                <td className={cellClass}>{line.route}</td>
                <td className={cellClass}>{input('dosePerTime', { name: 'Liều mỗi lần', placeholder: dosePlaceholder(line, counted) })}</td>
                <td className={cellClass}>{input('timesPerDay', { name: 'Số lần/ngày', type: 'number', align: 'right' })}</td>
                <td className={cellClass}>{input('days', { name: 'Số ngày', type: 'number', align: 'right' })}</td>
                <td className={cellClass}>{input('quantity', { name: 'Số lượng', type: 'number', align: 'right' })}</td>
                <td className={cellClass}>{input('usage', { name: 'Cách dùng', placeholder: 'Uống sau ăn sáng, tối' })}</td>
                <td className={cellClass}>{input('note', { name: 'Ghi chú' })}</td>
                <td className={`${cellClass} whitespace-nowrap text-center`}>
                    {!disabled && (
                        <button type="button" onClick={onRemove} aria-label={`Xóa ${line.name}`} className="rounded p-1 text-slate-600 hover:bg-rose-50 hover:text-rose-600">
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                    )}
                </td>
            </tr>
            {messages.length > 0 && (
                <tr>
                    <td className={cellClass} />
                    <td colSpan={11} className={`${cellClass} bg-slate-50/60`}>
                        <ul id={messagesId} className="space-y-0.5 text-xs">
                            {messages.map((message) => (
                                <li key={message.key} className={toneClass[message.tone]}>
                                    <span className="font-semibold">{message.name}: </span><span>{message.text}</span>
                                </li>
                            ))}
                        </ul>
                    </td>
                </tr>
            )}
        </tbody>
    );
}
