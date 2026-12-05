import { Search, LoaderCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { TYPE_LABEL, hasOnDutyRoom, formatAmount } from './clinicalData';

const controlClass = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100';

const thClass = 'whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500';

const moneyThClass = `${thClass} text-right`;

const tdClass = 'px-3 py-2.5 align-middle';

const moneyTdClass = `${tdClass} whitespace-nowrap text-right tabular-nums`;

const PAGE_SIZE = 10;

/** Previous / page numbers / next under the service list. */
function Pagination({ page, pageCount, total, onChange }) {
    const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
    const to = Math.min(page * PAGE_SIZE, total);
    const pageButton = 'flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-full px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40';
    return (
        <nav aria-label="Phân trang dịch vụ" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Hiển thị {from} – {to} / {total}</span>
            <div className="flex items-center gap-1">
                <button type="button" aria-label="Trang trước" disabled={page === 1} onClick={() => onChange(page - 1)} className={`${pageButton} text-slate-600 hover:bg-slate-100`}>
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
                    <button
                        key={number}
                        type="button"
                        aria-label={`Trang ${number}`}
                        aria-current={number === page ? 'page' : undefined}
                        onClick={() => onChange(number)}
                        className={`${pageButton} ${number === page ? 'border border-teal-600 text-teal-700' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                        {number}
                    </button>
                ))}
                <button type="button" aria-label="Trang sau" disabled={page === pageCount} onClick={() => onChange(page + 1)} className={`${pageButton} text-slate-600 hover:bg-slate-100`}>
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
            </div>
        </nav>
    );
}

export function ServiceCatalogSection({ changeFilter, currentPage, group, groupId, groups, keyword, loading, pageCount, pageRows, rows, searchId, selectedIds, services, setGroup, setKeyword, setPage, setType, toggle, type, typeId }) {
  return (
    <section aria-labelledby="cls-catalog-title" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="cls-catalog-title" className="text-sm font-bold">Danh sách dịch vụ</h2>

        <div className="mt-4 flex flex-wrap gap-2">
            <label htmlFor={searchId} className="sr-only">Tìm dịch vụ</label>
            <span className="relative min-w-56 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                    id={searchId}
                    type="search"
                    value={keyword}
                    onChange={changeFilter(setKeyword)}
                    placeholder="Tìm theo mã hoặc tên dịch vụ"
                    className={`${controlClass} w-full pl-9`}
                />
            </span>
            <label htmlFor={typeId} className="sr-only">Loại dịch vụ</label>
            <select id={typeId} value={type} onChange={changeFilter(setType)} className={controlClass}>
                <option value="">Tất cả loại</option>
                {Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <label htmlFor={groupId} className="sr-only">Nhóm dịch vụ</label>
            <select id={groupId} value={group} onChange={changeFilter(setGroup)} className={controlClass}>
                <option value="">Tất cả nhóm</option>
                {groups.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
        </div>

        {!loading && (
            <p aria-live="polite" data-testid="cls-count" className="pt-4 pb-1 text-xs text-slate-500">
                Hiển thị <strong className="text-slate-700">{rows.length}</strong>
                {rows.length !== services.length && <> / {services.length}</>} dịch vụ
                {selectedIds.length > 0 && <> · Đã chọn <strong className="text-teal-700">{selectedIds.length}</strong></>}
            </p>
        )}

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[640px] text-xs">
                <thead className="bg-slate-50">
                    <tr>
                        <th scope="col" className={`${thClass} w-14 text-center`}>Chọn</th>
                        <th scope="col" className={thClass}>Mã dịch vụ</th>
                        <th scope="col" className={thClass}>Tên dịch vụ</th>
                        <th scope="col" className={thClass}>Nhóm</th>
                        <th scope="col" className={moneyThClass}>Giá viện phí</th>
                        <th scope="col" className={moneyThClass}>Giá BHYT</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {loading && (
                        <tr><td colSpan={6} className="p-6 text-center text-slate-500"><LoaderCircle aria-hidden="true" className="mr-2 inline h-4 w-4 animate-spin" />Đang tải danh mục dịch vụ…</td></tr>
                    )}
                    {!loading && rows.length === 0 && (
                        <tr><td colSpan={6} className="p-6 text-center text-slate-500">Không có dịch vụ phù hợp.</td></tr>
                    )}
                    {!loading && pageRows.map((service) => {
                        const checked = selectedIds.includes(service.id);
                        const available = hasOnDutyRoom(service);
                        return (
                            <tr
                                key={service.id}
                                className={
                                    !available
                                        ? 'bg-slate-50/70 text-slate-400 opacity-60'
                                        : checked
                                            ? 'bg-teal-50/60'
                                            : 'hover:bg-slate-50'
                                }
                                title={!available ? 'Phòng thực hiện hiện chưa có ca trực' : undefined}
                            >
                                <td className={`${tdClass} text-center`}>
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!available}
                                        onChange={() => toggle(service.id)}
                                        aria-label={`Chọn ${service.name}`}
                                        title={!available ? 'Phòng thực hiện hiện chưa có ca trực' : undefined}
                                        className="h-4 w-4 cursor-pointer accent-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
                                    />
                                </td>
                                <td className={`${tdClass} whitespace-nowrap font-mono text-[11px] ${available ? 'text-slate-600' : 'text-slate-400'}`}>{service.code}</td>
                                <td className={`${tdClass} font-medium ${available ? 'text-slate-800' : 'text-slate-500'}`}>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span>{service.name}</span>
                                        {!available && (
                                            <span
                                                className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700"
                                                title="Phòng thực hiện hiện chưa có ca trực"
                                            >
                                                Chưa có ca trực
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className={`${tdClass} ${available ? 'text-slate-600' : 'text-slate-400'}`}>{service.serviceGroupName || '—'}</td>
                                <td className={moneyTdClass}>{formatAmount(service.clinicPrice)}</td>
                                <td className={moneyTdClass}>
                                    {service.insurancePrice == null
                                        ? <span className="text-slate-400">Không thuộc BHYT</span>
                                        : formatAmount(service.insurancePrice)}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
        {!loading && rows.length > 0 && (
            <Pagination page={currentPage} pageCount={pageCount} total={rows.length} onChange={setPage} />
        )}
        <p className="mt-2 text-[11px] text-slate-400">Đơn vị: đồng</p>
    </section>
  );
}
