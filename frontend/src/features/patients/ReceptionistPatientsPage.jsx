import { useCallback, useEffect, useState } from 'react';
import { generatePath, useLocation, useNavigate } from 'react-router';
import { UserPlus, X, CheckCircle2, RefreshCw, AlertCircle, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { AccountPageHeader } from '../../components/FormParts';
import defaultPatientApi from './patientApi';
import { ROUTES } from '../../routes/routes';
import { DEFAULT_SEARCH_TYPE, SEARCH_MSG, SEARCH_TYPES, createPrefill, searchErrorMessage, validateKeyword } from './usePatientForm';
import { PatientRow } from './PatientRow';
import { PatientSearchForm } from './PatientSearchForm';

const PAGE_SIZE = 20;
// UC-35 buoc 6, AF-04: ket qua tim kiem hien toi da 50 benh nhan, khong phan trang
const SEARCH_LIMIT = 50;
const PAGE_BUTTON_CLASS =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300';

// UC-35: trang tim kiem benh nhan (tu day mo ho so, sua ho so, dang ky kham)
export default function ReceptionistPatientsPage({ patientApi = defaultPatientApi }) {
    const navigate = useNavigate();
    const location = useLocation();

    const [patients, setPatients] = useState([]);
    const [totalElements, setTotalElements] = useState(0);
    const [pageNumber, setPageNumber] = useState(0);
    const [loading, setLoading] = useState(false);
    const [searchType, setSearchType] = useState(DEFAULT_SEARCH_TYPE);
    const [keyword, setKeyword] = useState('');
    const [keywordError, setKeywordError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [lastSearch, setLastSearch] = useState(null);
    const [notice, setNotice] = useState('');

    // UC-40: mo trang dang ky kham rieng
    const openRegisterVisit = useCallback(
        (patient) => navigate(generatePath(ROUTES.RECEPTIONIST.VISIT_REGISTER, { id: patient.id })),
        [navigate]
    );

    // tai 1 trang benh nhan: khong tim thi lay het, co tim thi gui kem loai tim
    const fetchPatients = useCallback(async (search, pageToLoad = 0) => {
        setLoading(true);
        setLoadError('');
        try {
            const res = await patientApi.list({ page: search ? 0 : pageToLoad, size: search ? SEARCH_LIMIT : PAGE_SIZE, ...(search ?? {}) });
            const page = res?.data ?? res;
            const list = page?.content || (Array.isArray(page) ? page : []);
            // chi 1 ket qua van hien trong danh sach, khong tu mo ho so
            setPatients(list);
            setTotalElements(page?.totalElements ?? list.length);
            setPageNumber(pageToLoad);
            setLastSearch(search);
        } catch (err) {
            const message = searchErrorMessage(err);
            if (err?.errorResponse?.details?.keyword) {
                // EF-01: bao loi duoi o tu khoa, giu nguyen danh sach dang hien
                setKeywordError(message);
            } else {
                setLoadError(message);
            }
        } finally {
            setLoading(false);
        }
    }, [patientApi]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void fetchPatients(null);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [fetchPatients]);

    // bam Tim: kiem tra tu khoa roi tai trang dau
    const handleSearch = (event) => {
        event.preventDefault();
        const error = validateKeyword(searchType, keyword);
        setKeywordError(error);
        // EF-01: tu khoa sai thi khong tim, giu nguyen danh sach dang hien
        if (error) return;
        void fetchPatients({ type: searchType, keyword: keyword.trim() });
    };

    // xoa tu khoa, hien lai tat ca benh nhan
    const clearSearch = () => {
        setKeyword('');
        setKeywordError('');
        void fetchPatients(null);
    };

    const openPatientDetail = (patient) =>
        navigate(generatePath(ROUTES.RECEPTIONIST.PATIENT_DETAIL, { id: patient.id }));

    // mo form tao ho so, dien san tu khoa vua tim (SRS 7.1); chua tim thi form trong
    const createFromSearch = () => navigate(ROUTES.RECEPTIONIST.PATIENT_CREATE, {
        state: { prefill: lastSearch ? createPrefill(lastSearch.type, lastSearch.keyword) : {} },
    });

    const selectedType = SEARCH_TYPES.find((item) => item.value === searchType);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (location.state?.notice) {
                setNotice(location.state.notice);
            }
            if (location.state?.openVisitFor) {
                openRegisterVisit(location.state.openVisitFor);
            }
        }, 0);
        return () => window.clearTimeout(timer);
    }, [location.state, openRegisterVisit]);

    const filteredPatients = patients;
    const totalPages = Math.max(1, Math.ceil(totalElements / PAGE_SIZE));
    const firstRow = totalElements === 0 ? 0 : pageNumber * PAGE_SIZE + 1;
    const lastRow = pageNumber * PAGE_SIZE + filteredPatients.length;
    const goToPage = (target) => void fetchPatients(lastSearch, target);

    // UC-38: mo trang sua ho so
    const openEditPatient = (patient) =>
        navigate(generatePath(ROUTES.RECEPTIONIST.PATIENT_EDIT, { id: patient.id }));

    return (
        <div className="mx-auto w-full max-w-[1600px] space-y-6">
            <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <AccountPageHeader
                    onHome={() => navigate(ROUTES.RECEPTIONIST.OVERVIEW)}
                    title="Quản lý & Tiếp đón bệnh nhân"
                    description="Tìm kiếm hồ sơ bệnh nhân, đăng ký lượt khám và chuyển thu ngân thanh toán phí khám lần 1."
                    crumbs={[{ label: 'Quản lý bệnh nhân' }]}
                />

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchPatients(lastSearch)}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        Làm mới
                    </button>
                    <button
                        type="button"
                        onClick={createFromSearch}
                        className="flex items-center justify-center gap-2 rounded-xl bg-[#0F9D9A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 shadow-sm"
                    >
                        <UserPlus size={18} />
                        Tạo hồ sơ bệnh nhân mới
                    </button>
                </div>
            </header>

            {notice && (
                <div
                    role="status"
                    className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800"
                >
                    <div className="flex items-center gap-2">
                        <CheckCircle2 size={18} className="text-teal-600 shrink-0" />
                        <span>{notice}</span>
                    </div>
                    <button type="button" onClick={() => setNotice('')} className="p-1 hover:bg-teal-100 rounded-lg">
                        <X size={16} />
                    </button>
                </div>
            )}

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <PatientSearchForm
                  clearSearch={clearSearch}
                  handleSearch={handleSearch}
                  keyword={keyword}
                  keywordError={keywordError}
                  lastSearch={lastSearch}
                  loading={loading}
                  searchType={searchType}
                  selectedType={selectedType}
                  setKeyword={setKeyword}
                  setKeywordError={setKeywordError}
                  setSearchType={setSearchType}
                />
            </section>

            {loadError && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <AlertCircle size={18} className="shrink-0" />
                    <span>{loadError}</span>
                </div>
            )}

            <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                    <div>
                        <h2 className="font-bold text-slate-800">{lastSearch ? 'Kết quả tìm kiếm' : 'Danh sách bệnh nhân'}</h2>
                        <p className="mt-1 text-sm text-slate-500">Có {lastSearch ? patients.length : totalElements} bệnh nhân</p>
                    </div>
                </div>
                {lastSearch && totalElements > SEARCH_LIMIT && (
                    <p role="status" className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
                        {SEARCH_MSG.TOO_MANY}
                    </p>
                )}

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1100px] text-left">
                        <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                            <tr>
                                {['Mã BN', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'CCCD / Hộ chiếu', 'Số điện thoại', 'Lần khám gần nhất', 'Lượt khám đang mở', 'Thao tác'].map((heading) => (
                                    <th key={heading} className="whitespace-nowrap px-5 py-4 font-semibold">
                                        {heading}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                            {filteredPatients.map((patient) => {
                                const name = patient.hoten || patient.name;
                                const code = patient.mabenhnhan || patient.id;
                                const dob = patient.ngaysinh || patient.dob;
                                const gender =
                                    patient.gioitinh === 1 ? 'Nam' : patient.gioitinh === 2 ? 'Nữ' : patient.gender || '—';
                                const phone = patient.sodienthoai || patient.phone || '—';

                                return (
                                    <PatientRow
                                      key={patient.id}
                                      code={code}
                                      dob={dob}
                                      gender={gender}
                                      name={name}
                                      openEditPatient={openEditPatient}
                                      openPatientDetail={openPatientDetail}
                                      openRegisterVisit={openRegisterVisit}
                                      patient={patient}
                                      phone={phone}
                                    />
                                );
                            })}

                            {filteredPatients.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                                        {loading ? 'Đang tải danh sách bệnh nhân…' : keywordError ? (
                                            'Sửa từ khóa ở trên để tìm kiếm.'
                                        ) : (
                                            <span className="inline-flex flex-col items-center gap-3">
                                                <span>{SEARCH_MSG.NO_RESULT}</span>
                                                {lastSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={createFromSearch}
                                                        className="inline-flex items-center gap-2 rounded-xl bg-[#0F9D9A] px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                                                    >
                                                        <UserPlus size={16} />
                                                        Tạo hồ sơ bệnh nhân mới
                                                    </button>
                                                )}
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {!lastSearch && totalElements > 0 && (
                    <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm text-slate-500 sm:flex-row">
                        <span>Hiển thị {firstRow}–{lastRow} trên tổng số {totalElements} bệnh nhân</span>
                        <nav aria-label="Phân trang" className="flex items-center gap-1.5">
                            <button
                                type="button"
                                aria-label="Trang trước"
                                disabled={loading || pageNumber === 0}
                                onClick={() => goToPage(pageNumber - 1)}
                                className={PAGE_BUTTON_CLASS}
                            >
                                <ChevronsLeft size={14} />
                            </button>
                            <span className="px-2">Trang {pageNumber + 1}/{totalPages}</span>
                            <button
                                type="button"
                                aria-label="Trang sau"
                                disabled={loading || pageNumber + 1 >= totalPages}
                                onClick={() => goToPage(pageNumber + 1)}
                                className={PAGE_BUTTON_CLASS}
                            >
                                <ChevronsRight size={14} />
                            </button>
                        </nav>
                    </div>
                )}
            </section>

        </div>
    );
}
