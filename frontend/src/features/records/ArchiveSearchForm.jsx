import { Search } from 'lucide-react';
import { RETENTION_CATEGORIES } from '../clinical/useConclusionForm';

// The filter offers the same categories the Doctor picks when closing the record (BR-58-06, TT 33/2025 Phụ lục
// dòng 40), so the value sent is one the server accepts.
const RETENTION_CATEGORY_LABELS = {
  ALL: 'Tất cả loại lưu trữ',
  ...Object.fromEntries(RETENTION_CATEGORIES),
};

export function ArchiveSearchForm({ category, fromDate, handleResetFilters, handleSearchSubmit, keyword, searchKeyword, setCategory, setFromDate, setKeyword, setPage, setToDate, toDate }) {
  return (
    <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-3">
      <div className="relative flex-1 min-w-[240px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Tìm theo số lưu trữ, số BA, mã BN, tên bệnh nhân, mã lượt khám..."
          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#127e7a]"
        />
      </div>

      <div className="min-w-[180px]">
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(0);
          }}
          className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#127e7a]"
        >
          {Object.entries(RETENTION_CATEGORY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-600">
        <span className="text-slate-400">Hết hạn từ:</span>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(0);
          }}
          className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#127e7a]"
        />
        <span className="text-slate-400">đến:</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(0);
          }}
          className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#127e7a]"
        />
      </div>

      <button
        type="submit"
        className="px-4 py-2 text-xs font-bold text-white bg-[#127e7a] hover:bg-[#0e6360] rounded-xl transition-all shadow-xs cursor-pointer"
      >
        Tìm kiếm
      </button>

      {(searchKeyword || category !== 'ALL' || fromDate || toDate) && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
        >
          Xóa lọc
        </button>
      )}
    </form>
  );
}
