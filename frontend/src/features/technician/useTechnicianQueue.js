import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import technicianApi from './technicianApi';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { isServiceCheckedIn, serviceForAction, groupStatusOf, performErrorMessage, PERFORM_MESSAGES } from './technicianData';

/**
 * Hàm tiện ích gom nhóm và thống kê số liệu hàng đợi của phòng CLS:
 * - Loại bỏ các chỉ định chưa thanh toán (PENDING_PAYMENT) hoặc đã hủy (CANCELLED).
 * - Nhóm các dịch vụ theo ca khám/bệnh nhân (orderId/patientId).
 * - Tính toán số lượng: Tổng bệnh nhân, tổng dịch vụ, ca chờ tiếp nhận (chưa check-in),
 *   ca đang ở hàng đợi vào phòng, ca ưu tiên và ca bị bỏ qua (vắng mặt).
 */
function summarizeQueueItems(rawItems) {
  const paidOrders = (rawItems || []).filter(
    (item) => item.status !== 'PENDING_PAYMENT' && item.status !== 'CANCELLED'
  );
  const groups = new Map();
  for (const item of paidOrders) {
    const groupKey = item.orderId || item.patientId || item.id;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, { priority: item.priority, roomServices: [item] });
    } else {
      const existing = groups.get(groupKey);
      existing.roomServices.push(item);
      if (item.priority === 'PRIORITY') existing.priority = 'PRIORITY';
    }
  }
  let activeQueueCount = 0;
  let unconfirmed = 0;
  let priority = 0;
  let skipped = 0;
  for (const g of groups.values()) {
    const status = groupStatusOf(g.roomServices);
    const isSkipped = status === 'SKIPPED' || g.roomServices.some((s) => Boolean(s.isSkipped) || s.status === 'SKIPPED');
    const isCheckedIn = g.roomServices.some(isServiceCheckedIn);
    if (g.priority === 'PRIORITY' && status !== 'CANCELLED') priority++;
    if (isSkipped) {
      skipped++;
    } else if (!isCheckedIn) {
      unconfirmed++;
    } else if (status !== 'PENDING_RESULT' && status !== 'COMPLETED') {
      activeQueueCount++;
    }
  }
  return {
    totalPatients: groups.size,
    totalServices: paidOrders.length,
    activeQueueCount,
    priority,
    skipped,
    unconfirmed,
  };
}

/**
 * Xóa dấu tiếng Việt và chuyển thường để tìm kiếm không phân biệt hoa/thường và dấu
 */
