package clinic.backend.service.impl;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import clinic.backend.dto.request.SaveParaclinicalResultRequest;
import clinic.backend.dto.response.ParaclinicalResultResponse;
import clinic.backend.entity.ImagingResult;
import clinic.backend.entity.ImagingResultImage;
import clinic.backend.entity.LabParameter;
import clinic.backend.entity.LabReferenceRange;
import clinic.backend.entity.LabResult;
import clinic.backend.entity.LabResultItem;
import clinic.backend.entity.MedicalService;
import clinic.backend.entity.ParaclinicalOrder;
import clinic.backend.entity.ParaclinicalOrderDetail;
import clinic.backend.entity.Patient;
import clinic.backend.entity.ServiceLabParameter;
import clinic.backend.entity.StaffAccount;
import clinic.backend.entity.Visit;
import clinic.backend.enums.AuditLogAction;
import clinic.backend.enums.ErrorCode;
import clinic.backend.enums.LabParameterValueType;
import clinic.backend.enums.LabReferenceType;
import clinic.backend.enums.MedicalServiceType;
import clinic.backend.enums.ParaclinicalOrderDetailStatus;
import clinic.backend.enums.ResultForm;
import clinic.backend.enums.VisitDoituongbnLoai;
import clinic.backend.exceptions.AppException;
import clinic.backend.repository.ClinicFacilityRepository;
import clinic.backend.repository.DepartmentRepository;
import clinic.backend.repository.ImagingResultImageRepository;
import clinic.backend.repository.ImagingResultRepository;
import clinic.backend.repository.LabParameterRepository;
import clinic.backend.repository.LabReferenceRangeRepository;
import clinic.backend.repository.LabResultRepository;
import clinic.backend.repository.MedicalRecordRepository;
import clinic.backend.repository.MedicalServiceRepository;
import clinic.backend.repository.ParaclinicalOrderDetailRepository;
import clinic.backend.repository.PatientRepository;
import clinic.backend.repository.RoomRepository;
import clinic.backend.repository.ServiceGroupRepository;
import clinic.backend.repository.ServiceLabParameterRepository;
import clinic.backend.repository.StaffAccountRepository;
import clinic.backend.repository.VisitRepository;
import clinic.backend.service.AuditLogService;
import clinic.backend.service.ParaclinicalProgressService;
import clinic.backend.service.ParaclinicalResultService;
import clinic.backend.service.TechnicianQueueService;
import clinic.backend.service.ResultImageStorage;
import clinic.backend.utils.UuidV7Generator;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// UC-67 nhap / gui ket qua CLS, UC-68 in phieu ket qua (BR-29, BR-102 -> BR-105)
// UC-67 nhap ket qua CLS + UC-68 ghi nhan in phieu
// KTV nhap tay, chi KTV thuc hien duoc sua, gui roi thi khoa (BR-29)
@Slf4j
@Service
@RequiredArgsConstructor
public class ParaclinicalResultServiceImpl implements ParaclinicalResultService {

    private static final String AUDIT_ENTITY = "paraclinical_order_details";
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String EMERGENCY = "cấp cứu";
    // anh ket qua: toi da 10 anh, moi anh 10 MB, chi JPG / PNG (quyet dinh 16/11/2026)
    // phieu co anh tren mau in (noi soi, sieu am): bat buoc it nhat 1 anh; cac phieu khac khong co anh, khong link PACS
    static final Set<ResultForm> IMAGE_FORMS = EnumSet.of(ResultForm.ENDOSCOPY, ResultForm.ULTRASOUND);
    static final int MAX_IMAGES = 10;
    static final long MAX_IMAGE_BYTES = 10L * 1024 * 1024;

    private final ParaclinicalOrderDetailRepository orderDetailRepository;
    private final LabResultRepository labResultRepository;
    private final ImagingResultRepository imagingResultRepository;
    private final ImagingResultImageRepository imageRepository;
    private final ResultImageStorage resultImageStorage;
    private final MedicalServiceRepository medicalServiceRepository;
    private final ServiceGroupRepository serviceGroupRepository;
    private final ServiceLabParameterRepository serviceLabParameterRepository;
    private final LabParameterRepository labParameterRepository;
    private final LabReferenceRangeRepository labReferenceRangeRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final VisitRepository visitRepository;
    private final PatientRepository patientRepository;
    private final StaffAccountRepository staffAccountRepository;
    private final RoomRepository roomRepository;
    private final DepartmentRepository departmentRepository;
    private final ClinicFacilityRepository clinicFacilityRepository;
    private final ParaclinicalProgressService paraclinicalProgressService;
    private final AuditLogService auditLogService;
    private final TechnicianQueueService technicianQueueService;
    private final ObjectMapper objectMapper;
    private final UuidV7Generator ids;
    private final Clock clock;

    // UC-67 buoc 1-2: mo phieu nhap ket qua cua 1 dich vu
    // [UC-67 buoc 2-17] MO PHIEU: tai phieu ket qua de xem / nhap (GET /paraclinical-results/{id})
    // resultFormOf lấy dữ liệu form trong load detail
    @Override
    @Transactional(readOnly = true)
    public ParaclinicalResultResponse get(UUID technicianAccountId, UUID orderDetailId) {
        //tim thoe dich vu
        ParaclinicalOrderDetail detail = findDetail(orderDetailId);
        if (technicianAccountId.equals(detail.getPerformerAccountId())) {
            return toResponse(load(detail), technicianAccountId);
        }
        // tab "Da hoan thanh": KTV cung phong xem chi doc ca da gui ket qua (khong sua, khong in)
        if (detail.getStatus() == ParaclinicalOrderDetailStatus.COMPLETED
                && technicianQueueService.isRoomMember(detail.getRoomId(), technicianAccountId)) {
            return toResponse(load(detail), technicianAccountId, false);
        }
        throw new AppException(ErrorCode.ACCESS_DENIED);
    }

    // UC-55: bac si xem ket qua da gui (chi doc)
    @Override
    @Transactional(readOnly = true)
    // bac si xem ket qua da gui (chi xem)
    public ParaclinicalResultResponse viewForDoctor(UUID doctorAccountId, UUID orderDetailId) {
        Context context = load(orderDetailId);
        boolean ownOrder = doctorAccountId.equals(context.order().getDoctorAccountId());
        boolean ownVisit = context.visit().map(visit -> doctorAccountId.equals(visit.getDoctorAccountId())).orElse(false);
        if (!ownOrder && !ownVisit) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
        if (context.detail().getStatus() != ParaclinicalOrderDetailStatus.COMPLETED) {
            throw new AppException(ErrorCode.RESULT_NOT_SUBMITTED);
        }
        return toResponse(context, doctorAccountId, false);
    }

