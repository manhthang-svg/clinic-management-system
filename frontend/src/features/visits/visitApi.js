import { apiClient } from '../../apis/session';

export const visitApi = {
    // điều hướng nhận req tại VisitController createVisit
    /** Tạo lượt khám mới cho bệnh nhân. */
    create(data) {
        return apiClient.request('/visits', {
            method: 'POST',
            body: data,
        });
    },

    /** Lấy lượt khám đang hoạt động của bệnh nhân (nếu có). */
    getActiveVisit(patientId, signal) {
        return apiClient.request(`/visits/active?patientId=${encodeURIComponent(patientId)}`, { signal });
    },

    /** Lấy danh sách các phòng khám bệnh đang hoạt động. */
    getActiveExaminationRooms(signal) {
        return apiClient.request('/rooms/active-examination', { signal });
    },

    /** Tạo phiếu chỉ định cận lâm sàng cho lượt khám. */
    orderParaclinical(data) {
        return apiClient.request('/paraclinical-orders', {
            method: 'POST',
            body: data,
        });
    },

    // Danh sách chỉ định cận lâm sàng đã tạo của một lượt khám (chỉ dành cho bác sĩ của lượt khám đó).
    getParaclinicalOrders(visitId, signal) {
        return apiClient.request(`/paraclinical-orders?visitId=${encodeURIComponent(visitId)}`, { signal });
    },

    // BR-25, BR-41: Bác sĩ hủy dịch vụ cận lâm sàng mà bệnh nhân từ chối thực hiện, bắt buộc kèm lý do.
    cancelParaclinicalService(orderDetailId, reason) {
        return apiClient.request(`/paraclinical-orders/details/${encodeURIComponent(orderDetailId)}/commands/cancel`, {
            method: 'POST',
            body: { reason },
        });
    },

    /** Lấy danh mục dịch vụ cận lâm sàng. */
    getParaclinicalServices(signal) {
        return apiClient.request('/paraclinical-orders/services', { signal });
    },

    // UC-50: Lấy nội dung phiếu chỉ định CLS để in; server ghi nhận lượt in (BR-50-08).
    prepareParaclinicalOrderPrint(orderId) {
        return apiClient.request(`/paraclinical-orders/${encodeURIComponent(orderId)}/commands/prepare-print`, {
            method: 'POST',
        });
    },

    /** Lấy danh sách hàng đợi lượt khám chung (có hỗ trợ lọc). */
    getQueue(params = {}, signal) {
        const query = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '' && value !== 'ALL') {
                query.set(key, value);
            }
        });
        const suffix = query.size ? `?${query.toString()}` : '';
        return apiClient.request(`/visits/queue${suffix}`, { signal });
    },

    // UC-43: Lấy hàng đợi phòng khám được phân công của bác sĩ đang đăng nhập (lọc và phân trang ở server).
    getDoctorQueue(params = {}, signal) {
        const query = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '' && value !== 'ALL') {
                query.set(key, value);
            }
        });
        const suffix = query.size ? `?${query.toString()}` : '';
        return apiClient.request(`/visits/doctor-queue${suffix}`, { signal });
    },

    // UC-39: Lấy tiền sử bệnh và dị ứng thuốc của bệnh nhân trong lượt khám (chỉ dành cho bác sĩ).
    getMedicalHistory(visitId, signal) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/medical-history`, { signal });
    },

    /** Cập nhật tiền sử bệnh và dị ứng thuốc của bệnh nhân trong lượt khám. */
    updateMedicalHistory(visitId, data) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/medical-history`, {
            method: 'PUT',
            body: data,
        });
    },

    // UC-42: Thống kê số lượng bệnh nhân chờ theo từng phòng khám đang hoạt động (dành cho lễ tân).
    getQueueStatus(signal) {
        return apiClient.request('/visits/queue-status', { signal });
    },

    // UC-42: 1 trang phong (loc roomId o server) + so phong tiep nhan duoc; page tu 0, size mac dinh 20
    getQueueStatusPage({ roomId, page, size } = {}, signal) {
        const query = new URLSearchParams();
        if (roomId) query.set('roomId', roomId);
        if (page) query.set('page', page);
        if (size) query.set('size', size);
        const suffix = query.size ? `?${query.toString()}` : '';
        return apiClient.request(`/visits/queue-status/page${suffix}`, { signal });
    },

    // UC-42: 1 trang danh sach cho cua 1 phong
    getQueuePage({ roomId, page, size } = {}, signal) {
        const query = new URLSearchParams({ roomId });
        if (page) query.set('page', page);
        if (size) query.set('size', size);
        return apiClient.request(`/visits/queue/page?${query.toString()}`, { signal });
    },

    /** Kiểm tra và xác thực thông tin thẻ BHYT. */
    verifyInsurance(data, signal) {
        return apiClient.request('/insurance/verifications', {
            method: 'POST',
            body: data,
            signal,
        });
    },

    /** Xem trước chi phí dự kiến của lượt khám. */
    feePreview(params = {}, signal) {
        const query = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '') query.set(key, value);
        });
        return apiClient.request(`/visits/fee-preview?${query.toString()}`, { signal });
    },

    /** Lấy thông tin phiếu số thứ tự khám của lượt khám. */
    getTicket(visitId, signal) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/ticket`, { signal });
    },

    /** Chuẩn bị dữ liệu và ghi nhận lượt in phiếu số thứ tự khám. */
    prepareTicketPrint(visitId) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/commands/prepare-ticket-print`, {
            method: 'POST',
        });
    },

    /** Lấy lịch hẹn tái khám hiện có của bệnh nhân. */
    getFollowUpAppointment(patientId, signal) {
        return apiClient.request(`/patients/${encodeURIComponent(patientId)}/follow-up-appointment`, { signal });
    },

    /** Hủy lịch hẹn tái khám kèm lý do và version chống xung đột. */
    cancelFollowUpAppointment(appointmentId, reason, version) {
        return apiClient.request(`/follow-up-appointments/${encodeURIComponent(appointmentId)}/cancel`, {
            method: 'POST',
            body: { reason, version },
        });
    },

    /** Bắt đầu khám bệnh cho lượt khám đang chờ. */
    startExamination(visitId) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/start-examination`, {
            method: 'POST',
        });
    },

    /** Đánh dấu bệnh nhân vắng mặt khi được gọi vào phòng khám. */
    skipVisit(visitId) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/skip`, {
            method: 'POST',
        });
    },

    /** Tiếp nhận lại bệnh nhân đã bị đánh dấu vắng mặt. */
    acceptSkippedVisit(visitId) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/accept-skipped`, {
            method: 'POST',
        });
    },

    /** Lấy danh sách các phòng khám có thể chuyển bệnh nhân tới. */
    getTransferRooms(visitId, signal) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/transfer-rooms`, { signal });
    },

    /** Chuyển lượt khám của bệnh nhân sang phòng khám khác. */
    transferVisit(visitId, payload) {
        return apiClient.request(`/visits/${encodeURIComponent(visitId)}/transfer`, {
            method: 'POST',
            body: payload,
        });
    },

    /** Mở hồ sơ khám lâm sàng của lượt khám để bác sĩ xem hoặc nhập liệu. */
    openClinicalExamination(visitId, signal) {
        return apiClient.request(`/clinical-examinations/visits/${encodeURIComponent(visitId)}/open`, {
            method: 'POST',
            signal,
        });
    },

    /** Lưu thông tin khám lâm sàng (nháp hoặc chính thức) của lượt khám. */
    saveClinicalExamination(visitId, payload) {
        return apiClient.request(`/clinical-examinations/visits/${encodeURIComponent(visitId)}`, {
            method: 'PUT',
            body: payload,
        });
    },

    // UC-56: Lấy form kết luận của lượt khám kèm dữ liệu đã lưu (nếu có).
    getConclusion(visitId, signal) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}`, { signal });
    },

    /** Lưu thông tin kết luận khám bệnh của lượt khám. */
    saveConclusion(visitId, payload) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}`, {
            method: 'PUT',
            body: payload,
        });
    },

    // UC-58: Lấy dữ liệu kiểm tra điều kiện cần cho "Xác nhận kết luận" (BR-58-01); không ghi dữ liệu.
    getConclusionClosure(visitId, signal) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}/closure`, { signal });
    },

    // UC-58: Xác nhận kết luận khám; đóng, lưu trữ hồ sơ và hoàn tất lượt khám.
    confirmConclusion(visitId, payload) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}/commands/confirm`, {
            method: 'POST',
            body: payload,
        });
    },

    // UC-59: Lấy form đơn thuốc của lượt khám kèm chẩn đoán kết luận và tiền sử dị ứng thuốc.
    getPrescription(visitId, signal) {
        return apiClient.request(`/prescriptions/visits/${encodeURIComponent(visitId)}`, { signal });
    },

    /** Lưu thông tin đơn thuốc của lượt khám. */
    savePrescription(visitId, payload) {
        return apiClient.request(`/prescriptions/visits/${encodeURIComponent(visitId)}`, {
            method: 'PUT',
            body: payload,
        });
    },

    // UC-59 AF-03: Xóa đơn thuốc chưa từng được gửi.
    deletePrescription(prescriptionId) {
        return apiClient.request(`/prescriptions/${encodeURIComponent(prescriptionId)}`, { method: 'DELETE' });
    },

    // UC-91: Lấy lịch sử các lần gửi đơn thuốc, sắp xếp mới nhất trước.
    getPrescriptionSubmissions(prescriptionId, signal) {
        return apiClient.request(`/prescriptions/${encodeURIComponent(prescriptionId)}/submissions`, { signal });
    },

    // UC-61: Lấy form hẹn tái khám của lượt khám kèm lịch hẹn đã lưu (nếu có).
    getFollowUp(visitId, signal) {
        return apiClient.request(`/follow-up-appointments/visits/${encodeURIComponent(visitId)}`, { signal });
    },

    // UC-61: Tạo mới hoặc cập nhật lịch hẹn tái khám khi lịch vẫn đang ở trạng thái đã hẹn.
    saveFollowUp(visitId, payload) {
        return apiClient.request(`/follow-up-appointments/visits/${encodeURIComponent(visitId)}`, {
            method: 'PUT',
            body: payload,
        });
    },

    // UC-57 bước 2: Lấy phiếu kết luận của hồ sơ đã đóng để xem trước (không ghi nhận lượt in).
    getConclusionPrint(visitId, signal) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}/print`, { signal });
    },

    // UC-57 bước 3: Lấy phiếu kết luận kèm thời gian in; server không ghi nhận lượt in (PO 26/11/2026).
    prepareConclusionPrint(visitId) {
        return apiClient.request(`/conclusions/visits/${encodeURIComponent(visitId)}/commands/prepare-print`, {
            method: 'POST',
        });
    },

    // UC-62 bước 2: Lấy Phiếu hẹn khám lại để xem trước (không ghi nhận lượt in).
    getFollowUpPrint(appointmentId, signal) {
        return apiClient.request(`/follow-up-appointments/${encodeURIComponent(appointmentId)}/print`, { signal });
    },

    // UC-62 bước 3: Server ghi nhận lượt in và trả về nội dung phiếu hẹn khám lại.
    prepareFollowUpPrint(appointmentId) {
        return apiClient.request(`/follow-up-appointments/${encodeURIComponent(appointmentId)}/commands/prepare-print`, {
            method: 'POST',
        });
    },

    // UC-60 bước 2: Lấy mẫu in của đơn thuốc đã được tiếp nhận để xem trước (không ghi nhận lượt in).
    getPrescriptionPrint(prescriptionId, signal) {
        return apiClient.request(`/prescriptions/${encodeURIComponent(prescriptionId)}/print`, { signal });
    },

    // UC-60 bước 3: Server ghi nhận lượt in (log audit PRINT, thời điểm in đầu tiên) và trả về mẫu in.
    preparePrescriptionPrint(prescriptionId) {
        return apiClient.request(`/prescriptions/${encodeURIComponent(prescriptionId)}/commands/prepare-print`, {
            method: 'POST',
        });
    },

    // UC-90: Kiểm tra lại và gửi đơn thuốc. Mật khẩu đơn thuốc quốc gia của bác sĩ chỉ gửi khi server
    // yêu cầu đăng nhập (BR-59-17); không lưu mật khẩu ở phía client.
    submitPrescription(prescriptionId, version, password) {
        const body = password === undefined ? { version } : { version, password };
        return apiClient.request(`/prescriptions/${encodeURIComponent(prescriptionId)}/commands/submit`, {
            method: 'POST',
            body,
        });
    },

    // UC-59 BR-59-03: Tìm tối đa 20 thuốc thường đang hoạt động theo tên, hoạt chất, hàm lượng, mã nội bộ hoặc
    // số đăng ký, không phân biệt dấu.
    searchMedicines(keyword, signal) {
        const query = new URLSearchParams({ keyword });
        return apiClient.request(`/prescriptions/medicine-search?${query.toString()}`, { signal });
    },

    /** Tìm kiếm danh mục mã bệnh ICD-10 theo từ khóa (tối đa 10 kết quả). */
    searchIcd10(keyword, signal) {
        const query = new URLSearchParams({ keyword, limit: '10' });
        return apiClient.request(`/clinical-examinations/icd10?${query.toString()}`, { signal });
    },
};

export default visitApi;
