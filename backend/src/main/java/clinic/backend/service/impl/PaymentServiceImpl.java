package clinic.backend.service.impl;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import clinic.backend.dto.request.ConfirmPaymentRequest;
import clinic.backend.dto.response.PageResponse;
import clinic.backend.dto.response.PaymentHistoryResponse;
import clinic.backend.dto.response.ReceiptPrintResponse;
import clinic.backend.entity.ClinicFacility;
import clinic.backend.entity.StaffAccount;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.service.AuditLogService;
import clinic.backend.dto.response.PaymentItemResponse;
import clinic.backend.dto.response.PaymentResponse;
import clinic.backend.dto.response.VisitBillResponse;
import clinic.backend.entity.MedicalService;
import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.entity.Patient;
import clinic.backend.entity.Payment;
import clinic.backend.entity.PaymentItem;
import clinic.backend.entity.Room;
import clinic.backend.entity.Visit;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.MedicalServiceType;
import clinic.backend.enums.PaymentMethod;
import clinic.backend.enums.PaymentStatus;
import clinic.backend.enums.PaymentType;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.MedicalServiceRepository;
import clinic.backend.repository.ParaclinicalOrderDetailRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.PaymentRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.service.PaymentCompletionService;
import clinic.backend.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

// UC-69 -> UC-73: phieu thu cua thu ngan (BR-15, BR-22, BR-26, BR-27, BR-36, BR-37, BR-53)
@Service
@RequiredArgsConstructor
public class PaymentServiceImpl implements PaymentService {

    private static final String PAYMENT_AUDIT_ENTITY = "payments";
    private static final int MIN_KEYWORD_LENGTH = 2;
    private static final int MAX_KEYWORD_LENGTH = 100;
    static final int MAX_PAGE_SIZE = 100;
    static final java.util.Set<String> SORTABLE_FIELDS = java.util.Set.of("createdAt", "paidAt", "patientTotalAmount", "id");
    private static final Instant ALL_TIME_START = Instant.parse("2000-01-01T00:00:00Z");
    private static final Instant ALL_TIME_END = Instant.parse("9999-01-01T00:00:00Z");

    private final PaymentRepository paymentRepository;
    private final VisitRepository visitRepository;
    private final PatientRepository patientRepository;
    private final RoomRepository roomRepository;
    private final ParaclinicalOrderDetailRepository paraclinicalOrderDetailRepository;
    private final PaymentCompletionService paymentCompletionService;
    private final AuditLogService auditLogService;
    private final StaffAccountRepository staffAccountRepository;
    private final ClinicFacilityRepository clinicFacilityRepository;
    private final MedicalServiceRepository medicalServiceRepository;
    private final VisitSettlement visitSettlement;
    private final Clock clock;