    // UC-67 AF-01: luu nhap, khong khoa ket qua
    // [UC-67 buoc 24-25] LUU NHAP: luu do dang, khong bat nhap du, sua lai duoc (PUT .../draft)
    @Override
    @Transactional
    public ParaclinicalResultResponse saveDraft(
            UUID technicianAccountId, UUID orderDetailId, SaveParaclinicalResultRequest request) {
        Context context = load(orderDetailId);
        requireEditableBy(context, technicianAccountId);
        Instant now = clock.instant();
        record(context, technicianAccountId, request, false, now);
        audit(technicianAccountId, context.detail(), "SAVE_RESULT_DRAFT", now);
        return toResponse(load(orderDetailId), technicianAccountId);
    }

    // UC-67 buoc 5-10: kiem tra, khoa ket qua, dich vu hoan thanh, du ket qua thi luot cho ket luan (BR-28, BR-29)
    // [UC-67 buoc 26-51] GUI KET QUA: kiem tra du -> luu + khoa -> dich vu hoan thanh -> (xong het) luot cho ket luan
    @Override
    @Transactional
    public ParaclinicalResultResponse submit(
            UUID technicianAccountId, UUID orderDetailId, SaveParaclinicalResultRequest request) {
        // tai du lieu phieu: dich vu, phieu chi dinh
        Context context = load(orderDetailId);
        // dich vu chua o trang thai cho ket qua -> RESULT_NOT_EDITABLE (409)
        requireEditableBy(context, technicianAccountId);
        Instant now = clock.instant();
        validateForSubmit(context, request);
        // ghi nội dung kết quả CLS của một dòng dịch vụ vào DB
        record(context, technicianAccountId, request, true, now);

        // dich vu -> HOAN THANH (buoc 45)
        ParaclinicalOrderDetail detail = context.detail();
        detail.completeWithResult(technicianAccountId, now);
        orderDetailRepository.save(detail);
        context.visit().ifPresent(paraclinicalProgressService::moveToConclusionIfDone);
        audit(technicianAccountId, detail, "SUBMIT_RESULT", now);
        return toResponse(load(orderDetailId), technicianAccountId);
    }

    // UC-68: chi in ket qua da gui, tang so lan in, tu lan 2 la ban sao (BR-29)
    // [UC-68] GHI NHAN IN PHIEU: chi in ket qua da gui, chi KTV thuc hien; tang so lan in + ghi log PRINT
    @Override
    @Transactional
    public ParaclinicalResultResponse recordPrint(UUID technicianAccountId, UUID orderDetailId) {
        Context context = load(orderDetailId);
        requirePerformer(context.detail(), technicianAccountId);
        Instant now = clock.instant();
        // chi in ket qua da gui, chi KTV thuc hien duoc in, phai co thong tin co so de in tieu de
        if (!isSubmitted(context)) {
            throw new AppException(ErrorCode.RESULT_NOT_SUBMITTED);
        }
        if (clinicFacilityRepository.findCurrent().isEmpty()) {
            throw new AppException(ErrorCode.CLINIC_FACILITY_NOT_CONFIGURED);
        }
        if (context.isLab()) {
            LabResult result = labResultRepository.findByOrderDetailId(orderDetailId)
                    .filter(LabResult::isSubmitted)
                    .orElseThrow(() -> new AppException(ErrorCode.RESULT_NOT_SUBMITTED));
            result.recordPrint(now);
            labResultRepository.save(result);
        } else {
            ImagingResult result = imagingResultRepository.findByOrderDetailId(orderDetailId)
                    .filter(ImagingResult::isSubmitted)
                    .orElseThrow(() -> new AppException(ErrorCode.RESULT_NOT_SUBMITTED));
            result.recordPrint(now);
            imagingResultRepository.save(result);
        }
        auditLogService.recordBusinessChange(technicianAccountId, AuditLogAction.PRINT, AUDIT_ENTITY,
                orderDetailId, context.detail().getMachidinh(), Map.of("action", "PRINT_RESULT"), now);
        return toResponse(load(orderDetailId), technicianAccountId);
    }

    // UC-67 buoc 3-4: tai anh ket qua len Cloudinary (BR-105)
    // tai anh len (UC-67): kiem tra -> day len Cloudinary -> luu link vao DB
    @Override
    @Transactional
    public ParaclinicalResultResponse uploadImage(
            UUID technicianAccountId, UUID orderDetailId, String fileName, String contentType, byte[] content,
            String caption) {
        Context context = load(orderDetailId);
        requireEditableBy(context, technicianAccountId);
        // xet nghiem khong co anh; phieu chan doan khong co anh tren mau in (X-quang, CT, MRI, dien tim) cung khong
        if (context.isLab()) {
            throw new AppException(ErrorCode.RESULT_IMAGE_INVALID, Map.of("file", "LAB_RESULT"));
        }
        if (!IMAGE_FORMS.contains(context.form())) {
            throw new AppException(ErrorCode.RESULT_IMAGE_INVALID, Map.of("file", "FORM_WITHOUT_IMAGES"));
        }
        if (!resultImageStorage.isConfigured()) {
            throw new AppException(ErrorCode.FILE_STORAGE_NOT_CONFIGURED);
        }
        String type = imageType(contentType, content);
        if (content.length > MAX_IMAGE_BYTES) {
            throw new AppException(ErrorCode.RESULT_IMAGE_INVALID, Map.of("file", "TOO_LARGE"));
        }

        Instant now = clock.instant();
        ParaclinicalOrderDetail detail = context.detail();
        // chua co ket qua nhap thi tao ban nhap de gan anh vao
        ImagingResult result = imagingResultRepository.findByOrderDetailId(detail.getId())
                .orElseGet(() -> imagingResultRepository.save(ImagingResult.start(ids.next(), now, detail.getId(),
                        technicianAccountId, detail.getMachidinh(), context.order().getChandoansobo())));
        List<ImagingResultImage> images = imageRepository.findByImagingResultIdOrderByDisplayOrderAsc(result.getId());
        if (images.size() >= MAX_IMAGES) {
            throw new AppException(ErrorCode.RESULT_IMAGE_LIMIT_REACHED);
        }
        int nextOrder = images.stream().map(ImagingResultImage::getDisplayOrder).filter(Objects::nonNull)
                .max(Integer::compare).orElse(0) + 1;

        UUID imageId = ids.next();
        String publicId = resultImageStorage.folder() + "/" + imageId;
        String url = resultImageStorage.upload(publicId, content, type);
        // loi DB sau khi da up thi xoa anh tren Cloudinary cho khoi rac
        afterRollback(() -> resultImageStorage.delete(publicId));

        imageRepository.save(ImagingResultImage.uploaded(imageId, result.getId(), url, safeFileName(fileName), type,
                sha256(content), technicianAccountId, now, nextOrder, trimTo(caption, 255)));
        audit(technicianAccountId, detail, "UPLOAD_RESULT_IMAGE", now);
        return toResponse(load(orderDetailId), technicianAccountId);
    }

