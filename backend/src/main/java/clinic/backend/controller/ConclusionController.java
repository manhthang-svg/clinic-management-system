package clinic.backend.controller;

import java.util.UUID;

import clinic.backend.dto.request.ConfirmConclusionRequest;
import clinic.backend.dto.request.SaveConclusionRequest;
import clinic.backend.dto.response.ApiResponse;
import clinic.backend.dto.response.ConclusionClosureResponse;
import clinic.backend.dto.response.ConclusionConfirmationResponse;
import clinic.backend.dto.response.ConclusionResponse;
import clinic.backend.dto.response.ConclusionSlipResponse;
import clinic.backend.security.user.StaffPrincipal;
import clinic.backend.service.ConclusionPrintService;
import clinic.backend.service.ConclusionService;
import clinic.backend.service.MedicalRecordClosureService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// UC-56 -> UC-58: API ket luan, in ket luan, dong ho so (BR-30 -> BR-32, BR-106)
@RestController
@RequestMapping("/api/v1/conclusions")
@RequiredArgsConstructor
@PreAuthorize("hasRole('DOCTOR') and !hasAuthority('PASSWORD_CHANGE_REQUIRED')")
@Tag(name = "Kết luận khám", description = "UC-56 Kết luận khám bệnh, UC-57 In kết luận, UC-58 Đóng hồ sơ bệnh án")
public class ConclusionController {

    private final ConclusionService conclusionService;
    private final MedicalRecordClosureService closureService;
    private final ConclusionPrintService printService;

    // UC-56 buoc 2-3: mo tab ket luan (BR-19, BR-32)
    @GetMapping("/visits/{visitId}")
    @Operation(summary = "Tải biểu mẫu kết luận của lượt khám, kèm dữ liệu đã lưu")
    public ApiResponse<ConclusionResponse> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID visitId) {
        return ApiResponse.success(conclusionService.get(StaffPrincipal.from(jwt), visitId));
    }

    // UC-56 buoc 5-8: luu ket luan (BR-31, BR-47, BR-51, BR-106, BR-119)
    // ConclusionServiceImpl.save()
    @PutMapping("/visits/{visitId}")
    @Operation(summary = "Lưu kết luận; bệnh án vẫn mở")
    public ApiResponse<ConclusionResponse> save(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID visitId,
            @RequestBody SaveConclusionRequest request) {
        return ApiResponse.success(conclusionService.save(StaffPrincipal.from(jwt), visitId, request));
    }

    // UC-58 buoc 2: kiem tra dieu kien dong ho so (BR-30, BR-32, BR-41, BR-47)
    @GetMapping("/visits/{visitId}/closure")
    @Operation(summary = "UC-58: điều kiện để xác nhận kết luận và đóng hồ sơ")
    public ApiResponse<ConclusionClosureResponse> closure(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID visitId) {
        return ApiResponse.success(closureService.closureCheck(StaffPrincipal.from(jwt), visitId));
    }

    // UC-58 buoc 4-8: dong ho so, hoan thanh luot, luu tru (BR-15, BR-27, BR-30, BR-32, BR-37, BR-42, BR-44, BR-47, BR-126)
    // MedicalRecordClosureServiceImpl.confirm()
    @PostMapping("/visits/{visitId}/commands/confirm")
    @Operation(summary = "UC-58: xác nhận kết luận, đóng và lưu trữ hồ sơ, lượt khám hoàn thành")
    public ApiResponse<ConclusionConfirmationResponse> confirm(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID visitId,
            @RequestBody ConfirmConclusionRequest request) {
        return ApiResponse.success(closureService.confirm(StaffPrincipal.from(jwt), visitId, request));
    }

    // UC-57 buoc 2: xem truoc phieu ket luan (BR-32)
    @GetMapping("/visits/{visitId}/print")
    @Operation(summary = "UC-57: xem trước phiếu kết luận của hồ sơ đã đóng; không ghi nhận gì")
    public ApiResponse<ConclusionSlipResponse> printPreview(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID visitId) {
        return ApiResponse.success(printService.printPreview(StaffPrincipal.from(jwt), visitId));
    }

    // UC-57 buoc 3-4: in phieu ket luan (BR-32)
    @PostMapping("/visits/{visitId}/commands/prepare-print")
    @Operation(summary = "UC-57: trả về phiếu kết luận kèm thời điểm in; không ghi nhận gì")
    public ApiResponse<ConclusionSlipResponse> preparePrint(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID visitId) {
        return ApiResponse.success(printService.preparePrint(StaffPrincipal.from(jwt), visitId));
    }
}
