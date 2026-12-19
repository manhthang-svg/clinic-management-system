import { useNavigate, useLocation } from 'react-router';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { technicianApi } from './technicianApi';
import { toast } from 'sonner';

export function useParaclinicalResultList() {
  const navigate = useNavigate();
  const location = useLocation();
  const requestedRoomId = location.state?.roomId;

  // 1. Quản lý danh sách phòng máy cận lâm sàng từ backend (tối ưu hóa: đọc cache phòng & activeRoom để load song song)
  const [rooms, setRooms] = useState(() => (typeof technicianApi.getCachedRooms === 'function' ? technicianApi.getCachedRooms() : []) || []);
  const [roomsLoading, setRoomsLoading] = useState(() => !(technicianApi.getCachedRooms?.()?.length));
  const [currentRoomId, setCurrentRoomId] = useState(() => requestedRoomId ?? technicianApi.getActiveRoomId?.() ?? null);

  // 2. Nguồn dữ liệu ca chờ nhập & bản nháp CLS từ backend
  const [resultsData, setResultsData] = useState({
    stats: null,
    items: [],
    canManage: null,
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // 3. Trạng thái tìm kiếm & bộ lọc
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'DRAFT'
  const [doctorRoomFilter, setDoctorRoomFilter] = useState('ALL');
  const [doctorRoomsList, setDoctorRoomsList] = useState([]);

  // Tab: 'PENDING' (Chờ nhập kết quả, mặc định) | 'COMPLETED' (Đã hoàn thành, UC-67/UC-68)
  const [activeTab, setActiveTab] = useState(() => (location.state?.tab === 'COMPLETED' ? 'COMPLETED' : 'PENDING'));
  const initialCompletedFilters = location.state?.completedFilters ?? null;

  // Debounce ô tìm kiếm 300ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Tải danh sách phòng máy khi khởi tạo trang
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
            const defaultRoom = validRooms.find((r) => r.id === requestedRoomId) || assignedRoom || validRooms[0];
            setCurrentRoomId(defaultRoom.id);
            technicianApi.setActiveRoomId?.(defaultRoom.id);
          } else {
            setCurrentRoomId(null);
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
  }, [requestedRoomId]);

  // Chi tiết phòng máy hiện tại
  const currentRoom = useMemo(() => {
    return rooms.find((r) => r.id === currentRoomId) || rooms[0] || null;
  }, [rooms, currentRoomId]);

  // Quyền thao tác tại phòng hiện tại
  const canManage =
    typeof resultsData?.canManage === 'boolean'
      ? resultsData.canManage
      : Boolean(currentRoom?.isAssigned);

  // Ref theo dõi cờ in-flight tránh gọi request trùng lặp
  const inFlightRef = useRef(false);

  // Hàm tải dữ liệu danh sách ca chờ nhập kết quả từ backend
  const loadResults = useCallback(
    async (roomId, options = {}) => {
      if (!roomId) return;
      if (inFlightRef.current && options.silent) return;
      const { signal, silent = false } = options;
      inFlightRef.current = true;
      if (!silent) {
        Promise.resolve().then(() => setLoading(true));
      }
      try {
        const response = await technicianApi.getPendingResults(
          {
            roomId,
            search: debouncedSearch,
            status: statusFilter,
            doctorRoom: doctorRoomFilter,
          },
          signal
        );

        const items = Array.isArray(response?.items) ? response.items : [];
        const stats = response?.stats || { total: 0, pending: 0, draft: 0, overdue: 0 };
        const canManageFlag =
          typeof response?.canManage === 'boolean' ? response.canManage : false;

        setResultsData({ stats, items, canManage: canManageFlag });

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
        if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') return;
        toast.error(err?.message || 'Không thể tải danh sách kết quả cận lâm sàng.');
      } finally {
        inFlightRef.current = false;
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, statusFilter, doctorRoomFilter]
  );

  // Kích hoạt tải dữ liệu khi phòng hoặc bộ lọc thay đổi
  useEffect(() => {
    if (!currentRoomId) return;
    const controller = new AbortController();

    const firstTimer = window.setTimeout(() => {
      void loadResults(currentRoomId, { signal: controller.signal });
    }, 0);

    return () => {
      controller.abort();
      window.clearTimeout(firstTimer);
    };
  }, [currentRoomId, loadResults]);


  // Đặt lại bộ lọc về mặc định
  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setDoctorRoomFilter('ALL');
    toast.info('Đã đặt lại toàn bộ bộ lọc danh sách kết quả.');
  };

  // Làm mới thủ công
  const handleRefresh = () => {
    if (!currentRoomId) return;
    setRefreshing(true);
    loadResults(currentRoomId, { silent: false });
  };

  // Điều hướng đến màn hình nhập kết quả UC-67 (mở thẳng form, chuyển dịch vụ bằng Tab trên form)
  // ParaclinicalResultPage.jsx và gọi printform
  const handleOpenResultForm = (order) => {
    const ownServices = order.services.filter((service) => service.isPerformer);
    const targetService = ownServices.find((service) => service.status === 'DRAFT') || ownServices[0];
    if (!targetService) return;
    navigate(`/technician/results/${targetService.id}`, {
      state: {
        siblingServices: ownServices,
        patientId: order.patientId,
        baseOrderCode: order.baseOrderCode || order.orderCode,
      },
    });
  };

  const stats = resultsData.stats || { total: 0, pending: 0, draft: 0, overdue: 0 };
  const items = useMemo(() => resultsData.items || [], [resultsData.items]);
  const hasOwnResults = items.some((item) => item.isPerformer);

  // 5. Gom nhóm danh sách chờ kết quả: Mỗi bệnh nhân / đợt chỉ định chỉ hiển thị 1 dòng và 1 STT duy nhất
  const groupedResults = useMemo(() => {
    if (!items.length) return [];

    const groups = new Map();

    for (const item of items) {
      const baseOrderCode = item.orderCode?.replace(/-\d+$/, '') || item.orderCode || '';
      const groupKey = `${item.patientId || ''}_${baseOrderCode || item.id}`;

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          ...item,
          baseOrderCode,
          services: [item],
        });
      } else {
        const existing = groups.get(groupKey);
        existing.services.push(item);
        if (item.priority === 'PRIORITY') {
          existing.priority = 'PRIORITY';
          existing.priorityLabel = item.priorityLabel || 'Ưu tiên';
        }
        if (existing.queueNumber == null && item.queueNumber != null) {
          existing.queueNumber = item.queueNumber;
        } else if (item.queueNumber != null && existing.queueNumber != null) {
          // Lấy STT nhỏ nhất của bệnh nhân được cấp khi check-in
          existing.queueNumber = Math.min(existing.queueNumber, item.queueNumber);
        }
      }
    }

    const list = Array.from(groups.values()).map((group) => {
      const svcs = group.services;
      const draftCount = svcs.filter((s) => s.status === 'DRAFT').length;
      const totalCount = svcs.length;
      const isAllDraft = draftCount === totalCount;
      const hasDraft = draftCount > 0;
      const anyOverdue = svcs.some((s) => (s.completedMinutesAgo ?? 0) >= 30);
      const completedAtTime = group.completedAtTime || svcs[0]?.completedAtTime || '';

      return {
        ...group,
        draftCount,
        totalCount,
        isAllDraft,
        hasDraft,
        anyOverdue,
        completedAtTime,
      };
    });

    // Sắp xếp: Ưu tiên trước, STT thấp lên trước (tăng dần 01, 04, 05...), sau đó theo thời gian hoàn thành
    list.sort((a, b) => {
      if (a.priority === 'PRIORITY' && b.priority !== 'PRIORITY') return -1;
      if (a.priority !== 'PRIORITY' && b.priority === 'PRIORITY') return 1;

      const numA = a.queueNumber != null ? Number(a.queueNumber) : 999999;
      const numB = b.queueNumber != null ? Number(b.queueNumber) : 999999;
      if (numA !== numB) return numA - numB;

      return (b.completedMinutesAgo ?? 0) - (a.completedMinutesAgo ?? 0);
    });

    return list;
  }, [items]);

  // Thống kê đồng bộ theo số bệnh nhân (và tổng số dịch vụ)
  const groupedStats = useMemo(() => {
    const totalPatients = groupedResults.length;
    const pendingPatients = groupedResults.filter((g) => !g.isAllDraft).length;
    const draftPatients = groupedResults.filter((g) => g.hasDraft).length;
    const overduePatients = groupedResults.filter((g) => g.anyOverdue).length;
    return {
      total: totalPatients,
      pending: pendingPatients,
      draft: draftPatients,
      overdue: overduePatients,
    };
  }, [groupedResults]);

  return {
    activeTab,
    canManage,
    currentRoom,
    currentRoomId,
    doctorRoomFilter,
    doctorRoomsList,
    groupedResults,
    groupedStats,
    handleOpenResultForm,
    handleRefresh,
    handleResetFilters,
    initialCompletedFilters,
    items,
    loading,
    refreshing,
    roomsLoading,
    searchQuery,
    setActiveTab,
    setDoctorRoomFilter,
    setSearchQuery,
    setStatusFilter,
    statusFilter,
  };
}