    // UC-67 buoc 3: xoa anh khi ket qua chua gui (BR-105)
    // xoa anh (UC-67): chi khi ket qua chua gui
    @Override
    @Transactional
    public ParaclinicalResultResponse deleteImage(UUID technicianAccountId, UUID orderDetailId, UUID imageId) {
        Context context = load(orderDetailId);
        requireEditableBy(context, technicianAccountId);
        ImagingResult result = imagingResultRepository.findByOrderDetailId(orderDetailId)
                .orElseThrow(() -> new AppException(ErrorCode.RESULT_IMAGE_NOT_FOUND));
        ImagingResultImage image = imageRepository.findByIdAndImagingResultId(imageId, result.getId())
                .orElseThrow(() -> new AppException(ErrorCode.RESULT_IMAGE_NOT_FOUND));
        imageRepository.delete(image);
        audit(technicianAccountId, context.detail(), "DELETE_RESULT_IMAGE", clock.instant());
        // DB xoa xong moi xoa tren Cloudinary; xoa loi thi chi ghi log
        String publicId = publicIdOf(image.getHinhanh());
        afterCommit(() -> {
            try {
                resultImageStorage.delete(publicId);
            } catch (RuntimeException exception) {
                log.warn("Result image left in the file storage [imageId={}]", imageId);
            }
        });
        return toResponse(load(orderDetailId), technicianAccountId);
    }

    // UC-67 buoc 4: kiem tra noi dung tep la JPG / PNG that (BR-105)
    // chi nhan JPG / PNG: kiem ca content type lan noi dung file (magic bytes)
    private static String imageType(String contentType, byte[] content) {
        if (content == null || content.length == 0) {
            throw new AppException(ErrorCode.RESULT_IMAGE_INVALID, Map.of("file", "EMPTY"));
        }
        boolean png = content.length > 8 && (content[0] & 0xFF) == 0x89 && content[1] == 'P' && content[2] == 'N'
                && content[3] == 'G';
        boolean jpeg = content.length > 3 && (content[0] & 0xFF) == 0xFF && (content[1] & 0xFF) == 0xD8
                && (content[2] & 0xFF) == 0xFF;
        if ("image/png".equals(contentType) && png) {
            return "image/png";
        }
        if (("image/jpeg".equals(contentType) || "image/jpg".equals(contentType)) && jpeg) {
            return "image/jpeg";
        }
        throw new AppException(ErrorCode.RESULT_IMAGE_INVALID, Map.of("file", "TYPE"));
    }