function removeDiacritics(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function useTechnicianQueue() {
  // 1. Quản lý danh sách phòng máy thực tế từ backend (tối ưu hóa: đọc cache phòng & activeRoom để load song song)
  const [rooms, setRooms] = useState(() => (typeof technicianApi.getCachedRooms === 'function' ? technicianApi.getCachedRooms() : []) || []);
  const [currentRoomId, setCurrentRoomId] = useState(() => (typeof technicianApi.getActiveRoomId === 'function' ? technicianApi.getActiveRoomId() : ''));
  const [roomsLoading, setRoomsLoading] = useState(() => !(technicianApi.getCachedRooms?.()?.length));

  // 2. Dữ liệu hàng đợi và thống kê từ backend
  const [queueData, setQueueData] = useState({
    stats: null,
    items: [],
    canManage: null,
    hasOwnWork: false,
  });
  const [queueLoading, setQueueLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Quản lý 3 Tab: 'waiting_unconfirmed' (Chờ tiếp nhận), 'active_queue' (Hàng đợi vào phòng) & 'skipped' (Đã bỏ qua)
  const [activeTab, setActiveTab] = useState('waiting_unconfirmed');
  const tabInitializedRef = useRef(false);

  // 3. Toolbar & Filters states
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [doctorRoomFilter, setDoctorRoomFilter] = useState('ALL');
  const [doctorRoomsList, setDoctorRoomsList] = useState([]);

  // Bộ lọc & phân trang dành riêng cho Tab 3 (Đã bỏ qua)
  const [skippedInsuranceFilter, setSkippedInsuranceFilter] = useState('ALL');
  const [skippedPage, setSkippedPage] = useState(1);
  const [skippedPageSize, setSkippedPageSize] = useState(10);

  // 4. Drawer & Modal states
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [detailLoadingId, setDetailLoadingId] = useState(null);
  const detailRequestRef = useRef(null);
  const [ticketModalData, setTicketModalData] = useState(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [reacceptModalOpen, setReacceptModalOpen] = useState(false);
  const [orderToReaccept, setOrderToReaccept] = useState(null);
  const [orderToReturn, setOrderToReturn] = useState(null);
  const navigate = useNavigate();

  // Debounce tìm kiếm (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Tải danh sách phòng máy khi khởi tạo
  useEffect(() => {
    let mounted = true;
    const fetchRooms = async () => {
      try {
        if (!technicianApi.getCachedRooms?.()?.length) {
          setRoomsLoading(true);
        }
        const roomList = await technicianApi.getRooms();
        if (mounted) {
          const validRooms = Array.isArray(roomList) ? roomList : [];
          setRooms(validRooms);
          if (validRooms.length > 0) {
            const assignedRoom = validRooms.find((r) => r.isAssigned) || validRooms.find((r) => r.hasOwnWork);
            const defaultRoom = assignedRoom || validRooms[0];
            setCurrentRoomId(defaultRoom.id);
            technicianApi.setActiveRoomId?.(defaultRoom.id);
          } else {
            setCurrentRoomId('');
            technicianApi.setActiveRoomId?.('');
          }
        }
      } catch (err) {
        if (mounted) {
          toast.error(err?.message || 'Không thể tải danh sách phòng máy cận lâm sàng.');
        }
      } finally {
        if (mounted) setRoomsLoading(false);
      }
    };

    fetchRooms();
    return () => {
      mounted = false;
    };
  }, []);

  // Lấy thông tin chi tiết phòng máy hiện tại
  const currentRoom = useMemo(() => {
    return rooms.find((r) => r.id === currentRoomId) || rooms[0] || null;
  }, [rooms, currentRoomId]);

  // Ref theo dõi cờ in-flight tránh gọi chồng chéo khi mạng trễ
  const inFlightRef = useRef(null);
  const queueSearch = activeTab === 'skipped' ? undefined : debouncedSearch;
  const queueStatus = activeTab === 'active_queue' ? statusFilter : 'ALL';
  const isQueueFiltered = Boolean(queueSearch) || queueStatus !== 'ALL' || doctorRoomFilter !== 'ALL';
  const [frozenRoomStats, setFrozenRoomStats] = useState(null);

  /**
   * Hàm gọi API tải danh sách hàng đợi của phòng máy hiện tại (loadQueue):
   * - Hỗ trợ cờ silent (tải ngầm không bật spinner toàn trang) và abort signal khi đổi phòng.
   * - Quản lý ref inFlight tránh gửi request trùng lặp khi mạng chập chờn hoặc đang polling.
   * - Đồng bộ 4 chỉ số thống kê KPI cố định (frozenRoomStats) khi chưa áp dụng bộ lọc tìm kiếm.
   * - Tự động trích xuất danh sách phòng bác sĩ chỉ định để điền vào dropdown lọc.
   */
  const loadQueue = useCallback(
    async (roomId, options = {}) => {
      if (!roomId) return;
      const { signal, silent = false, poll = false } = options;
      if (poll && inFlightRef.current) return;
      const request = {};
      inFlightRef.current = request;
      if (!silent) {
        Promise.resolve().then(() => setQueueLoading(true));
      }
      try {
        const response = await technicianApi.getQueue(
          {
            roomId,
            search: queueSearch,
            status: queueStatus,
            doctorRoom: doctorRoomFilter,
            summary: true,
          },
          signal
        );

        if (signal?.aborted || inFlightRef.current !== request) return;
        const items = Array.isArray(response?.items) ? response.items : [];
        const stats = response?.stats || { total: 0, waiting: 0, priority: 0, skipped: 0 };
        const canManage = typeof response?.canManage === 'boolean' ? response.canManage : false;

        const hasOwnWork = response?.hasOwnWork ?? items.some((item) => item.canComplete || item.canManageOrder);
        setQueueData({ stats, items, canManage, hasOwnWork });
        if (!isQueueFiltered) {
          setFrozenRoomStats({ roomId, stats: summarizeQueueItems(items) });
        }

        // Khởi tạo tab linh hoạt khi mới tải dữ liệu: nếu không có ca chưa đến nhưng có ca trong active queue thì mở active queue
        if (!tabInitializedRef.current && items.length > 0) {
          tabInitializedRef.current = true;
          const hasUnconfirmed = items.some((i) => !isServiceCheckedIn(i));
          const hasActive = items.some((i) => isServiceCheckedIn(i));
          if (!hasUnconfirmed && hasActive) {
            setActiveTab('active_queue');
          }
        }

        // Tự động thu thập danh sách phòng khám gửi chỉ định vào bộ lọc
        if (items.length > 0) {
          setDoctorRoomsList((prev) => {
            const set = new Set(prev);
            items.forEach((item) => {
              if (item.doctorRoom) set.add(item.doctorRoom);
            });
            return Array.from(set);
          });
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted || inFlightRef.current !== request) return;
        if (!silent) {
          toast.error(err?.message || 'Không thể cập nhật danh sách hàng đợi.');
        }
      } finally {
        if (inFlightRef.current === request) {
          inFlightRef.current = null;
          setQueueLoading(false);
          setRefreshing(false);
        }
      }
    },
    [queueSearch, queueStatus, doctorRoomFilter, isQueueFiltered]
  );

  // Tải dữ liệu và đặt lịch tự động làm mới nền mỗi 10 giây (chỉ khi tab đang active)
  useEffect(() => {
    if (!currentRoomId) return;
    const controller = new AbortController();

    const firstTimer = window.setTimeout(() => {
      void loadQueue(currentRoomId, { signal: controller.signal });
    }, 0);

    const intervalTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void loadQueue(currentRoomId, { signal: controller.signal, silent: true, poll: true });
      }
    }, 10_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadQueue(currentRoomId, { signal: controller.signal, silent: true, poll: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      controller.abort();
      window.clearTimeout(firstTimer);
      window.clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentRoomId, loadQueue]);

  // canManage: ưu tiên cờ backend, nếu chưa có thì lấy từ currentRoom.isAssigned
  const canManage = typeof queueData?.canManage === 'boolean'
    ? queueData.canManage
    : Boolean(currentRoom?.isAssigned);
  const hasOwnWork = queueData.hasOwnWork;
  const manageableService = (order) => serviceForAction(order, (service) => service.canManageOrder ?? canManage);
  const completableService = (order) => (order.roomServices ?? [order]).find((service) => service.canComplete);


  const isInitialLoading = !currentRoomId || queueData.stats === null;
  const stats = queueData.stats || { total: 0, waiting: 0, priority: 0, skipped: 0 };
  // Chỉ hiển thị những ca đã thanh toán và chưa bị hủy (loại bỏ PENDING_PAYMENT, CANCELLED)
  const orders = useMemo(() => {
    return (queueData.items || []).filter(
      (item) => item.status !== 'PENDING_PAYMENT' && item.status !== 'CANCELLED'
    );
  }, [queueData.items]);

  // Gom nhóm danh sách chờ: Mỗi bệnh nhân / lượt khám hiển thị 1 dòng duy nhất trong danh sách chờ của phòng
  /**
   * Gom nhóm danh sách chỉ định đơn lẻ (ParaclinicalOrderDetail) theo ca khám / bệnh nhân:
   * - Nếu một bệnh nhân có nhiều dịch vụ làm tại cùng phòng này, gom thành 1 dòng (group).
   * - Gắn các dịch vụ con vào mảng roomServices để KTV thấy được toàn bộ các dịch vụ cần làm.
   */
  const groupedOrders = useMemo(() => {
    const groups = new Map();

    for (const item of orders) {
      const isItemCheckedIn = isServiceCheckedIn(item);
      // Nhóm theo lượt chỉ định của bệnh nhân tại phòng
      const groupKey = item.orderId || item.patientId || item.id;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          ...item,
          isCheckedIn: isItemCheckedIn,
          roomServices: [item],
          skippedAt: item.skippedAt || null,
          skippedAtTime: item.skippedAtTime || null,
        });
      } else {
        const existing = groups.get(groupKey);
        existing.roomServices.push(item);
        if (item.priority === 'PRIORITY') {
          existing.priority = 'PRIORITY';
          existing.priorityLabel = item.priorityLabel || 'Ưu tiên';
        }
        if (existing.queueNumber == null && item.queueNumber != null) {
          existing.queueNumber = item.queueNumber;
        }
        if (!existing.isCheckedIn && isItemCheckedIn) {
          existing.isCheckedIn = true;
          existing.checkedInAtTime = item.checkedInAtTime;
        }
        if (item.skippedAt && !existing.skippedAt) {
          existing.skippedAt = item.skippedAt;
        }
        if (item.skippedAtTime && !existing.skippedAtTime) {
          existing.skippedAtTime = item.skippedAtTime;
        }
      }
    }

    return Array.from(groups.values()).map((group) => {
      const status = groupStatusOf(group.roomServices);
      const isSkipped = status === 'SKIPPED' || group.roomServices.some((s) => Boolean(s.isSkipped) || s.status === 'SKIPPED');
      return {
        ...group,
        status,
        isCheckedIn: group.roomServices.some(isServiceCheckedIn),
        isSkipped,
      };
    });
  }, [orders]);

  /**
   * Tab 1: Danh sách bệnh nhân chưa có mặt tại phòng (chưa check-in, chưa có STT, chưa bị bỏ qua)
   * Sắp xếp: Ca ưu tiên lên trước -> Sau đó theo thời gian bác sĩ chỉ định.
   */
  const unconfirmedList = useMemo(() => {
    return groupedOrders
      .filter((o) => !o.isCheckedIn && !o.isSkipped && o.status !== 'SKIPPED')
      .sort((a, b) => {
        if (a.priority === 'PRIORITY' && b.priority !== 'PRIORITY') return -1;
        if (a.priority !== 'PRIORITY' && b.priority === 'PRIORITY') return 1;
        return (a.orderTime || '').localeCompare(b.orderTime || '');
      });
  }, [groupedOrders]);

  /**
   * Tab 2: Danh sách bệnh nhân đã có mặt (Đã check-in và được cấp STT)
   * Sắp xếp: Ưu tiên lên trước -> Số thứ tự (queueNumber) tăng dần (#01, #02, #03...)
   * Loại bỏ các ca đã thực hiện xong (PENDING_RESULT, COMPLETED) vì đã chuyển sang màn Nhập kết quả.
   */
  const activeQueueList = useMemo(() => {
    return groupedOrders
      .filter(
        (o) =>
          o.isCheckedIn &&
          !o.isSkipped &&
          o.status !== 'SKIPPED' &&
          o.status !== 'PENDING_RESULT' &&
          o.status !== 'COMPLETED'
      )
      .sort((a, b) => {
        if (a.priority === 'PRIORITY' && b.priority !== 'PRIORITY') return -1;
        if (a.priority !== 'PRIORITY' && b.priority === 'PRIORITY') return 1;
        const qA = a.queueNumber != null ? a.queueNumber : Infinity;
        const qB = b.queueNumber != null ? b.queueNumber : Infinity;
        if (qA !== qB) return qA - qB;
        return (a.orderTime || '').localeCompare(b.orderTime || '');
      });
  }, [groupedOrders]);

  // Helper lấy timestamp bỏ qua để sắp xếp (cũ nhất lên trước)
  const getSkipTimestamp = (item) => {
    if (item.skippedAt) {
      const t = new Date(item.skippedAt).getTime();
      if (!isNaN(t)) return t;
    }
    return null;
  };

  /**
   * Tab 3: Danh sách bệnh nhân bị bỏ qua do vắng mặt khi gọi tên
   * Sắp xếp: Thời điểm bỏ qua cũ nhất lên trước (để ưu tiên giải quyết người chờ lâu trước).
   * Hỗ trợ bộ lọc đối tượng (BHYT / Viện phí) và phân trang riêng biệt.
   */
  const skippedList = useMemo(() => {
    return groupedOrders
      .filter((o) => o.isSkipped || o.status === 'SKIPPED')
      .sort((a, b) => {
        const timeA = getSkipTimestamp(a);
        const timeB = getSkipTimestamp(b);
        if (timeA !== null && timeB !== null) {
          if (timeA !== timeB) return timeA - timeB;
        } else if (a.skippedAtTime && b.skippedAtTime) {
          const cmp = a.skippedAtTime.localeCompare(b.skippedAtTime);
          if (cmp !== 0) return cmp;
        }
        const qA = a.queueNumber != null ? a.queueNumber : Infinity;
        const qB = b.queueNumber != null ? b.queueNumber : Infinity;
        if (qA !== qB) return qA - qB;
        return (a.orderTime || '').localeCompare(b.orderTime || '');
      });
  }, [groupedOrders]);

  // Lọc tìm kiếm & phân loại cho danh sách bệnh nhân bỏ qua (Tab 3)
  const filteredSkippedList = useMemo(() => {
    return skippedList.filter((item) => {
      // 1. Ô tìm kiếm tự do theo Tên BN, Mã BN, Số thẻ BHYT (không phân biệt hoa/thường và dấu tiếng Việt)
      if (searchQuery.trim()) {
        const q = removeDiacritics(searchQuery.trim());
        const matchName = removeDiacritics(item.patientName || '').includes(q);
        const matchId = removeDiacritics(item.patientId || '').includes(q);
        const matchInsurance = removeDiacritics(
          item.insuranceNumber || item.insuranceCode || item.healthInsuranceNumber || ''
        ).includes(q);
        const matchCccd = removeDiacritics(item.cccd || item.citizenId || '').includes(q);
        const matchOrderCode = removeDiacritics(item.orderCode || '').includes(q);
        const matchQueueNumber = item.queueNumber != null && String(item.queueNumber).includes(q.replace('#', ''));

        if (!matchName && !matchId && !matchInsurance && !matchCccd && !matchOrderCode && !matchQueueNumber) {
          return false;
        }
      }

      // 2. Bộ lọc loại khám: Tất cả (ALL), BHYT, Dịch vụ (SERVICE)
      if (skippedInsuranceFilter === 'BHYT') {
        if (item.insuranceType !== 'BHYT') return false;
      } else if (skippedInsuranceFilter === 'SERVICE') {
        if (item.insuranceType === 'BHYT') return false;
      }

      // 3. Lọc theo phòng gửi chỉ định
      if (doctorRoomFilter !== 'ALL' && item.doctorRoom !== doctorRoomFilter) {
        return false;
      }

      return true;
    });
  }, [skippedList, searchQuery, skippedInsuranceFilter, doctorRoomFilter]);

  // Phân trang cho Tab 3 (Đã bỏ qua)
  const totalSkippedRecords = filteredSkippedList.length;
  const totalSkippedPages = Math.max(1, Math.ceil(totalSkippedRecords / skippedPageSize));
  const validSkippedPage = Math.min(skippedPage, totalSkippedPages);

  const pagedSkippedOrders = useMemo(() => {
    const start = (validSkippedPage - 1) * skippedPageSize;
    return filteredSkippedList.slice(start, start + skippedPageSize);
  }, [filteredSkippedList, validSkippedPage, skippedPageSize]);

  const skippedStartIndex = totalSkippedRecords === 0 ? 0 : (validSkippedPage - 1) * skippedPageSize + 1;
  const skippedEndIndex = Math.min(validSkippedPage * skippedPageSize, totalSkippedRecords);

  // Thống kê chính xác theo lượt bệnh nhân đồng bộ với 3 Tab
  const patientStats = useMemo(() => {
    const totalPatients = groupedOrders.length;
    const totalServices = orders.length;
    const activeQueueCount = activeQueueList.length;
    const priority = groupedOrders.filter((o) => o.priority === 'PRIORITY' && o.status !== 'CANCELLED').length;
    const skipped = skippedList.length;
    const unconfirmed = unconfirmedList.length;

    return {
      totalPatients,
      totalServices,
      activeQueueCount,
      priority,
      skipped,
      unconfirmed,
    };
  }, [groupedOrders, orders.length, activeQueueList.length, skippedList.length, unconfirmedList.length]);

  // 4 thẻ KPI luôn phản ánh tổng toàn phòng (giữ nguyên khi tìm kiếm hoặc lọc)
  const kpiStats = isQueueFiltered && frozenRoomStats?.roomId === currentRoomId ? frozenRoomStats.stats : patientStats;

  // Danh sách hiển thị theo tab hiện tại
  const displayedOrders = useMemo(() => {
    if (activeTab === 'waiting_unconfirmed') return unconfirmedList;
    if (activeTab === 'active_queue') return activeQueueList;
    return pagedSkippedOrders;
  }, [activeTab, unconfirmedList, activeQueueList, pagedSkippedOrders]);

  // Đặt lại bộ lọc & tìm kiếm về mặc định
  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setDoctorRoomFilter('ALL');
    setSkippedInsuranceFilter('ALL');
    setSkippedPage(1);
    toast.info('Đã đặt lại bộ lọc danh sách hàng đợi.');
  };

  // Làm mới thủ công
  const handleManualRefresh = () => {
    setRefreshing(true);
    loadQueue(currentRoomId);
  };

  // Thao tác: Mở Drawer xem chi tiết lâm sàng
  useEffect(() => () => {
    detailRequestRef.current?.abort();
  }, [currentRoomId]);

  const handleOpenDetail = async (order) => {
    if (detailLoadingId === order.id) return;
    detailRequestRef.current?.abort();
    const controller = new AbortController();
    detailRequestRef.current = controller;
    setDetailLoadingId(order.id);
    try {
      const detail = await technicianApi.getQueueDetail(order.id, controller.signal);
      if (controller.signal.aborted) return;
      setSelectedOrder({
        ...order,
        ...detail,
        status: order.status,
        isCheckedIn: order.isCheckedIn,
        isSkipped: order.isSkipped,
      });
      setIsDrawerOpen(true);
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(error?.message || 'Không thể tải chi tiết bệnh nhân.');
      }
    } finally {
      if (detailRequestRef.current === controller) {
        detailRequestRef.current = null;
        setDetailLoadingId(null);
      }
    }
  };

  /**
   * Thao tác: KTV xác nhận bệnh nhân có mặt tại phòng (Check-in cấp STT)
   * - Gọi API checkInOrder cho dịch vụ hợp lệ của ca khám.
   * - Backend tự động cấp STT và cập nhật cho tất cả dịch vụ cùng phòng của bệnh nhân.
   * - Tự động chuyển activeTab sang Tab 2 (active_queue) và mở Pop-up in phiếu STT (CheckInTicketModal).
   */
  const handleCheckInOrder = async (order, e) => {
    e?.stopPropagation();
    const targetService = manageableService(order);
    if (!targetService) return;
    try {
      setActionLoadingId(order.id);
      const updated = await technicianApi.checkInOrder(targetService.id);
      const numStr = updated?.queueNumber
        ? (updated.queueNumber < 10 ? `0${updated.queueNumber}` : updated.queueNumber)
        : '';
      toast.success(
        `Đã xác nhận bệnh nhân ${order.patientName} có mặt! Cấp số thứ tự #${numStr}`,
        { duration: 4500 }
      );
      if (selectedOrder?.id === order.id || order.roomServices?.some((s) => s.id === selectedOrder?.id)) {
        setSelectedOrder(updated);
      }
      await loadQueue(currentRoomId, { silent: true });
      // Bệnh nhân được cấp STT => tự động chuyển sang Tab 2 (Hàng đợi vào phòng)
      setActiveTab('active_queue');

      // Mở Pop-up phiếu số thứ tự (Ticket Modal)
      setTicketModalData({
        queueNumber: updated?.queueNumber,
        order,
        room: currentRoom,
        issuedAt: new Date(),
      });
      setIsTicketModalOpen(true);
    } catch (err) {
      if (err?.errorResponse?.code === 'PARACLINICAL_ORDER_NOT_PAID') {
        toast.error('Bệnh nhân chưa thanh toán dịch vụ này tại quầy thu ngân.');
      } else {
        toast.error(err?.message || 'Không thể xác nhận có mặt.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  // UC-65: KTV tiếp nhận, dịch vụ chuyển sang Đang thực hiện và ở lại hàng đợi.
  // Làm xong kỹ thuật thì KTV bấm "Đã thực hiện" (UC-66) mới sang chờ nhập kết quả.
  const handleStartOrder = async (order, e) => {
    e?.stopPropagation();
    const targetService = manageableService(order);
    if (!targetService) return;
    try {
      setActionLoadingId(order.id);
      await technicianApi.acceptOrder(targetService.id);
      toast.success(`Đã tiếp nhận bệnh nhân ${order.patientName}!`, {
        description: `${targetService.serviceName || order.serviceName} • Đang thực hiện`,
      });
      if (selectedOrder?.id === order.id) {
        setIsDrawerOpen(false);
        setSelectedOrder(null);
      }
      await loadQueue(currentRoomId, { silent: true });
    } catch (err) {
      toast.error(err?.message || 'Không thể tiếp nhận bệnh nhân.');
    } finally {
      setActionLoadingId(null);
    }
  };

  /**
   * Thao tác: Bỏ qua lượt bệnh nhân vắng mặt khi gọi tên
   * - Gọi API skipOrder, chuyển bệnh nhân vào Tab 3 (Đã bỏ qua).
   */
  const handleSkipOrder = async (order, e) => {
    e?.stopPropagation();
    const targetService = manageableService(order);
    if (!targetService) return;
    try {
      setActionLoadingId(order.id);
      await technicianApi.skipOrder(targetService.id);
      const numStr = order.queueNumber < 10 ? `0${order.queueNumber}` : order.queueNumber;
      toast.info(
        `Đã chuyển bệnh nhân ${order.patientName} (Số #${numStr}) sang trạng thái bỏ qua!`
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, isSkipped: true, status: 'SKIPPED' } : null));
      }
      await loadQueue(currentRoomId, { silent: true });
    } catch (err) {
      toast.error(err?.message || 'Không thể bỏ qua lượt bệnh nhân.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Thao tác: Gọi lại / Khôi phục bệnh nhân đã bỏ qua
  const handleUnskipOrder = async (order, e) => {
    e?.stopPropagation();
    const targetService = manageableService(order);
    if (!targetService) return;
    try {
      setActionLoadingId(order.id);
      await technicianApi.unskipOrder(targetService.id);
      toast.success(`Đã khôi phục bệnh nhân ${order.patientName} về danh sách chờ gọi!`);
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, isSkipped: false, status: 'WAITING' } : null));
      }
      await loadQueue(currentRoomId, { silent: true });
    } catch (err) {
      toast.error(err?.message || 'Không thể khôi phục lượt bệnh nhân.');
    } finally {
      setActionLoadingId(null);
    }
  };

  /**
   * Thao tác: Tiếp nhận lại / Khôi phục bệnh nhân bị bỏ qua (UC-46)
   * - Mở modal xác nhận và ghi chú lý do tiếp nhận lại (ReacceptSkippedModal).
   * - Gọi API unskipOrder để đưa bệnh nhân quay trở lại Tab 2 (active_queue) với STT cũ.
   */
  const handleOpenReacceptModal = (order) => {
    setOrderToReaccept(order);
    setReacceptModalOpen(true);
  };

  // Thao tác: Xác nhận tiếp nhận lại bệnh nhân bị bỏ qua (UC-46)
  const handleConfirmReaccept = async (order, note) => {
    const targetService = manageableService(order);
    if (!targetService) return;
    try {
      setActionLoadingId(order.id);
      await technicianApi.unskipOrder(targetService.id);
      const numStr = order.queueNumber != null
        ? (order.queueNumber < 10 ? `0${order.queueNumber}` : order.queueNumber)
        : '';
      toast.success(
        `Đã tiếp nhận lại bệnh nhân ${order.patientName}${numStr ? ` (Số #${numStr})` : ''} vào hàng đợi!${note ? ` Ghi chú: ${note}` : ''}`,
        { duration: 4000 }
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, isSkipped: false, status: 'WAITING' } : null));
      }
      setReacceptModalOpen(false);
      setOrderToReaccept(null);
      await loadQueue(currentRoomId, { silent: true });
      // Tự động chuyển về Tab 2 (Hàng đợi vào phòng)
      setActiveTab('active_queue');
    } catch (err) {
      toast.error(err?.message || 'Không thể tiếp nhận lại bệnh nhân.');
      throw err;
    } finally {
      setActionLoadingId(null);
    }
  };

  // Điều hướng sang màn hình form nhập kết quả cận lâm sàng của chỉ định
  const openResult = (order) => navigate(`/technician/results/${order.id}`);

  // UC-66: xac nhan da thuc hien xong, chuyen sang cho nhap ket qua
  const handleCompleteOrder = async (order) => {
    const service = completableService(order);
    if (!service) return;

    try {
      setActionLoadingId(order.id);
      await technicianApi.completeOrder(service.id);
      if (selectedOrder?.id === order.id) {
        setIsDrawerOpen(false);
        setSelectedOrder(null);
      }
      toast.success(
        PERFORM_MESSAGES.performed,
        {
          description: `${service.serviceName} • Chuyển sang chờ nhập kết quả`,
          action: {
            label: 'Nhập KQ ngay',
            onClick: () => openResult(service),
          },
          duration: 5000,
        }
      );
      await loadQueue(currentRoomId, { silent: true });
    } catch (err) {
      toast.error(performErrorMessage(err));
      await loadQueue(currentRoomId, { silent: true });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenReturn = (order) => {
    if (completableService(order)) setOrderToReturn(order);
  };

  const handleReturn = async (order, reason) => {
    const service = completableService(order);
    if (!service) return;
    try {
      setActionLoadingId(order.id);
      await technicianApi.returnToWaiting(service.id, reason);
      setOrderToReturn(null);
      setIsDrawerOpen(false);
      setSelectedOrder(null);
      setActiveTab('active_queue');
      toast.success(PERFORM_MESSAGES.returned);
      await loadQueue(currentRoomId, { silent: true });
    } catch (error) {
      toast.error(performErrorMessage(error));
      await loadQueue(currentRoomId, { silent: true });
    } finally {
      setActionLoadingId(null);
    }
  };

  return {
    orderToReturn,
    setOrderToReturn,
    handleOpenReturn,
    handleReturn,
    actionLoadingId,
    activeQueueList,
    activeTab,
    canManage,
    completableService,
    currentRoom,
    detailLoadingId,
    displayedOrders,
    doctorRoomFilter,
    doctorRoomsList,
    handleCheckInOrder,
    handleCompleteOrder,
    handleConfirmReaccept,
    handleManualRefresh,
    handleOpenDetail,
    handleOpenReacceptModal,
    handleResetFilters,
    handleSkipOrder,
    handleStartOrder,
    handleUnskipOrder,
    hasOwnWork,
    isDrawerOpen,
    isInitialLoading,
    isTicketModalOpen,
    kpiStats,
    manageableService,
    openResult,
    orderToReaccept,
    queueLoading,
    reacceptModalOpen,
    refreshing,
    rooms,
    roomsLoading,
    searchQuery,
    selectedOrder,
    setActiveTab,
    setDoctorRoomFilter,
    setIsDrawerOpen,
    setIsTicketModalOpen,
    setOrderToReaccept,
    setReacceptModalOpen,
    setSearchQuery,
    setSkippedInsuranceFilter,
    setSkippedPage,
    setSkippedPageSize,
    setStatusFilter,
    skippedEndIndex,
    skippedInsuranceFilter,
    skippedList,
    skippedPageSize,
    skippedStartIndex,
    statusFilter,
    ticketModalData,
    totalSkippedPages,
    totalSkippedRecords,
    unconfirmedList,
    validSkippedPage,
  };
}
