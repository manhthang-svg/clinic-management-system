import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { getVietnamTodayStr, isShiftPast } from '../../utils/vietnamTimeUtils';
import { departmentApi } from '../departments/departmentApi';
import { createAccountApi } from '../accounts/accountApi';
import { apiClient } from '../../apis/session';
import { dutyScheduleApi } from './dutyScheduleApi';
import { toast } from 'sonner';
import { describeApiError } from '../../utils/describeApiError';

/**
 * Tiện ích xác định ngày Thứ 2 đầu tuần của một mốc ngày bất kỳ.
 * Hỗ trợ nhận diện chuỗi ngày chuẩn ISO ("YYYY-MM-DD") hoặc đối tượng Date.
 * 
 * @param {string | Date} d Mốc ngày cần tính toán
 * @returns {Date} Đối tượng Date đại diện cho ngày Thứ 2 lúc 00:00:00
 */
function getMondayOfDate(d) {
  let date;
  if (typeof d === 'string' && d.includes('-')) {
    const [y, m, day] = d.split('-').map(Number);
    date = new Date(y, m - 1, day);
  } else {
    date = new Date(d);
  }
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(date.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/**
 * Tiện ích chuyển đổi đối tượng Date sang chuỗi định dạng chuẩn ISO 'YYYY-MM-DD'.
 *
 * @param {Date} date Đối tượng ngày
 * @returns {string} Chuỗi ngày dạng 'YYYY-MM-DD'
 */
function formatDateISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function useScheduleManagement({ currentAdmin, currentUser, readOnly }) {
  const effectiveUser = currentAdmin || currentUser;
  const isAdmin = !readOnly && effectiveUser?.role === 'ADMIN';

  // Current Week Monday (theo chuẩn múi giờ Việt Nam)
  const [currentMonday, setCurrentMonday] = useState(() => getMondayOfDate(getVietnamTodayStr()));

  // Bộ lọc Ca làm việc: 'ALL' (Tất cả ca) | 'MORNING' (Ca Sáng) | 'AFTERNOON' (Ca Chiều)
  const [shiftFilter, setShiftFilter] = useState('ALL');

  // Cấu hình khung giờ ca trực của tuần (Sáng 00:00 - 11:59, Chiều 12:00 - 23:59)
  const [shiftConfig, setShiftConfig] = useState({
    morningStartTime: '08:00',
    morningEndTime: '11:30',
    afternoonStartTime: '13:00',
    afternoonEndTime: '17:30',
  });
  const [shiftConfigModalOpen, setShiftConfigModalOpen] = useState(false);

  // Schedules state
  const [scheduleItems, setScheduleItems] = useState([]);
  const [loadedWeek, setLoadedWeek] = useState(null);
  const latestFetch = useRef(0);
  const [loading, setLoading] = useState(true);
  const [metadataLoading, setMetadataLoading] = useState(true);

  // Available staff & rooms (tải thật từ API, không dùng mock)
  const [staffList, setStaffList] = useState([]);
  const [roomList, setRoomList] = useState([]);

  // Modal states (Admin CRUD)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [modalDefaultDate, setModalDefaultDate] = useState(null);

  // Delete confirm state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  // Copy previous week state
  const [copying, setCopying] = useState(false);
  const [copyConfirmOpen, setCopyConfirmOpen] = useState(false);

  // Calculate 7 days of the week
  const days = useMemo(() => {
    const dayLabels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];
    return [0, 1, 2, 3, 4, 5, 6].map(offset => {
      const d = new Date(currentMonday);
      d.setDate(d.getDate() + offset);
      const dateStr = formatDateISO(d);
      const dayNum = String(d.getDate()).padStart(2, '0');
      const m = String(d.getMonth() + 1).padStart(2, '0');
      return {
        date: d,
        dateStr,
        label: dayLabels[offset],
        displayDate: `${dayNum}/${m}`,
      };
    });
  }, [currentMonday]);

  const startDateStr = days[0].dateStr;
  const endDateStr = days[6].dateStr;

  // =========================================================================
  // METADATA LOADING (PHÒNG BAN & NHÂN VIÊN)
  // =========================================================================
  /**
   * Tải dữ liệu metadata danh mục Khoa/Phòng và danh sách Bác sĩ / Kỹ thuật viên.
   * - Hỗ trợ tất cả role xem lịch trực (phòng ban được hiển thị cho mọi người dùng).
   * - Phân quyền Admin: Chỉ Admin mới tải toàn bộ tài khoản để phục vụ phân công ca trực trong modal.
   * - Tự động duyệt hết các trang API của `accountApi.list({ page, size: 50 })`.
   * - Lọc nhân viên có vai trò DOCTOR hoặc TECHNICIAN ở trạng thái ACTIVE (không lấy tài khoản bị khóa).
   * - Tự động liên kết nhân viên với phòng khám cố định (theo roomId, roomCode, roomName hoặc headPerson).
   */
  useEffect(() => {
    let isMounted = true;
    async function loadMetadata() {
      try {
        // Tải danh mục khoa/phòng thật và gán roomList ngay lập tức mà không phải chờ duyệt hết danh sách tài khoản
        const deptRes = await departmentApi.getAllItems().catch((err) => {
          console.warn('Không thể tải danh mục khoa phòng qua departmentApi:', err);
          return [];
        });

        const rawRooms = (deptRes?.data || deptRes || []).filter((it) => it.unitType === 'ROOM');

        if (isMounted) {
          setRoomList(rawRooms);
          setMetadataLoading(false);
        }

        // Tải tài khoản nhân viên (chỉ Admin mới tải để gán phân công trong modal)
        if (isAdmin && isMounted) {
          try {
            const accountApi = createAccountApi(apiClient);
            const allAccounts = [];
            for (let page = 0; ; page += 1) {
              const accRes = await accountApi.list({ page, size: 50 });
              const items = accRes?.content || accRes?.data?.content || accRes?.items || [];
              allAccounts.push(...items);
              const totalPages = accRes?.page?.totalPages ?? accRes?.data?.page?.totalPages ?? 1;
              if (page + 1 >= totalPages || items.length === 0) break;
            }

            if (!isMounted) return;

            // Lọc nhân viên có vai trò DOCTOR hoặc TECHNICIAN và tài khoản đang hoạt động (không lấy tài khoản bị khóa)
            const filteredAccounts = allAccounts.filter(
              (a) => (a.role === 'DOCTOR' || a.role === 'TECHNICIAN') && (a.status === 'ACTIVE' || !a.status)
            );
            const dutyStaff = filteredAccounts.map((a) => {
              const matchedRoom = rawRooms.find((r) => {
                if (a.roomId && r.id && String(a.roomId).toLowerCase() === String(r.id).toLowerCase()) return true;
                if (a.roomCode && r.code && a.roomCode.trim().toUpperCase() === r.code.trim().toUpperCase()) return true;
                if (a.roomName && r.name && a.roomName.trim().toLowerCase() === r.name.trim().toLowerCase()) return true;
                if (!a.roomId && r.headPerson && typeof r.headPerson === 'string' && a.fullName) {
                  const staffNames = r.headPerson.split(',').map((sn) => sn.trim().toLowerCase());
                  if (staffNames.some((sn) => sn === a.fullName.trim().toLowerCase())) {
                    return true;
                  }
                }
                return false;
              });
              const titlePrefix = a.academicTitle ? `${a.academicTitle.trim()} ` : '';
              const individualFullName = `${titlePrefix}${a.fullName || a.name || a.username || ''}`.trim();
              return {
                id: a.id,
                fullName: individualFullName,
                role: a.role,
                username: a.username,
                roomId: a.roomId || matchedRoom?.id || null,
                roomCode: a.roomCode || matchedRoom?.code || matchedRoom?.roomCode || null,
                roomName: a.roomName || matchedRoom?.name || matchedRoom?.roomName || null,
                departmentName: a.departmentName || matchedRoom?.departmentName || null,
              };
            });

            setStaffList(dutyStaff);
          } catch (err) {
            console.warn('Không thể tải danh sách tài khoản (chỉ admin):', err);
          }
        }
      } catch (e) {
        console.warn('Lỗi xử lý metadata phòng ban:', e);
        if (isMounted) {
          setMetadataLoading(false);
        }
      }
    }
    void loadMetadata();
    return () => { isMounted = false; };
  }, [isAdmin]);

  // =========================================================================
  // LẤY DỮ LIỆU LỊCH TRỰC TUẦN (DATA FETCHING)
  // =========================================================================
  /**
   * Tải danh sách phân công lịch trực trong tuần (từ Thứ 2 đến Chủ Nhật) và cấu hình ca trực.
   * 
   * @param {boolean} isSilent 
   *        - false: Bật trạng thái loading toàn trang (thường dùng khi chuyển tuần hoặc lần đầu vào trang).
   *        - true: Chế độ ngầm (silent mode) không bật loading skeleton, giúp cập nhật dữ liệu nền
   *                sau khi thêm/sửa/xóa mà không làm giật lag hay chớp nháy giao diện.
   */
  const fetchSchedules = useCallback(async (isSilent = false) => {
    const requestId = ++latestFetch.current;
    if (!isSilent) {
      setLoading(true);
    }
    try {
      const res = await dutyScheduleApi.getWeeklySchedule(startDateStr, endDateStr);
      if (requestId !== latestFetch.current) return;
      if (!Array.isArray(res?.items)) throw new Error('Dữ liệu lịch tuần không hợp lệ');
      setLoadedWeek(startDateStr);
      setScheduleItems(res.items);
      if (res?.shiftConfig) {
        setShiftConfig(res.shiftConfig);
      }
    } catch (e) {
      if (requestId !== latestFetch.current) return;
      setLoadedWeek(null);
      console.error('Failed to load duty schedules:', e);
      toast.error(describeApiError(e, 'Không thể tải lịch trực tuần này'));
    } finally {
      if (requestId === latestFetch.current) setLoading(false);
    }
  }, [startDateStr, endDateStr]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSchedules(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSchedules]);

  // =========================================================================
  // ĐIỀU HƯỚNG TUẦN (WEEK NAVIGATION)
  // =========================================================================
  /**
   * Lùi về tuần trước (-7 ngày tính từ Thứ 2 hiện tại).
   */
  const handlePrevWeek = () => {
    const prev = new Date(currentMonday);
    prev.setDate(prev.getDate() - 7);
    setCurrentMonday(prev);
  };

  /**
   * Tiến tới tuần sau (+7 ngày tính từ Thứ 2 hiện tại).
   */
  const handleNextWeek = () => {
    const next = new Date(currentMonday);
    next.setDate(next.getDate() + 7);
    setCurrentMonday(next);
  };

  /**
   * Nhảy về tuần hiện tại (chứa ngày hôm nay theo múi giờ Việt Nam).
   */
  const handleCurrentWeek = () => {
    setCurrentMonday(getMondayOfDate(getVietnamTodayStr()));
  };

  const todayStr = getVietnamTodayStr();

  // =========================================================================
  // XỬ LÝ PHÂN CÔNG & XEM CHI TIẾT CA TRỰC (CRUD MODALS)
  // =========================================================================
  /**
   * Mở modal thêm phân công ca trực mới tại một ô cụ thể (Phòng khám, Ngày trực, Ca trực).
   * 
   * Quy trình nghiệp vụ:
   * 1. Kiểm tra ca quá khứ: Nếu ca đã kết thúc hoặc rơi vào ngày quá khứ -> chặn và cảnh báo toast.
   * 2. Kiểm tra trạng thái phòng: Nếu phòng khám tạm ngưng hoạt động (INACTIVE) -> chặn phân công.
   * 3. Phân quyền:
   *    - Nhân viên thường (readOnly / non-Admin): Chỉ mở modal ở chế độ xem chi tiết.
   *    - Admin: Tiến hành phân loại phòng để chuẩn bị danh sách nhân sự phù hợp:
   *      + Phòng Khám bệnh -> Yêu cầu vai trò Bác sĩ (DOCTOR).
   *      + Phòng Cận lâm sàng / CDHA / Xét nghiệm -> Yêu cầu vai trò Kỹ thuật viên (TECHNICIAN).
   *    - Lọc nghiêm ngặt nhân sự: Chỉ nhân sự được chỉ định vào đúng phòng này (hoặc phụ trách phòng này)
   *      mới xuất hiện trong danh sách lựa chọn.
   * 
   * @param {string | number} roomId ID phòng khám cần phân công
   * @param {string} dateStr Ngày trực dạng YYYY-MM-DD
   * @param {'MORNING' | 'AFTERNOON'} shift Ca trực (Sáng hoặc Chiều)
   */
  const handleOpenAddForSlot = (roomId, dateStr, shift) => {
    if (isShiftPast(dateStr, shift, shiftConfig)) {
      toast.error('Ca trực trong quá khứ chưa phân công không thể thao tác');
      return;
    }

    const targetRoom = roomList.find((r) => String(r.id).toLowerCase() === String(roomId).toLowerCase());
    const isTargetRoomInactive =
      targetRoom?.status === 'INACTIVE' ||
      targetRoom?.status === 'inactive' ||
      targetRoom?.isActive === false;

    if (isTargetRoomInactive) {
      toast.error('Phòng khám đang tạm ngừng hoạt động, không thể phân công ca trực');
      return;
    }

    if (!isAdmin) {
      // Role khác chỉ được phép xem chi tiết ca trực ô này (nếu chưa trong quá khứ)
      setEditingItem({
        id: null,
        workDate: dateStr,
        shift,
        roomId,
        roomName: targetRoom?.name || targetRoom?.roomName || '',
        roomCode: targetRoom?.code || targetRoom?.roomCode || '',
        staffAccountId: '',
        notes: '',
      });
      setModalDefaultDate(dateStr);
      setModalOpen(true);
      return;
    }

    const busyAccountIds = new Set(
      scheduleItems
        .filter((s) => s.workDate === dateStr && s.shift === shift)
        .map((s) => s.staffAccountId)
    );

    const roomCode = (targetRoom?.code || targetRoom?.roomCode || '').toUpperCase();
    const deptName = (targetRoom?.departmentName || '').toLowerCase();
    const roomType = (targetRoom?.type || '').toUpperCase();

    const isParaclinical =
      roomType === 'PARACLINICAL' ||
      deptName.includes('hình ảnh') ||
      deptName.includes('chẩn đoán') ||
      deptName.includes('xét nghiệm') ||
      deptName.includes('cận lâm sàng') ||
      roomCode.startsWith('CDHA') ||
      roomCode.startsWith('XN') ||
      roomCode.startsWith('CLS');

    const requiredRole = isParaclinical ? 'TECHNICIAN' : 'DOCTOR';

    const targetRoomId = roomId ? String(roomId).toLowerCase() : '';
    const staffOfRoom = staffList.filter((s) => {
      if (s.role !== requiredRole) return false;
      const sRoomId = s.roomId ? String(s.roomId).toLowerCase() : '';
      const sCode = (s.roomCode || '').trim().toUpperCase();
      const sName = (s.roomName || '').trim().toLowerCase();
      // Ràng buộc nghiêm ngặt: 1 Bác sĩ / KTV chỉ thuộc về 1 phòng.
      // Nếu nhân viên đã có roomId và roomId đó khác targetRoomId -> tuyệt đối không gán vào phòng này
      if (sRoomId && targetRoomId && sRoomId !== targetRoomId) {
        return false;
      }
      const matchesRoomId = Boolean(sRoomId && targetRoomId && sRoomId === targetRoomId);
      const matchesCode = Boolean(roomCode && sCode && sCode === roomCode);
      const matchesName = Boolean(targetRoom?.name && sName && sName === targetRoom.name.trim().toLowerCase());
      let matchesHeadPerson = false;
      if (!sRoomId && targetRoom?.headPerson && typeof targetRoom.headPerson === 'string' && s.fullName) {
        const names = targetRoom.headPerson.split(',').map((sn) => sn.trim().toLowerCase());
        matchesHeadPerson = names.some((sn) => sn === s.fullName.trim().toLowerCase());
      }
      return matchesRoomId || matchesCode || matchesName || matchesHeadPerson;
    });
    setEditingItem({
      id: null,
      workDate: dateStr,
      shift,
      roomId,
      roomName: targetRoom?.name || targetRoom?.roomName || '',
      roomCode: targetRoom?.code || targetRoom?.roomCode || '',
      staffAccountId: '',
      notes: '',
    });
    setModalDefaultDate(dateStr);
    setModalOpen(true);
  };

  /**
   * Mở modal chỉnh sửa ca trực (Admin) hoặc xem chi tiết ca trực đã phân công (Role khác).
   * 
   * @param {Object} item Thông tin ca trực được click từ ma trận lịch
   */
  const handleOpenEdit = (item) => {
    setEditingItem({
      ...item,
      roomId: item.roomId || '',
    });
    setModalDefaultDate(item.workDate);
    setModalOpen(true);
  };

  /**
   * Lưu phân công ca trực (Thêm mới hoặc Cập nhật ca trực đã có).
   * 
   * Quy trình:
   * 1. Kiểm tra quyền Admin và đảm bảo ca trực không phải ca đã qua giờ/kết thúc.
   * 2. Gọi API `dutyScheduleApi.saveDuty(formData)`.
   * 3. Thực hiện Optimistic Update: Cập nhật ngay bản ghi vừa lưu vào mảng `scheduleItems` trên giao diện
   *    giúp người dùng thấy kết quả ngay tức khắc không có độ trễ.
   * 4. Gọi `fetchSchedules(true)` chạy ngầm (silent) để đồng bộ hoàn chỉnh dữ liệu từ máy chủ.
   * 5. Tự động xử lý lỗi nghiệp vụ BR-113: Nếu phòng khám đang có bệnh nhân chờ hoặc khám dở,
   *    backend từ chối và hiển thị thông báo lỗi rõ ràng qua `describeApiError`.
   * 
   * @param {Object} formData Dữ liệu ca trực từ DutyScheduleModal (id, workDate, shift, roomId, staffAccountId, notes)
   */
  const handleSaveDuty = async (formData) => {
    if (!isAdmin) return;
    if (isShiftPast(formData.workDate, formData.shift, shiftConfig)) {
      toast.error('Không thể phân công hoặc chỉnh sửa ca trực đã kết thúc hoặc trong quá khứ');
      return;
    }
    try {
      const savedRes = await dutyScheduleApi.saveDuty(formData);
      toast.success(formData.id ? 'Đã cập nhật ca trực thành công' : 'Đã phân công ca trực thành công');
      setModalOpen(false);
      setEditingItem(null);

      // Optimistic update of local state to immediately show changes without screen flash
      if (savedRes && savedRes.id) {
        setScheduleItems((prev) => {
          const index = prev.findIndex((it) => it.id === savedRes.id);
          if (index >= 0) {
            const next = [...prev];
            next[index] = savedRes;
            return next;
          }
          return [...prev, savedRes];
        });
      }

      // Silent background sync
      void fetchSchedules(true);
    } catch (e) {
      console.error('Lỗi lưu lịch trực:', e);
      toast.error(describeApiError(e, 'Không thể lưu ca trực'));
    }
  };

  // =========================================================================
  // XỬ LÝ XOÁ CA TRỰC (DELETE HANDLERS - ADMIN ONLY)
  // =========================================================================
  /**
   * Bước 1: Kiểm tra hợp lệ và mở hộp thoại xác nhận xoá ca trực.
   * - Chặn ngay nếu ca trực đã qua giờ hoặc nằm trong quá khứ.
   * 
   * @param {Object} item Ca trực cần xoá
   */
  const handleConfirmDelete = (item) => {
    if (!isAdmin) return;
    if (isShiftPast(item.workDate, item.shift, shiftConfig)) {
      toast.error('Không thể xoá ca trực đã kết thúc hoặc trong quá khứ');
      return;
    }
    setItemToDelete(item);
    setDeleteConfirmOpen(false); // reset if needed
    setDeleteConfirmOpen(true);
  };

  /**
   * Bước 2: Thực thi lệnh xoá ca trực trên Backend sau khi người dùng xác nhận.
   * - Áp dụng cơ chế Optimistic UI: Tạm thời loại bỏ item khỏi danh sách hiển thị trên client.
   * - Gọi API `dutyScheduleApi.deleteDuty(targetId)`.
   * - Nếu thành công: Hiển thị toast thành công và gọi đồng bộ ngầm `fetchSchedules(true)`.
   * - Nếu thất bại (VD: vi phạm BR-113 do phòng đang có bệnh nhân chờ/khám dở):
   *   Hiển thị thông báo lỗi chi tiết và gọi `fetchSchedules(true)` để khôi phục lại ca trực trên UI.
   */
  const executeDeleteDuty = async () => {
    if (!isAdmin || !itemToDelete) return;
    if (isShiftPast(itemToDelete.workDate, itemToDelete.shift, shiftConfig)) {
      toast.error('Không thể xoá ca trực đã kết thúc hoặc trong quá khứ');
      setDeleteConfirmOpen(false);
      setItemToDelete(null);
      return;
    }
    const targetId = itemToDelete.id;
    try {
      // Optimistically remove from state immediately
      setScheduleItems((prev) => prev.filter((it) => it.id !== targetId));
      setDeleteConfirmOpen(false);
      setItemToDelete(null);

      await dutyScheduleApi.deleteDuty(targetId);
      toast.success('Đã xoá ca trực thành công');

      // Silent background sync
      void fetchSchedules(true);
    } catch (e) {
      console.error('Lỗi xoá ca trực:', e);
      toast.error(describeApiError(e, 'Không thể xoá ca trực'));
      // Re-fetch to restore state if delete failed
      void fetchSchedules(true);
    }
  };

  // =========================================================================
  // SAO CHÉP LỊCH TRỰC TỪ TUẦN TRƯỚC (COPY PREVIOUS WEEK - ADMIN ONLY)
  // =========================================================================
  const prevMondayDate = useMemo(() => {
    const d = new Date(currentMonday);
    d.setDate(d.getDate() - 7);
    return d;
  }, [currentMonday]);

  const prevSundayDate = useMemo(() => {
    const d = new Date(prevMondayDate);
    d.setDate(d.getDate() + 6);
    return d;
  }, [prevMondayDate]);

  const prevWeekDisplayStr = useMemo(() => {
    const d1 = String(prevMondayDate.getDate()).padStart(2, '0');
    const m1 = String(prevMondayDate.getMonth() + 1).padStart(2, '0');
    const d2 = String(prevSundayDate.getDate()).padStart(2, '0');
    const m2 = String(prevSundayDate.getMonth() + 1).padStart(2, '0');
    return `${d1}/${m1} - ${d2}/${m2}`;
  }, [prevMondayDate, prevSundayDate]);

  let copyDisabledReason = '';
  if (startDateStr <= todayStr) {
    copyDisabledReason = 'Chỉ có thể sao chép vào tuần tương lai';
  } else if (loading || loadedWeek !== startDateStr) {
    copyDisabledReason = 'Cần tải lịch tuần này trước khi sao chép';
  } else if (scheduleItems.length > 0) {
    copyDisabledReason = 'Tuần này đã có lịch trực';
  }

  const handleRequestCopy = () => {
    if (isAdmin && !copyDisabledReason && !copying) setCopyConfirmOpen(true);
  };

  const executeCopyPreviousWeek = async () => {
    setCopyConfirmOpen(false);
    if (!isAdmin || copyDisabledReason || copying) return;
    setCopying(true);
    try {
      const result = await dutyScheduleApi.batchSaveWeeklySchedule({ startDate: startDateStr, endDate: endDateStr });
      // A fetch started before the copy may still contain the empty week.
      latestFetch.current += 1;
      setLoading(false);
      setScheduleItems(result.items);
      toast.success(`Đã sao chép ${result.items.length} ca trực vào tuần đã chọn`);
    } catch (e) {
      toast.error(describeApiError(e, 'Không thể sao chép lịch trực'));
      void fetchSchedules(true);
    } finally {
      setCopying(false);
    }
  };

  // =========================================================================
  // CẤU HÌNH KHUNG GIỜ CA TRỰC (SHIFT CONFIG - ADMIN ONLY)
  // =========================================================================
  /**
   * Lưu cấu hình khung giờ làm việc ca sáng và ca chiều trong tuần.
   * 
   * @param {Object} newConfig Cấu hình mới gồm { morningStartTime, morningEndTime, afternoonStartTime, afternoonEndTime }
   */
  const handleSaveShiftConfig = async (newConfig) => {
    try {
      const updated = await dutyScheduleApi.updateShiftConfig(newConfig);
      if (updated) {
        setShiftConfig(updated);
      }
      toast.success('Đã cập nhật khung giờ ca trực cho tuần thành công');
      void fetchSchedules(true);
    } catch (e) {
      console.error('Lỗi cập nhật khung giờ ca trực:', e);
      toast.error(describeApiError(e, 'Không thể cập nhật khung giờ ca trực'));
      throw e;
    }
  };

  return {
    copyDisabledReason,
    copyConfirmOpen,
    copying,
    days,
    deleteConfirmOpen,
    editingItem,
    endDateStr,
    executeCopyPreviousWeek,
    executeDeleteDuty,
    handleConfirmDelete,
    handleCurrentWeek,
    handleNextWeek,
    handleOpenAddForSlot,
    handleOpenEdit,
    handlePrevWeek,
    handleRequestCopy,
    handleSaveDuty,
    handleSaveShiftConfig,
    isAdmin,
    itemToDelete,
    loading,
    metadataLoading,
    modalDefaultDate,
    modalOpen,
    prevWeekDisplayStr,
    roomList,
    scheduleItems,
    setCopyConfirmOpen,
    setDeleteConfirmOpen,
    setEditingItem,
    setItemToDelete,
    setModalOpen,
    setShiftConfigModalOpen,
    setShiftFilter,
    shiftConfig,
    shiftConfigModalOpen,
    shiftFilter,
    staffList,
    startDateStr,
    todayStr,
  };
}
