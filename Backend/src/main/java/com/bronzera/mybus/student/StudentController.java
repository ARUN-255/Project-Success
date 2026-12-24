package com.bronzera.mybus.student;

import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.auth.AuthUser;
import com.bronzera.mybus.export.CsvExportSupport;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import java.io.BufferedWriter;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.data.domain.Page;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/students")
public class StudentController {

    private final StudentService studentService;
    private final StudentUploadService studentUploadService;
    private final AdminAuditLogService auditLogService;

    public StudentController(StudentService studentService, StudentUploadService studentUploadService, AdminAuditLogService auditLogService) {
        this.studentService = studentService;
        this.studentUploadService = studentUploadService;
        this.auditLogService = auditLogService;
    }

    @GetMapping
    public Page<StudentService.StudentResponse> listStudents(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(required = false) String department,
        @RequestParam(required = false) String q,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "50") int size
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        return studentService.listStudents(targetCollegeId, department, q, page, size);
    }

    @PostMapping
    public ResponseEntity<StudentService.StudentResponse> createStudent(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody CreateStudentRequest request
    ) {
        Long targetCollegeId = user.resolveCollege(request.collegeId());
        StudentService.StudentResponse student = studentService.createStudent(
            targetCollegeId,
            request.regNo(),
            request.name(),
            request.address(),
            request.department(),
            request.year(),
            request.dob(),
            request.collegeEmail()
        );
        auditLogService.record(user.id(), "STUDENT_CREATED", "STUDENT", student.id(), targetCollegeId, "Created student " + student.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(student);
    }

    @PostMapping("/upload")
    public StudentUploadService.UploadResult uploadCsv(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(defaultValue = "true") boolean dryRun,
        @RequestParam("file") MultipartFile file
    ) {
        Long targetCollegeId = user.resolveCollege(collegeId);
        StudentUploadService.UploadResult result = studentUploadService.processCsv(targetCollegeId, file, dryRun);
        if (!dryRun) {
            auditLogService.record(user.id(), "STUDENT_CSV_IMPORTED", "STUDENT", null, targetCollegeId, "Imported " + result.validCount() + " students from CSV");
        }
        return result;
    }

    @PatchMapping("/{id}/active")
    public StudentService.StudentResponse setActive(
        @PathVariable Long id,
        @RequestParam boolean active,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        StudentService.StudentResponse updated = studentService.setActive(id, active);
        auditLogService.record(user.id(), active ? "STUDENT_ACTIVATED" : "STUDENT_DEACTIVATED", "STUDENT", updated.id(), updated.collegeId(), (active ? "Activated" : "Deactivated") + " student " + updated.id());
        return updated;
    }

    @PostMapping("/{id}/reset")
    public StudentService.StudentResponse resetStudent(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        StudentService.StudentResponse updated = studentService.resetStudent(id);
        auditLogService.record(user.id(), "STUDENT_RESET", "STUDENT", updated.id(), updated.collegeId(), "Reset student " + updated.id());
        return updated;
    }

    @PostMapping("/{id}/admin-link-email")
    public StudentService.StudentResponse adminLinkEmail(
        @PathVariable Long id,
        @Valid @RequestBody AdminLinkEmailRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        StudentService.StudentResponse updated = studentService.adminLinkEmail(id, request.collegeEmail());
        auditLogService.record(user.id(), "STUDENT_EMAIL_LINKED", "STUDENT", updated.id(), updated.collegeId(), "Linked official email for student " + updated.id());
        return updated;
    }

    @PatchMapping("/{id}/share-location")
    public StudentService.StudentResponse setShareLocation(
        @PathVariable Long id,
        @RequestParam boolean allowed,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        StudentService.StudentResponse updated = studentService.setShareLocationAllowed(id, allowed);
        auditLogService.record(user.id(), "STUDENT_SHARE_LOCATION_UPDATED", "STUDENT", updated.id(), updated.collegeId(), "Set shareLocationAllowed=" + allowed + " for student " + updated.id());
        return updated;
    }

    @GetMapping("/{id}/route-pref")
    public List<StudentService.RoutePrefResponse> getRoutePref(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        return studentService.getRoutePreferences(id);
    }

    @PutMapping("/{id}/route-pref")
    public ResponseEntity<Void> saveRoutePref(
        @PathVariable Long id,
        @Valid @RequestBody RoutePrefRequest request,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        studentService.saveRoutePreference(id, request.routeId(), request.stopId(), request.tripType());
        return ResponseEntity.noContent().build();
    }

    public record RoutePrefRequest(
        @NotNull Long routeId,
        @NotNull Long stopId,
        @NotNull String tripType
    ) {}

    public record AdminLinkEmailRequest(
        @NotBlank @Email @Size(max = 200) String collegeEmail
    ) {}

    public record CreateStudentRequest(
        Long collegeId,
        @NotBlank @Size(max = 50) String regNo,
        @NotBlank @Size(max = 200) String name,
        @Size(max = 500) String address,
        @NotBlank @Size(max = 100) String department,
        @Min(1) @Max(4) int year,
        @NotNull LocalDate dob,
        @NotBlank @Email @Size(max = 200) String collegeEmail
    ) {}

    @GetMapping("/export")
    public ResponseEntity<StreamingResponseBody> exportStudents(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam(required = false) Long collegeId,
        @RequestParam(required = false) String department,
        @RequestParam(required = false) String q
    ) {
        if (collegeId != null) {
            user.assertCollegeAccess(collegeId);
        }
        Long targetCollegeId = user.resolveCollege(collegeId);
        StreamingResponseBody body = outputStream -> {
            try (BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(outputStream, StandardCharsets.UTF_8))) {
                CsvExportSupport.writeRow(writer, "id", "college_id", "reg_no", "name", "department", "year", "college_email", "share_location_allowed", "active");
                int page = 0;
                Page<StudentService.StudentResponse> slice;
                do {
                    slice = studentService.listStudents(targetCollegeId, department, q, page, 200);
                    for (StudentService.StudentResponse row : slice.getContent()) {
                        CsvExportSupport.writeRow(writer,
                                row.id(),
                                row.collegeId(),
                                row.regNo(),
                                row.name(),
                                row.department(),
                                row.year(),
                                row.collegeEmail(),
                                row.shareLocationAllowed(),
                                row.active());
                    }
                    writer.flush();
                    page++;
                } while (slice.hasNext());
            }
        };
        return CsvExportSupport.csvResponse("students.csv", body);
    }
}