    // UC-67 buoc 4: ten tep an toan khi luu
    // lay ten file (bo duong dan), toi da 255 ky tu
    private static String safeFileName(String fileName) {
        String name = fileName == null ? "" : fileName.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).strip();
        return name.isEmpty() ? "anh" : trimTo(name, 255);
    }

    // UC-67: cat chuoi theo do dai toi da
    private static String trimTo(String text, int max) {
        String value = trim(text);
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }

    // UC-67 buoc 4: ma bam SHA-256 cua anh
    // ma bam noi dung anh
    private static String sha256(byte[] content) {
        try {
            return java.util.HexFormat.of().formatHex(
                    java.security.MessageDigest.getInstance("SHA-256").digest(content));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // UC-67: lay public id Cloudinary tu link anh (de xoa anh)
    // link Cloudinary .../image/upload/v123/<public_id>.png -> <public_id>
    static String publicIdOf(String url) {
        String path = url.substring(url.indexOf("/upload/") + "/upload/".length());
        path = path.replaceFirst("^v\\d+/", "");
        int dot = path.lastIndexOf('.');
        return dot > 0 ? path.substring(0, dot) : path;
    }

    // UC-67: chi chay viec Cloudinary sau khi luu DB thanh cong
    // chay sau khi transaction commit thanh cong
    private static void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    // UC-67: luu DB loi thi xoa anh vua tai len Cloudinary
    // chay khi transaction bi rollback (vd xoa anh vua up)
    private void afterRollback(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) {
                    try {
                        action.run();
                    } catch (RuntimeException exception) {
                        log.warn("Uploaded result image could not be removed after a rollback");
                    }
                }
            }
        });
    }

    // ---- tai du lieu -------------------------------------------------------------------------------------------

    // UC-67, UC-68: du lieu cua 1 dich vu (chi dinh, phieu, dich vu, luot kham, ket qua)
    // goi du lieu dung chung cho 1 phieu: chi tiet chi dinh, phieu, dich vu, mau phieu, luot kham, benh nhan
    private record Context(ParaclinicalOrderDetail detail, ParaclinicalOrder order, MedicalService service,
                           ResultForm form, Optional<Visit> visit, Optional<Patient> patient) {

        // UC-67: phieu xet nghiem hay CDHA / TDCN (BR-102, BR-103)
        boolean isLab() {
            return form == ResultForm.LAB;
        }
    }

    // UC-67, UC-68: tai du lieu theo id chi tiet chi dinh
    // tai Context tu id chi tiet chi dinh: dich vu, phieu chi dinh, luot kham, benh nhan (khong co -> loi 404)
    private Context load(UUID orderDetailId) {
        return load(findDetail(orderDetailId));
    }

    // UC-67, UC-68: chi tiet chi dinh khong ton tai thi bao loi
    private ParaclinicalOrderDetail findDetail(UUID orderDetailId) {
        return orderDetailRepository.findById(orderDetailId)
                .orElseThrow(() -> new AppException(ErrorCode.PARACLINICAL_SERVICE_NOT_FOUND));
    }

    // UC-67, UC-68: tai du lieu cua 1 chi tiet chi dinh
    // tìm dịch vụ và xác định mẫu
    // thong tin chi tiet trong phieu
    private Context load(ParaclinicalOrderDetail detail) {

        MedicalService service = medicalServiceRepository.findById(detail.getServiceId())
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_FOUND));
        ParaclinicalOrder order = detail.getOrder();
        Optional<Visit> visit = medicalRecordRepository.findById(order.getMedicalRecordId())
                .flatMap(record -> visitRepository.findById(record.getVisitId()));
        Optional<Patient> patient = visit.flatMap(found -> patientRepository.findById(found.getPatientId()));
        return new Context(detail, order, service, resultFormOf(service), visit, patient);
    }

    // UC-67 buoc 2: chon loai phieu theo dịch vụ (xet nghiem, X-quang, CT, MRI, sieu am, noi soi, dien tim)
    // TBD: danh muc dich vu chua co truong mau phieu nen chon theo loai + ten dich vu
    // chon MAU PHIEU theo loai dich vu: xet nghiem / sieu am / noi soi / dien tim / MRI / CT / X-quang (theo ten)
    static ResultForm resultFormOf(MedicalService service) {
        if (service.getType() == MedicalServiceType.LAB) {
            return ResultForm.LAB;
        }
        String name = fold(service.getTenchidinh());
        if (name.contains("sieu am")) {
            return ResultForm.ULTRASOUND;
        }
        if (name.contains("noi soi")) {
            return ResultForm.ENDOSCOPY;
        }
        if (name.contains("dien tim") || name.contains("dien tam do") || name.matches(".*\\becg\\b.*")) {
            return ResultForm.ECG;
        }
        if (name.contains("cong huong tu") || name.matches(".*\\bmri\\b.*")) {
            return ResultForm.MRI;
        }
        if (name.contains("cat lop") || name.matches(".*\\bct\\b.*")) {
            return ResultForm.CT;
        }
        return ResultForm.XRAY;
    }

    // UC-67 buoc 2: bo dau tieng Viet de so ten dich vu
    // chuyen chu thuong + bo dau tieng Viet de so tu khoa trong ten dich vu ("Sieu am" -> "sieu am")
    private static String fold(String text) {
        String lower = text == null ? "" : text.toLowerCase(Locale.ROOT).replace('đ', 'd');
        return Normalizer.normalize(lower, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    }

    // ---- quy tac -----------------------------------------------------------------------------------------------

    // UC-67 buoc 6: chua gui, dung KTV thuc hien, dich vu dang cho ket qua (BR-29)
    // KIEM TRA QUYEN SUA (buoc 29-37): chua gui (BR-29), dung KTV thuc hien, dich vu dang cho ket qua
    private void requireEditableBy(Context context, UUID technicianAccountId) {
        ParaclinicalOrderDetail detail = context.detail();
        requirePerformer(detail, technicianAccountId);
        if (isSubmitted(context)) {
            throw new AppException(ErrorCode.RESULT_ALREADY_SUBMITTED);
        }
        if (!detail.awaitsResultFrom(technicianAccountId)) {
            throw new AppException(ErrorCode.RESULT_NOT_EDITABLE);
        }
    }

    // UC-67, UC-68: chi KTV thuc hien dich vu (BR-29)
    private static void requirePerformer(ParaclinicalOrderDetail detail, UUID technicianAccountId) {
        if (!technicianAccountId.equals(detail.getPerformerAccountId())) {
            throw new AppException(ErrorCode.ACCESS_DENIED);
        }
    }

    // UC-67, UC-68: ket qua da gui chua (BR-29)
    // ket qua cua dich vu nay da GUI chua (tim trong bang xet nghiem hoac hinh anh)
    private boolean isSubmitted(Context context) {
        UUID detailId = context.detail().getId();
        return context.isLab()
                ? labResultRepository.findByOrderDetailId(detailId).map(LabResult::isSubmitted).orElse(false)
                : imagingResultRepository.findByOrderDetailId(detailId).map(ImagingResult::isSubmitted).orElse(false);
    }

    // UC-67 buoc 6: noi soi, sieu am phai co it nhat 1 anh (BR-105)
    // ket qua hinh anh cua dich vu nay da co anh tai len chua
    private boolean hasImages(Context context) {
        return imagingResultRepository.findByOrderDetailId(context.detail().getId())
                .map(result -> !imageRepository.findByImagingResultIdOrderByDisplayOrderAsc(result.getId()).isEmpty())
                .orElse(false);
    }

    // UC-67 buoc 6: kiem tra truoc khi gui (BR-102, BR-103, BR-104, BR-105)
    // KIEM TRA DU LIEU KHI GUI (buoc 38-40): chi so bat buoc, so hop le, mo ta, ky thuat (CT/MRI), ket luan
    private void validateForSubmit(Context context, SaveParaclinicalResultRequest request) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (context.isLab()) {
            Map<String, String> values = Objects.requireNonNullElse(request.values(), Map.of());
            for (LabRow row : labRows(context)) {
                String value = trim(values.get(row.parameter().getCode()));
                if (value == null) {
                    if (row.link().isRequired()) {
                        errors.put("value:" + row.parameter().getCode(), "Vui lòng nhập kết quả");
                    }
                } else if (row.parameter().getValueType() == LabParameterValueType.NUMERIC && parseNumber(value) == null) {
                    errors.put("value:" + row.parameter().getCode(), "Kết quả phải là số");
                } else if (row.parameter().getValueType() == LabParameterValueType.QUALITATIVE
                        && !row.parameter().allowedValueList().contains(value)) {
                    // dinh tinh: chi nhan gia tri trong danh muc cua chi so (lab_parameters.allowed_values)
                    errors.put("value:" + row.parameter().getCode(), "Kết quả không nằm trong danh sách cho phép");
                }
            }
        } else {
            // moi phieu mo ta (ca noi soi, dien tim) chi co 1 o mo ta tu do, khong chia tung vi tri:
            // co nguoi khong soi / khong do het cac vi tri nen khong bat buoc tung muc (giong FE)
            if (trim(request.description()) == null) {
                errors.put("description", "Vui lòng nhập mô tả kết quả");
            }
            if (List.of(ResultForm.CT, ResultForm.MRI).contains(context.form()) && trim(request.technique()) == null) {
                errors.put("technique", "Vui lòng nhập kỹ thuật");
            }
            // noi soi, sieu am: bat buoc it nhat 1 anh (Cloudinary); phieu khac khong co anh
            if (IMAGE_FORMS.contains(context.form()) && !hasImages(context)) {
                errors.put("images", "Vui lòng tải lên ít nhất 1 ảnh kết quả");
            }
        }
        // xet nghiem: bat buoc gio nhan mau khi gui (giong FE); luu nhap thi duoc de trong
        if (context.isLab() && request.receivedAt() == null) {
            errors.put("receivedAt", "Vui lòng nhập thời gian nhận mẫu");
        }
        if (trim(request.conclusion()) == null) {
            errors.put("conclusion", "Vui lòng nhập kết luận");
        }
        if (!errors.isEmpty()) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED, errors);
        }
    }

    // ---- ghi du lieu -------------------------------------------------------------------------------------------

    // UC-67 buoc 9 / AF-01: luu ket qua (dung chung luu nhap va gui; BR-104 gio nhan mau)
    // [UC-67 buoc 44] LUU KET QUA: dung chung nhap (submit=false) va gui (submit=true); chua co thi tao, co roi thi sua
    private void record(Context context, UUID technicianAccountId, SaveParaclinicalResultRequest request,
                        boolean submit, Instant now) {
        ParaclinicalOrderDetail detail = context.detail();
        // gio nhan mau xet nghiem khong duoc o tuong lai (luu nhap va gui deu kiem tra)
        if (context.isLab() && request.receivedAt() != null && request.receivedAt().isAfter(now)) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED,
                    Map.of("receivedAt", "Giờ nhận mẫu không được sau thời điểm hiện tại"));
        }
        // BR-104: gio nhan mau khong truoc thoi diem chi dinh (so theo phut, o nhap chi co den phut)
        if (context.isLab() && request.receivedAt() != null && detail.getNgaychidinh() != null
                && request.receivedAt().isBefore(detail.getNgaychidinh().truncatedTo(ChronoUnit.MINUTES))) {
            throw new AppException(ErrorCode.REQUEST_VALIDATION_FAILED,
                    Map.of("receivedAt", "Giờ nhận mẫu không được trước thời điểm chỉ định"));
        }
        // chan doan so bo bac si ghi luc chi dinh (UC-49) -> in len phieu ket qua
        String diagnosis = context.order().getChandoansobo();

        if (context.isLab()) {
            // tim ket qua cua dich vu nay; chua co (lan dau) thi tao moi, da co nhap thi dung lai
            LabResult result = labResultRepository.findByOrderDetailId(detail.getId())
                    .orElseGet(() -> LabResult.start(ids.next(), now, detail.getId(), technicianAccountId,
                            detail.getMachidinh(), diagnosis));
            // ghi: gio nhan mau, ket luan, gia tri tung chi so (kem cao/thap theo khoang tham chieu)
            result.record(request.receivedAt(), trim(request.conclusion()),
                    labValues(context, request), now);
            if (submit) {
                result.submit(now);
            }
            labResultRepository.save(result);
        } else {
            ImagingResult result = imagingResultRepository.findByOrderDetailId(detail.getId())
                    .orElseGet(() -> ImagingResult.start(ids.next(), now, detail.getId(), technicianAccountId,
                            detail.getMachidinh(), diagnosis));
            // ghi noi dung phieu: ky thuat, mo ta, cac muc mo ta (luu dang JSON), ket luan, de nghi,
            // bac si doc ket qua (khong con link PACS)
            result.record(new ImagingResult.Content(
                    trim(request.technique()), trim(request.description()), sectionsJson(request.sections()),
                    trim(request.conclusion()), null, null,
                    trim(request.readingDoctor())), now);
            if (submit) {
                result.submit(now);
            }
            ImagingResult saved = imagingResultRepository.save(result);
            // luu chu thich anh gui kem
            if (request.imageCaptions() != null && !request.imageCaptions().isEmpty()) {
                imageRepository.findByImagingResultIdOrderByDisplayOrderAsc(saved.getId()).stream()
                        .filter(image -> request.imageCaptions().containsKey(image.getId()))
                        .forEach(image -> image.changeCaption(trimTo(request.imageCaptions().get(image.getId()), 255)));
            }
        }
    }

    // UC-67 buoc 3: gia tri tung chi so xet nghiem kem danh gia (BR-103, BR-133)
    // doi gia tri KTV nhap thanh danh sach chi so xet nghiem de luu (kem don vi, khoang tham chieu, cao/thap)
    private List<LabResultItem.Value> labValues(Context context, SaveParaclinicalResultRequest request) {
        Map<String, String> values = Objects.requireNonNullElse(request.values(), Map.of());
        String groupLabel = serviceGroupRepository.findById(Objects.requireNonNullElse(
                        context.service().getServiceGroupId(), new UUID(0, 0)))
                .map(group -> group.getServiceGroupName()).orElse(null);
        List<LabResultItem.Value> rows = new ArrayList<>();
        for (LabRow row : labRows(context)) {
            String text = trim(values.get(row.parameter().getCode()));
            if (text == null) {
                continue;
            }
            BigDecimal number = row.parameter().getValueType() == LabParameterValueType.NUMERIC ? parseNumber(text) : null;
            String qualitative = row.parameter().getValueType() == LabParameterValueType.QUALITATIVE ? text : null;
            rows.add(new LabResultItem.Value(
                    ids.next(), row.link().getId(), row.parameter().getCode(), row.parameter().getName(),
                    row.parameter().getUnit(), referenceText(row.range()), text, number, qualitative,
                    interpret(row.parameter(), row.range(), text), row.link().getDisplayOrder(),
                    row.link().getSectionName(), Objects.requireNonNullElse(row.link().getGroupName(),
                    context.service().getTenchidinh()), groupLabel));
        }
        return rows;
    }

    // UC-67: luu cac muc mo ta dang JSON
    // gom cac muc mo ta (gan, than, lach...) thanh 1 chuoi JSON de luu vao 1 cot
    private String sectionsJson(Map<String, String> sections) {
        if (sections == null || sections.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(sections);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Cannot write the result sections", exception);
        }
    }

    // UC-67: doc lai cac muc mo ta tu JSON
    // doc nguoc chuoi JSON cac muc mo ta ra Map de tra ve FE
    private Map<String, String> sectionsOf(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, new TypeReference<LinkedHashMap<String, String>>() { });
        } catch (JsonProcessingException exception) {
            return null;
        }
    }

    // UC-67, UC-68: ghi nhat ky gui / in ket qua (BR-42)
    // ghi log thao tac tren chi dinh (SAVE_RESULT_DRAFT / SUBMIT_RESULT) vao audit_logs
    private void audit(UUID actor, ParaclinicalOrderDetail detail, String action, Instant now) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("action", action);
        values.put("status", detail.getStatus().name());
        auditLogService.recordBusinessChange(actor, AuditLogAction.UPDATE, AUDIT_ENTITY, detail.getId(),
                detail.getMachidinh(), values, now);
    }

    // ---- chi so xet nghiem va khoang tham chieu ----------------------------------------------------------------

    // UC-67 buoc 2: 1 dong chi so xet nghiem cua dich vu
    // 1 dong chi so xet nghiem: lien ket dich vu-chi so, chi so, khoang tham chieu ap dung
    private record LabRow(ServiceLabParameter link, LabParameter parameter, LabReferenceRange range) {
    }

    // UC-67 buoc 2: cac chi so cua dich vu xet nghiem (BR-132)
    // lay cac chi so cua dich vu xet nghiem + khoang tham chieu hop voi benh nhan (truy van theo lo)
    private List<LabRow> labRows(Context context) {
        List<ServiceLabParameter> links = serviceLabParameterRepository
                .findAllByServiceIdOrderByDisplayOrderAsc(context.service().getId()).stream()
                .filter(ServiceLabParameter::isActive)
                .toList();
        Map<UUID, LabParameter> parameters = labParameterRepository
                .findAllByIdInAndActiveTrue(links.stream().map(ServiceLabParameter::getParameterId).toList())
                .stream().collect(Collectors.toMap(LabParameter::getId, Function.identity()));
        Map<UUID, List<LabReferenceRange>> ranges = labReferenceRangeRepository
                .findAllByParameterIdInAndActiveTrueOrderByEffectiveFromAsc(parameters.keySet()).stream()
                .collect(Collectors.groupingBy(LabReferenceRange::getParameterId));
        LocalDate onDate = LocalDate.ofInstant(context.detail().getNgaychidinh(), CLINIC_ZONE);
        Optional<Patient> patient = context.patient();
        return links.stream()
                .filter(link -> parameters.containsKey(link.getParameterId()))
                .map(link -> new LabRow(link, parameters.get(link.getParameterId()),
                        rangeFor(ranges.getOrDefault(link.getParameterId(), List.of()), onDate, patient)))
                .toList();
    }

    // UC-67 buoc 2: khoang tham chieu theo gioi tinh va tuoi benh nhan
    // chon KHOANG THAM CHIEU dung: con hieu luc ngay chi dinh, dung gioi tinh + tuoi; cu the nhat duoc chon
    private static LabReferenceRange rangeFor(List<LabReferenceRange> ranges, LocalDate onDate, Optional<Patient> patient) {
        Short sex = patient.map(found -> (short) found.getGioitinh()).orElse(null);
        Long ageDays = patient.map(Patient::getNgaysinh).filter(Objects::nonNull)
                .map(birth -> ChronoUnit.DAYS.between(birth, onDate)).orElse(null);
        return ranges.stream()
                .filter(range -> !range.getEffectiveFrom().isAfter(onDate))
                .filter(range -> range.getEffectiveTo() == null || !range.getEffectiveTo().isBefore(onDate))
                .filter(range -> range.getSex() == null || range.getSex().equals(sex))
                .filter(range -> ageDays == null
                        || (range.getAgeMinDays() == null || ageDays >= range.getAgeMinDays())
                        && (range.getAgeMaxDays() == null || ageDays <= range.getAgeMaxDays()))
                .max(Comparator.comparing((LabReferenceRange range) -> range.getSex() != null)
                        .thenComparing(range -> range.getAgeMinDays() != null || range.getAgeMaxDays() != null)
                        .thenComparing(LabReferenceRange::getEffectiveFrom))
                .orElse(null);
    }

    // UC-67 buoc 2: goi y danh gia Thap / Cao / Bat thuong (BR-133)
    // DANH GIA KET QUA: NORMAL / LOW (thap) / HIGH (cao) / ABNORMAL (dinh tinh bat thuong) so voi khoang tham chieu
    static String interpret(LabParameter parameter, LabReferenceRange range, String text) {
        if (range == null || text == null) {
            return null;
        }
        if (range.getReferenceType() == LabReferenceType.QUALITATIVE) {
            return range.getNormalValues() != null && Arrays.asList(range.getNormalValues()).contains(text)
                    ? "NORMAL" : "ABNORMAL";
        }
        if (parameter.getValueType() != LabParameterValueType.NUMERIC) {
            return null;
        }
        BigDecimal value = parseNumber(text);
        if (value == null) {
            return null;
        }
        BigDecimal low = range.getLowerBound();
        BigDecimal high = range.getUpperBound();
        if (low != null && (range.isLowerInclusive() ? value.compareTo(low) < 0 : value.compareTo(low) <= 0)) {
            return "LOW";
        }
        if (high != null && (range.isUpperInclusive() ? value.compareTo(high) > 0 : value.compareTo(high) >= 0)) {
            return "HIGH";
        }
        return "NORMAL";
    }

    // UC-67 buoc 6: doc gia tri so cua chi so xet nghiem (BR-103)
    // doi chuoi thanh so, nhan ca dau phay va dau cham ("6,2" hoac "6.2"); khong phai so -> null
    static BigDecimal parseNumber(String text) {
        if (text == null) {
            return null;
        }
        String normalized = text.strip().replace(',', '.');
        return normalized.matches("-?\\d+(\\.\\d+)?") ? new BigDecimal(normalized) : null;
    }

    // UC-67, UC-68: chu hien thi khoang tham chieu
    // chuyen khoang tham chieu thanh chu de in: "4 - 10", "< 5", "> 1", "Am tinh"...
    private static String referenceText(LabReferenceRange range) {
        if (range == null) {
            return null;
        }
        return switch (range.getReferenceType()) {
            case RANGE -> plain(range.getLowerBound()) + " - " + plain(range.getUpperBound());
            case UPPER_LIMIT -> "< " + plain(range.getUpperBound());
            case LOWER_LIMIT -> "> " + plain(range.getLowerBound());
            case QUALITATIVE -> String.join(", ", range.getNormalValues());
            case TEXT -> range.getReferenceText();
        };
    }

    // UC-67, UC-68: so hien thi khong co so 0 thua
    // in so gon, bo so 0 thua ("10.00" -> "10")
    private static String plain(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    // ---- du lieu tra ve ----------------------------------------------------------------------------------------

    // UC-67, UC-68: Mặc định dựng dữ liệu cho màn nhập kết quả, gồm các tab dịch vụ cùng phiếu.
    private ParaclinicalResultResponse toResponse(Context context, UUID technicianAccountId) {
        return toResponse(context, technicianAccountId, true);
    }

    // Dựng response cho một dòng dịch vụ. Chế độ chỉ xem truyền forEditing = false để bỏ qua các tab liên quan.
    private ParaclinicalResultResponse toResponse(Context context, UUID technicianAccountId, boolean forEditing) {
        // detail là dòng dịch vụ đang mở. order là phiếu chỉ định có thể chứa nhiều dòng dịch vụ.
        ParaclinicalOrderDetail detail = context.detail();
        ParaclinicalOrder order = context.order();
        // Cho frontend biết người đang xem có phải người thực hiện. Chỉ xét nghiệm mới có danh sách chỉ số.
        boolean isPerformer = technicianAccountId.equals(detail.getPerformerAccountId());
        List<LabRow> rows = context.isLab() ? labRows(context) : List.of();

        // Tra kết quả đã lưu theo ID dòng dịch vụ. Nếu chưa có kết quả, giữ result = null và số lần in = 0.
        int printCount = 0;
        ParaclinicalResultResponse.Result result = null;
        if (context.isLab()) {
            // Xét nghiệm dùng LabResult, gồm các giá trị đã nhập cho từng chỉ số.
            Optional<LabResult> lab = labResultRepository.findByOrderDetailId(detail.getId());
            if (lab.isPresent()) {
                printCount = lab.get().getPrintCount();
                result = labResult(lab.get());
            }
        } else {
            // Các mẫu khác như CT, MRI dùng ImagingResult để lấy nội dung đã lưu.
            Optional<ImagingResult> imaging = imagingResultRepository.findByOrderDetailId(detail.getId());
            if (imaging.isPresent()) {
                printCount = imaging.get().getPrintCount();
                result = imagingResult(imaging.get());
            }
        }
        // Dùng trạng thái kết quả hiện tại để đánh dấu bản nháp khi dựng các tab cùng phiếu.
        // Các tab được giới hạn theo cùng phòng và cùng người thực hiện.
        boolean currentIsDraft = result != null && !"SUBMITTED".equals(result.status());
        List<ParaclinicalResultResponse.SiblingService> siblingServices = forEditing
                ? siblingServices(detail, order, currentIsDraft, technicianAccountId)
                : List.of();
        // Lấy tên bác sĩ chỉ định và người thực hiện để hiển thị trên phiếu.
        Map<UUID, String> staffNames = staffNames(order.getDoctorAccountId(), detail.getPerformerAccountId());
        return new ParaclinicalResultResponse(
                // detail.getId() xác định dòng dịch vụ. context.form() là printForm để frontend chọn mẫu nhập.
                detail.getId(), order.getSophieu(), context.form(), context.service().getType().name(),
                sectionOf(context, rows), context.service().getCode(), detail.getTenchidinh(),
                staffNames.get(order.getDoctorAccountId()), order.getNoichidinh(), null, performingDepartment(detail),
                order.getMucdochidinh() != null && order.getMucdochidinh().toLowerCase(Locale.ROOT).contains(EMERGENCY)
                        ? "EMERGENCY" : "NORMAL",
                patient(context), order.getChandoansobo(),
                context.visit().map(Visit::getLydovaovien).orElse(null),
                context.visit().map(Visit::getLydovaovien).orElse(null),
                // Chỉ mẫu MRI nhận thêm thông tin sàng lọc từ dòng chỉ định.
                context.form() == ResultForm.MRI ? screening(detail) : null,
                detail.getNgaychidinh(), detail.getPerformedAt(), statusOf(detail),
                detail.getPerformerAccountId() == null ? null : new ParaclinicalResultResponse.Performer(
                        detail.getPerformerAccountId(), staffNames.get(detail.getPerformerAccountId())),
                isPerformer,
                // Danh mục chỉ số để dựng ô nhập. result chứa dữ liệu đã nhập để điền lại form.
                rows.stream().map(ParaclinicalResultServiceImpl::parameter).toList(),
                result, printCount,
                context.visit().map(Visit::getSovaovien).orElse(null),
                // Bổ sung thông tin cơ sở khám để hiển thị trên phiếu kết quả.
                clinicFacilityRepository.findCurrent()
                        .map(facility -> new ParaclinicalResultResponse.Clinic(
                                facility.getTenCskcb(), facility.getDiachi(), facility.getSodienthoai()))
                        .orElse(null),
                siblingServices);
    }

    // UC-67, UC-68: phan ket qua xet nghiem
    // doi ket qua XET NGHIEM da luu thanh dang tra ve (gia tri + danh gia tung chi so)
    private ParaclinicalResultResponse.Result labResult(LabResult lab) {
        Map<String, String> values = new LinkedHashMap<>();
        Map<String, String> interpretations = new LinkedHashMap<>();
        lab.getItems().forEach(item -> {
            values.put(item.getMachiso(), item.getKetqua());
            if (item.getInterpretation() != null) {
                interpretations.put(item.getMachiso(), item.getInterpretation());
            }
        });
        return new ParaclinicalResultResponse.Result(
                lab.getStatus().name(), lab.getUpdatedAt(), lab.getSubmittedAt(), lab.getGiolaymau(), values,
                interpretations, lab.getGhichu(), null, null, null, null, List.of());
    }

    // UC-67, UC-68: phan ket qua CDHA, TDCN (BR-102)
    // doi ket qua HINH ANH da luu thanh dang tra ve (ky thuat, mo ta, cac muc, ket luan, de nghi...)
    private ParaclinicalResultResponse.Result imagingResult(ImagingResult imaging) {
        return new ParaclinicalResultResponse.Result(
                imaging.getStatus().name(), imaging.getUpdatedAt(), imaging.getSubmittedAt(), null, null, null,
                imaging.getKqclsKetluan(), imaging.getKqclsKythuat(), imaging.getKqclsMota(),
                sectionsOf(imaging.getKqclsMotaChitiet()),
                imaging.getReadingDoctorName(),
                imageRepository.findByImagingResultIdOrderByDisplayOrderAsc(imaging.getId()).stream()
                        .map(image -> new ParaclinicalResultResponse.ResultFile(image.getId(), image.getFileName(),
                                image.getMimeType(), null, image.getHinhanh(), image.getCaption()))
                        .toList());
    }

    // UC-67 buoc 2: 1 chi so xet nghiem tren form
    // doi 1 chi so + khoang tham chieu thanh dang tra ve FE (de FE tu to mau cao/thap khi nhap)
    private static ParaclinicalResultResponse.Parameter parameter(LabRow row) {
        LabReferenceRange range = row.range();
        ParaclinicalResultResponse.Reference reference = range == null ? null : switch (range.getReferenceType()) {
            case RANGE -> new ParaclinicalResultResponse.Reference("RANGE", range.getLowerBound(), range.getUpperBound(), null, null);
            case UPPER_LIMIT -> new ParaclinicalResultResponse.Reference("UPPER", null, range.getUpperBound(), null, null);
            case LOWER_LIMIT -> new ParaclinicalResultResponse.Reference("LOWER", range.getLowerBound(), null, null, null);
            case QUALITATIVE -> new ParaclinicalResultResponse.Reference("QUALITATIVE", null, null,
                    List.of(range.getNormalValues()), null);
            case TEXT -> new ParaclinicalResultResponse.Reference("TEXT", null, null, null, range.getReferenceText());
        };
        return new ParaclinicalResultResponse.Parameter(
                row.parameter().getCode(), row.parameter().getName(), row.parameter().getUnit(),
                row.parameter().getValueType().name(), row.link().getGroupName(), row.link().isRequired(), reference,
                row.parameter().allowedValueList());
    }

    // UC-68: nhom xet nghiem in tren phieu
    // tieu de khoi xet nghiem tren phieu (vd "HUYET HOC"); hinh anh thi khong co
    private String sectionOf(Context context, List<LabRow> rows) {
        if (!context.isLab()) {
            return null;
        }
        return rows.stream().map(row -> row.link().getSectionName()).filter(Objects::nonNull).findFirst()
                .orElseGet(() -> serviceGroupRepository.findById(Objects.requireNonNullElse(
                                context.service().getServiceGroupId(), new UUID(0, 0)))
                        .map(group -> group.getServiceGroupName().toUpperCase(Locale.ROOT))
                        .orElse("XÉT NGHIỆM"));
    }

    // UC-67 buoc 2, UC-68: thong tin benh nhan tren phieu
    // thong tin benh nhan in tren phieu: ma BN, ho ten, tuoi (tinh den ngay chi dinh), gioi tinh, BHYT/dich vu
    private ParaclinicalResultResponse.Patient patient(Context context) {
        return context.patient().map(found -> {
            Visit visit = context.visit().orElseThrow();
            LocalDate born = found.getNgaysinh();
            Integer age = born == null ? null
                    : Period.between(born, LocalDate.ofInstant(context.detail().getNgaychidinh(), CLINIC_ZONE)).getYears();
            String gender = switch (found.getGioitinh()) {
                case 1 -> "Nam";
                case 2 -> "Nữ";
                default -> "Khác";
            };
            boolean insured = visit.getDoituongbnLoai() == VisitDoituongbnLoai.BHYT;
            return new ParaclinicalResultResponse.Patient(
                    found.getMabenhnhan(), found.getHoten(), age, gender, found.getGioitinh(), found.getDiachi(),
                    insured ? "BHYT" : "Dịch vụ", insured ? visit.getMabhyt() : null, found.getDantoc(),
                    found.getSodienthoai());
        }).orElse(null);
    }

    // UC-67, UC-68: sang loc MRI bac si ghi luc chi dinh (UC-49)
    // phieu MRI: cau hoi sang loc (co kim loai trong nguoi khong, ket qua truoc do)
    private static ParaclinicalResultResponse.Screening screening(ParaclinicalOrderDetail detail) {
        String implant = detail.getHasMetalImplant() == null ? null : detail.getHasMetalImplant() ? "Có" : "Không";
        return new ParaclinicalResultResponse.Screening(implant, detail.getPriorResults());
    }

    // UC-67 buoc 2: cac dich vu khac cung phieu chi dinh
    // [UC-67 buoc 14-15] CAC TAB CUNG DOT: dich vu cung phieu, cung phong + trang thai tung tab (Ban nhap / Da gui)
    private List<ParaclinicalResultResponse.SiblingService> siblingServices(
            ParaclinicalOrderDetail detail, ParaclinicalOrder order, boolean currentIsDraft, UUID technicianAccountId) {
        List<ParaclinicalOrderDetail> siblings = orderDetailRepository.findByOrderId(order.getId()).stream()
                .filter(sibling -> Objects.equals(detail.getRoomId(), sibling.getRoomId()))
                .filter(sibling -> technicianAccountId.equals(sibling.getPerformerAccountId()))
                .toList();
        Map<UUID, MedicalService> services = medicalServiceRepository
                .findAllById(siblings.stream().map(ParaclinicalOrderDetail::getServiceId).collect(Collectors.toSet()))
                .stream()
                .collect(Collectors.toMap(MedicalService::getId, Function.identity()));
        // ket qua cua tab dang mo da co, chi tra cac tab khac
        Set<UUID> drafts = draftDetailIds(
                siblings.stream().filter(sibling -> !sibling.getId().equals(detail.getId())).toList(), services);
        if (currentIsDraft) {
            drafts.add(detail.getId());
        }
        return siblings.stream()
                .map(sibling -> {
                    MedicalService service = services.get(sibling.getServiceId());
                    return new ParaclinicalResultResponse.SiblingService(
                            sibling.getId(),
                            order.getSophieu(),
                            sibling.getTenchidinh(),
                            service != null ? service.getCode() : null,
                            service != null ? resultFormOf(service) : null,
                            drafts.contains(sibling.getId()) ? "DRAFT" : statusOf(sibling),
                            sibling.getRoomId(),
                            true);
                })
                .toList();
    }

    // UC-67: dich vu cung phieu da co ban nhap
    // tim cac dich vu da co BAN NHAP (luu nhung chua gui) de tab hien "Ban nhap"
    private Set<UUID> draftDetailIds(List<ParaclinicalOrderDetail> siblings, Map<UUID, MedicalService> services) {
        Map<Boolean, List<UUID>> pendingByLab = siblings.stream()
                .filter(sibling -> sibling.getStatus() == ParaclinicalOrderDetailStatus.PENDING_RESULT)
                .filter(sibling -> services.containsKey(sibling.getServiceId()))
                .collect(Collectors.partitioningBy(
                        sibling -> services.get(sibling.getServiceId()).getType() == MedicalServiceType.LAB,
                        Collectors.mapping(ParaclinicalOrderDetail::getId, Collectors.toList())));
        Set<UUID> drafts = new HashSet<>();
        if (!pendingByLab.get(true).isEmpty()) {
            labResultRepository.findByOrderDetailIdIn(pendingByLab.get(true)).stream()
                    .filter(result -> !result.isSubmitted())
                    .forEach(result -> drafts.add(result.getOrderDetailId()));
        }
        if (!pendingByLab.get(false).isEmpty()) {
            imagingResultRepository.findByOrderDetailIdIn(pendingByLab.get(false)).stream()
                    .filter(result -> !result.isSubmitted())
                    .forEach(result -> drafts.add(result.getOrderDetailId()));
        }
        return drafts;
    }

    // UC-67: trang thai hien thi cua dich vu
    // trang thai hien tren tab: Cho ket qua -> "PERFORMED" (da thuc hien), con lai giu nguyen
    private static String statusOf(ParaclinicalOrderDetail detail) {
        return detail.getStatus() == ParaclinicalOrderDetailStatus.PENDING_RESULT ? "PERFORMED" : detail.getStatus().name();
    }

    // UC-68: khoa thuc hien in tren phieu
    // ten khoa thuc hien (khoa cua phong CLS) de in tren phieu
    private String performingDepartment(ParaclinicalOrderDetail detail) {
        if (detail.getRoomId() == null) {
            return null;
        }
        return roomRepository.findById(detail.getRoomId())
                .flatMap(room -> departmentRepository.findById(room.getDepartmentId()))
                .map(department -> department.getDepartmentName())
                .orElse(null);
    }

    // UC-67, UC-68: ten nhan vien (KTV, bac si chi dinh)
    // lay ten bac si chi dinh + KTV thuc hien trong 1 truy van
    private Map<UUID, String> staffNames(UUID... accountIds) {
        Set<UUID> ids = Arrays.stream(accountIds).filter(Objects::nonNull).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        return staffAccountRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(StaffAccount::getId, ParaclinicalResultServiceImpl::displayName));
    }

    // UC-67, UC-68: ten nhan vien kem hoc ham
    // ten hien thi nhan vien: hoc ham + ho ten ("BSCKII Tran Van An")
    private static String displayName(StaffAccount account) {
        return account.getAcademicTitle() == null || account.getAcademicTitle().isBlank()
                ? account.getFullName()
                : account.getAcademicTitle().strip() + " " + account.getFullName();
    }

    // UC-67: bo khoang trang, chuoi rong thanh null
    // bo khoang trang 2 dau; o trong / toan dau cach -> null
    private static String trim(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }
}