    // UC-69 buoc 2-3, UC-70 buoc 2-4: danh sach / tim phieu thu; luot BHYT gop 1 dong (BR-15, BR-110, BR-111)
    // UC-69, UC-70: danh sach / tim kiem phieu thu (luon tra ve danh sach co phan trang)
    @Override
    @Transactional(readOnly = true)
    public Page<PaymentResponse> getPayments(
            PaymentStatus status,
            PaymentType type,
            String search,
            LocalDate from,
            LocalDate to,
            Pageable pageable
    ) {
        // tu khoa 2-100 ky tu (MSG05), tu ngay khong sau den ngay, trang hop le
        String keyword = keyword(search);
        if (from != null && to != null && from.isAfter(to)) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("dateRange", "INVALID_FORMAT"));
        }
        checkPage(pageable);
        Collection<PaymentStatus> statuses = status == null ? EnumSet.allOf(PaymentStatus.class) : EnumSet.of(status);
        return toResponses(paymentRepository.search(
                statuses, type, startOf(from, ALL_TIME_START), endOf(to, ALL_TIME_END), keyword, newestFirst(pageable)));
    }

    // UC-70 buoc 2: tu khoa bo khoang trang, it nhat 2 ky tu (BR-110)
    // tu khoa tim phieu thu: bo trong -> khong loc; 2-100 ky tu
    private static String keyword(String search) {
        String keyword = search == null || search.isBlank() ? null : search.trim();
        if (keyword != null && keyword.length() < MIN_KEYWORD_LENGTH) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("search", "TOO_SHORT"));
        }
        if (keyword != null && keyword.length() > MAX_KEYWORD_LENGTH) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("search", "TOO_LONG"));
        }
        return keyword;
    }

    // UC-69, UC-70, UC-73: kiem tra so trang va kich thuoc trang
    // trang toi da 100 dong; chi sap xep theo cot cho phep (cot la -> 400 thay vi loi 500)
    static void checkPage(Pageable pageable) {
        if (pageable.isUnpaged()) {
            return;
        }
        if (pageable.getPageSize() > MAX_PAGE_SIZE) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("size", "TOO_LONG"));
        }
        for (Sort.Order order : pageable.getSort()) {
            if (!SORTABLE_FIELDS.contains(order.getProperty())) {
                throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("sort", "NOT_ALLOWED"));
            }
        }
    }

    // UC-69, UC-70: mac dinh sap phieu moi nhat truoc
    // khong chon cach sap xep thi phieu moi tao len dau (phieu vua dang ky khong bi day xuong trang cuoi)
    private static Pageable newestFirst(Pageable pageable) {
        if (pageable.isUnpaged() || pageable.getSort().isSorted()) {
            return pageable;
        }
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
    }

    // UC-73: lich su thanh toan + tong theo phuong thuc (BR-36, BR-37, BR-111)
    // UC-73: lich su thanh toan + tong tien theo phuong thuc
    @Override
    @Transactional(readOnly = true)
    public PaymentHistoryResponse getHistory(
            UUID cashierAccountId,
            PaymentStatus status,
            PaymentType type,
            PaymentMethod method,
            String search,
            LocalDate from,
            LocalDate to,
            Pageable pageable
    ) {
        // mac dinh hom nay; tu ngay sau den ngay thi bao loi
        LocalDate today = LocalDate.now(clock);
        LocalDate fromDate = from != null ? from : today;
        LocalDate toDate = to != null ? to : today;
        if (fromDate.isAfter(toDate)) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("dateRange", "INVALID_FORMAT"));
        }
        // tu khoa giong UC-70: 2-100 ky tu
        String keyword = keyword(search);
        checkPage(pageable);
        // lich su chi gom phieu da thu va da huy
        if (status != null && status != PaymentStatus.PAID && status != PaymentStatus.CANCELLED) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, Map.of("status", "INVALID_FORMAT"));
        }
        Collection<PaymentStatus> statuses = status == null
                ? EnumSet.of(PaymentStatus.PAID, PaymentStatus.CANCELLED)
                : EnumSet.of(status);
        Instant fromTime = startOf(fromDate, ALL_TIME_START);
        Instant toTime = endOf(toDate, ALL_TIME_END);

        Page<PaymentResponse> page = toResponses(paymentRepository
                .history(statuses, type, method, cashierAccountId, fromTime, toTime, keyword, pageable));
        List<PaymentHistoryResponse.MethodTotal> totals = status == PaymentStatus.CANCELLED
                ? List.of()
                : paymentRepository.historyTotals(type, method, cashierAccountId, fromTime, toTime, keyword).stream()
                        .map(row -> new PaymentHistoryResponse.MethodTotal(
                                row.getMethod(), row.getTotal(), row.getCount()))
                        .toList();
        BigDecimal grandTotal = totals.stream()
                .map(PaymentHistoryResponse.MethodTotal::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new PaymentHistoryResponse(
                new PageResponse<>(page.getContent(), new PageResponse.PageMetadata(
                        page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages())),
                totals,
                grandTotal);
    }

    // UC-70, UC-73: dau ngay cua khoang loc (BR-111)
    // dau ngay (khong chon ngay thi lay gia tri mac dinh)
    private Instant startOf(LocalDate date, Instant fallback) {
        return date == null ? fallback : date.atStartOfDay(clock.getZone()).toInstant();
    }

    // UC-70, UC-73: cuoi ngay cua khoang loc (BR-111)
    // het ngay = dau ngay hom sau
    private Instant endOf(LocalDate date, Instant fallback) {
        return date == null ? fallback : date.plusDays(1).atStartOfDay(clock.getZone()).toInstant();
    }

    // UC-69 buoc 2: phieu thu cho thanh toan
    // phieu phi kham dang cho thu
    @Override
    @Transactional(readOnly = true)
    public Page<PaymentResponse> getPendingExaminationPayments(
            Pageable pageable
    ) {
        return toResponses(paymentRepository.findByStatusAndType(
                PaymentStatus.PENDING,
                PaymentType.EXAMINATION_FEE,
                pageable
        ));
    }

    // UC-70 buoc 5, UC-71 buoc 1: chi tiet 1 phieu thu kem bang ke ca luot (BR-27)
    // chi tiet 1 phieu thu
    @Override
    @Transactional(readOnly = true)
    public PaymentResponse getPaymentById(UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));
        // Luot dich vu thu tung phieu rieng: chi tiet chi hien noi dung cua chinh phieu nay, khong kem bang ke ca luot.
        boolean insured = visitRepository.findById(payment.getVisitId())
                .map(visit -> visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT)
                .orElse(false);
        return insured ? toResponse(payment).withVisitBill(visitBill(payment)) : toResponse(payment);
    }

    // UC-72 buoc 1-4: chi in phieu da thu / mien phi, tu lan 2 la ban sao, ghi audit (BR-37)
    // UC-72: chuan bi du lieu in phieu thu
    @Override
    @Transactional
    public ReceiptPrintResponse prepareReceiptPrint(UUID cashierAccountId, UUID paymentId) {
        // tim phieu thu
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));

        // chi in phieu da thu hoac mien phi (BR-37)
        if (payment.getStatus() != PaymentStatus.PAID && payment.getStatus() != PaymentStatus.FEE_EXEMPT) {
            throw new AppException(ErrorCode.PAYMENT_NOT_PAID, Map.of("status", payment.getStatus().name()));
        }

                // da in roi thi lan nay la ban sao; lan nao cung ghi log
        boolean reprint = auditLogService.hasAction(AuditLogAction.PRINT, PAYMENT_AUDIT_ENTITY, paymentId);
        Visit visit = visitRepository.findById(payment.getVisitId()).orElse(null);
        // ghi log in
        auditLogService.recordBusinessChange(
                cashierAccountId, AuditLogAction.PRINT, PAYMENT_AUDIT_ENTITY, paymentId,
                visit != null ? visit.getSovaovien() : null,
                Map.of("receiptNumber", String.valueOf(payment.getReceiptNumber()), "reprint", reprint),
                clock.instant());

        // ten thu ngan da thu
        String cashierName = payment.getCashierAccountId() == null
                ? null
                : staffAccountRepository.findById(payment.getCashierAccountId())
                        .map(StaffAccount::getFullName)
                        .orElse(null);
        // ten phong kham in tren dau phieu
        ClinicFacility facility = clinicFacilityRepository.findCurrent().orElse(null);

        // tra du lieu de FE dung phieu, STT chi co voi phi kham
        return new ReceiptPrintResponse(
                reprint,
                facility != null ? facility.getTenCskcb() : null,
                facility != null ? facility.getDiachi() : null,
                facility != null ? facility.getSodienthoai() : null,
                facility != null ? facility.getMaCskcb() : null,
                cashierName,
                visit != null ? visit.getDoituongbnLoai() : null,
                visit != null ? visit.getInsuranceCoverageRate() : null,
                queueNumberIssuedBy(payment, visit),
                toResponse(payment).withVisitBill(visitBill(payment)));
    }

    // UC-71 buoc 4-8: khoa phieu, BHYT chi thu sau ket luan, thu chung ca luot BHYT, xu ly sau thu (BR-15, BR-26, BR-36, BR-118)
    // UC-71: xac nhan thu tien (tien mat / chuyen khoan)
    @Override
    @Transactional
    public PaymentResponse confirmPayment(
            UUID cashierAccountId,
            UUID paymentId,
            ConfirmPaymentRequest request
    ) {
        // khoa phieu de 2 thu ngan khong xac nhan cung luc
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));

        // phieu da thu hoac da huy thi bao loi
        if (payment.getStatus() != PaymentStatus.PENDING) {
            throw new AppException(ErrorCode.PAYMENT_NOT_PENDING, Map.of(
                    "receiptNumber", payment.getReceiptNumber() != null
                            ? payment.getReceiptNumber()
                            : payment.getPaymentCode(),
                    "status", payment.getStatus().name()));
        }

        // luot BHYT chi thu sau khi bac si ket luan (muc huong da chot - BR-15, BR-26, BR-27)
        visitRepository.findById(payment.getVisitId())
                .filter(Visit::awaitsConclusionBeforePayment)
                .ifPresent(visit -> {
                    throw new AppException(ErrorCode.PAYMENT_AWAITS_CONCLUSION,
                            Map.of("paymentCode", payment.getPaymentCode()));
                });

        // luot BHYT thu 1 lan: lay luon cac phieu cho thu con lai cua luot (khoa tung phieu)
        List<Payment> companions = visitSettlement.companions(payment).stream()
                .map(other -> paymentRepository.findByIdForUpdate(other.getId()).orElse(other))
                .filter(other -> other.getStatus() == PaymentStatus.PENDING)
                .toList();

        // ghi nhan da thu: phuong thuc, thu ngan, so bien lai (moi phieu 1 so bien lai)
        for (Payment receipt : Stream.concat(Stream.of(payment), companions.stream()).toList()) {
            receipt.markAsPaid(request.paymentMethod(), cashierAccountId, receiptNumberOf(receipt));//set payment to "PAID"
            paymentRepository.save(receipt);
            // xu ly sau khi thu (dung chung voi PayOS): phi kham -> vao hang cho; phi CLS -> chia phong (BR-28)
            paymentCompletionService.completePaidReceipt(receipt, cashierAccountId);
        }

        return toResponse(payment);
    }

    // UC-71 buoc 7: so bien lai PT + ngay + ma phieu (BR-53)
    private String receiptNumberOf(Payment payment) {
        return "PT" + LocalDate.now(clock).format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + payment.getPaymentCode();
    }

    // UC-69, UC-70: du lieu di kem phieu (luot kham, benh nhan, phong, chi dinh) tai 1 lan cho ca trang
    // du lieu di kem phieu thu: luot kham, benh nhan, phong, chi dinh CLS (theo id)
    private record Lookups(
            Map<UUID, Visit> visits,
            Map<UUID, Patient> patients,
            Map<UUID, Room> rooms,
            Map<UUID, ParaclinicalOrderDetail> details,
            // phieu cho thu theo luot BHYT (gop thu 1 lan); luot khac khong co
            Map<UUID, List<Payment>> pendingByInsuredVisit
    ) {
    }

    // UC-69, UC-70: doi 1 trang phieu sang response
    // danh sach phieu: tai du lieu di kem cho ca trang trong vai cau truy van, khong goi DB rieng cho tung phieu
    private Page<PaymentResponse> toResponses(Page<Payment> payments) {
        List<Payment> content = payments.getContent();
        Map<UUID, Visit> visits = byId(visitRepository.findAllById(
                idsOf(content.stream().map(Payment::getVisitId))), Visit::getId);
        Map<UUID, Patient> patients = byId(patientRepository.findAllById(
                idsOf(visits.values().stream().map(Visit::getPatientId))), Patient::getId);
        Map<UUID, ParaclinicalOrderDetail> details = byId(paraclinicalOrderDetailRepository.findAllById(
                idsOf(content.stream().flatMap(payment -> orderDetailIdsOf(payment).stream()))),
                ParaclinicalOrderDetail::getId);
        Map<UUID, Room> rooms = byId(roomRepository.findAllById(idsOf(Stream.concat(
                visits.values().stream().map(Visit::getRoomId),
                details.values().stream().map(ParaclinicalOrderDetail::getRoomId)))), Room::getId);
        Lookups lookups = new Lookups(visits, patients, rooms, details, pendingByInsuredVisit(content, visits));
        return payments.map(payment -> toResponse(payment, lookups));
    }

    // UC-70, UC-71: doi 1 phieu sang response
    // doi 1 phieu thu sang dang tra ve (kem thong tin luot kham, benh nhan, cac dong thu)
    private PaymentResponse toResponse(Payment payment) {
        Map<UUID, Visit> visits = new HashMap<>();
        Map<UUID, Patient> patients = new HashMap<>();
        Map<UUID, Room> rooms = new HashMap<>();
        Visit visit = visitRepository.findById(payment.getVisitId()).orElse(null);
        if (visit != null) {
            visits.put(visit.getId(), visit);
            patientRepository.findById(visit.getPatientId()).ifPresent(patient -> patients.put(patient.getId(), patient));
            roomRepository.findById(visit.getRoomId()).ifPresent(room -> rooms.put(room.getId(), room));
        }
        Map<UUID, ParaclinicalOrderDetail> details = byId(
                paraclinicalOrderDetailRepository.findAllById(orderDetailIdsOf(payment)), ParaclinicalOrderDetail::getId);
        rooms.putAll(byId(roomRepository.findAllById(idsOf(
                details.values().stream().map(ParaclinicalOrderDetail::getRoomId))), Room::getId));
        return toResponse(payment, new Lookups(visits, patients, rooms, details,
                pendingByInsuredVisit(List.of(payment), visits)));
    }

    // UC-71 buoc 1: cac chi tiet chi dinh trong phieu CLS
    // chi dinh CLS cua cac dong thu (chi phieu thu phi CLS)
    private static List<UUID> orderDetailIdsOf(Payment payment) {
        if (payment.getType() != PaymentType.PARACLINICAL_FEE || payment.getItems() == null) {
            return List.of();
        }
        return payment.getItems().stream()
                .map(PaymentItem::getOrderDetailId)
                .filter(Objects::nonNull)
                .toList();
    }

    // UC-69, UC-70: gom id khong trung de truy van 1 lan
    private static Set<UUID> idsOf(Stream<UUID> ids) {
        return ids.filter(Objects::nonNull).collect(Collectors.toSet());
    }

    // UC-69, UC-70: tao bang tra theo id
    private static <T> Map<UUID, T> byId(Iterable<T> items, Function<T, UUID> idOf) {
        Map<UUID, T> result = new HashMap<>();
        for (T item : items) {
            result.put(idOf.apply(item), item);
        }
        return result;
    }

    // UC-69 -> UC-72: doi phieu sang response kem luot kham, benh nhan, phong
    private PaymentResponse toResponse(Payment payment, Lookups lookups) {
        Visit visit = lookups.visits().get(payment.getVisitId());
        Patient patient = visit != null ? lookups.patients().get(visit.getPatientId()) : null;
        Room room = visit != null && visit.getRoomId() != null ? lookups.rooms().get(visit.getRoomId()) : null;
        Map<UUID, ParaclinicalOrderDetail> details = lookups.details();
        Map<UUID, Room> performingRooms = lookups.rooms();

        List<PaymentItemResponse> itemResponses = new ArrayList<>();
        if (payment.getItems() != null) {
            for (PaymentItem item : payment.getItems()) {
                ParaclinicalOrderDetail detail = item.getOrderDetailId() != null
                        ? details.get(item.getOrderDetailId())
                        : null;
                Room performingRoom = detail != null && detail.getRoomId() != null
                        ? performingRooms.get(detail.getRoomId())
                        : null;
                itemResponses.add(new PaymentItemResponse(
                        item.getId(),
                        item.getServiceId(),
                        item.getServiceCodeSnapshot(),
                        item.getTenchidinh(),
                        item.getSoluong(),
                        item.getDongia(),
                        item.getThanhtien(),
                        item.getBhytChitra(),
                        item.getBenhnhanphaitra(),
                        performingRoom != null ? performingRoom.getRoomName() : null,
                        performingRoom != null ? performingRoom.getLocation() : null,
                        detail != null ? detail.getQueueNumber() : null
                ));
            }
        }

        String genderText = null;
        if (patient != null) {
            genderText = switch (patient.getGioitinh()) {
                case 1 -> "Nam";
                case 2 -> "Nữ";
                default -> "Khác";
            };
        }

        return new PaymentResponse(
                payment.getId(),
                payment.getPaymentCode(),
                payment.getVisitId(),
                visit != null ? visit.getSovaovien() : null,
                patient != null ? patient.getId() : null,
                patient != null ? patient.getHoten() : "—",
                patient != null ? patient.getMabenhnhan() : "—",
                patient != null && patient.getNgaysinh() != null ? patient.getNgaysinh().toString() : null,
                genderText,
                patient != null ? patient.getSodienthoai() : null,
                room != null ? room.getRoomName() : null,
                payment.getType(),
                payment.getStatus(),
                payment.getTotalAmount(),
                payment.getInsuranceTotalAmount(),
                payment.getPatientTotalAmount(),
                payment.getPaymentMethod(),
                payment.getReceiptNumber(),
                payment.getPaidAt(),
                payment.getCreatedAt(),
                payment.getNote(),
                payment.getPayosOrderCode(),
                payment.getPayosCheckoutUrl(),
                payment.getPayosQrCode(),
                itemResponses,
                payment.getStatus() == PaymentStatus.PENDING && visit != null
                        && visit.awaitsConclusionBeforePayment(),
                queueNumberIssuedBy(payment, visit),
                visit != null && visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT,
                collectGroup(payment, lookups),
                null
        );
    }

    // UC-69 buoc 2: gom cac phieu cho thu theo luot BHYT (BR-15)
    // luot BHYT: phieu cho thu cua cac luot BHYT co phieu dang cho thu trong danh sach (1 truy van)
    private Map<UUID, List<Payment>> pendingByInsuredVisit(List<Payment> payments, Map<UUID, Visit> visits) {
        Set<UUID> visitIds = idsOf(payments.stream()
                .filter(payment -> payment.getStatus() == PaymentStatus.PENDING)
                .map(Payment::getVisitId)
                .filter(id -> visits.get(id) != null
                        && visits.get(id).getDoituongbnLoai() == VisitDoituongbnLoai.BHYT));
        if (visitIds.isEmpty()) {
            return Map.of();
        }
        return paymentRepository.findByVisitIdInAndStatus(visitIds, PaymentStatus.PENDING).stream()
                .collect(Collectors.groupingBy(Payment::getVisitId));
    }

    // UC-69 buoc 2, UC-71 buoc 1: nhom thu chung ca luot BHYT (BR-15, BR-27)
    // cac phieu cho thu khac cua luot BHYT se thu chung voi phieu nay; null neu thu rieng
    private static PaymentResponse.CollectGroup collectGroup(Payment payment, Lookups lookups) {
        if (payment.getStatus() != PaymentStatus.PENDING) {
            return null;
        }
        List<Payment> companions = VisitSettlement.companionsOf(
                payment, lookups.pendingByInsuredVisit().getOrDefault(payment.getVisitId(), List.of()));
        if (companions.isEmpty()) {
            return null;
        }
        return new PaymentResponse.CollectGroup(
                VisitSettlement.total(payment, companions),
                companions.stream()
                        .map(other -> new PaymentResponse.GroupedReceipt(other.getId(), other.getPaymentCode(),
                                other.getType(), other.getPatientTotalAmount()))
                        .toList());
    }

    // UC-71 buoc 1, UC-72 buoc 2: bang ke ca luot kham, chia kham lam sang / can lam sang (BR-27)
    // UC-70, UC-72: hoa don gop ca luot kham (BHYT tinh tren tong luot kham - BR-27).
    // Lay moi dong thu chua huy cua cac phieu chua huy, chia nhom: kham lam sang / xet nghiem / CDHA / TDCN.
    private VisitBillResponse visitBill(Payment current) {
        List<Payment> payments = paymentRepository.findByVisitId(current.getVisitId()).stream()
                .filter(payment -> payment.getStatus() != PaymentStatus.CANCELLED)
                .sorted(Comparator.comparing((Payment payment) -> payment.getType() != PaymentType.EXAMINATION_FEE)
                        .thenComparing(Payment::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        Map<UUID, MedicalService> services = byId(medicalServiceRepository.findAllById(idsOf(payments.stream()
                .flatMap(payment -> payment.getItems().stream())
                .map(PaymentItem::getServiceId))), MedicalService::getId);

        // luot BHYT thu 1 lan cuoi cung: cac phieu cung trang thai voi phieu nay (cung cho thu / cung da thu)
        // la thu chung 1 lan; luot dich vu thi chi phieu nay
        boolean insured = visitRepository.findById(current.getVisitId())
                .map(visit -> visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT)
                .orElse(false);
        boolean currentSettled = isSettled(current.getStatus());
        java.util.function.Predicate<Payment> collectedTogether = payment -> payment.getId().equals(current.getId())
                || (insured && isSettled(payment.getStatus()) == currentSettled);

        List<VisitBillResponse.Line> lines = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal insurance = BigDecimal.ZERO;
        BigDecimal patient = BigDecimal.ZERO;
        BigDecimal currentAmount = BigDecimal.ZERO;
        for (Payment payment : payments) {
            boolean together = collectedTogether.test(payment);
            for (PaymentItem item : payment.getItems()) {
                if (item.isCancelled()) {
                    continue;
                }
                MedicalService service = services.get(item.getServiceId());
                MedicalServiceType group = payment.getType() == PaymentType.EXAMINATION_FEE || service == null
                        ? MedicalServiceType.EXAMINATION
                        : service.getType();
                lines.add(new VisitBillResponse.Line(
                        item.getId(), group, item.getServiceCodeSnapshot(), item.getTenchidinh(), item.getSoluong(),
                        item.getDongia(), item.getThanhtien(), item.getBhytChitra(), item.getBenhnhanphaitra(),
                        payment.getId(), payment.getPaymentCode(), payment.getReceiptNumber(), payment.getStatus(),
                        together));
                if (together) {
                    currentAmount = currentAmount.add(zeroIfNull(item.getBenhnhanphaitra()));
                }
                total = total.add(zeroIfNull(item.getThanhtien()));
                insurance = insurance.add(zeroIfNull(item.getBhytChitra()));
                patient = patient.add(zeroIfNull(item.getBenhnhanphaitra()));
            }
        }
        return new VisitBillResponse(lines, total, insurance, patient, currentAmount);
    }

    // UC-71, UC-72: phieu da thu hoac mien phi
    // STT chi kem phieu phi kham da cap no (I1-D48); luot BHYT co STT tu luc dang ky, thu cuoi khong cap so moi
    private static Integer queueNumberIssuedBy(Payment payment, Visit visit) {
        if (visit == null || payment.getType() != PaymentType.EXAMINATION_FEE
                || visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT) {
            return null;
        }
        return visit.getQueueNumber();
    }

    private static boolean isSettled(PaymentStatus status) {
        return status == PaymentStatus.PAID || status == PaymentStatus.FEE_EXEMPT;
    }

    // UC-71, UC-72: tien null thi tinh la 0
    private static BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
