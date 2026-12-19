package com.bronzera.mybus.student;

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

    public StudentController(StudentService studentService, StudentUploadService studentUploadService) {
        this.studentService = studentService;
        this.studentUploadService = studentUploadService;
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
            request.dob()
        );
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
        return studentUploadService.processCsv(targetCollegeId, file, dryRun);
    }

    @PatchMapping("/{id}/active")
    public StudentService.StudentResponse setActive(
        @PathVariable Long id,
        @RequestParam boolean active,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        return studentService.setActive(id, active);
    }

    @PostMapping("/{id}/reset")
    public StudentService.StudentResponse resetStudent(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        return studentService.resetStudent(id);
    }

    @PatchMapping("/{id}/share-location")
    public StudentService.StudentResponse setShareLocation(
        @PathVariable Long id,
        @RequestParam boolean allowed,
        @AuthenticationPrincipal AuthUser user
    ) {
        studentService.assertStudentCollege(id, user);
        return studentService.setShareLocationAllowed(id, allowed);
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

    public record CreateStudentRequest(
        Long collegeId,
        @NotBlank @Size(max = 50) String regNo,
        @NotBlank @Size(max = 200) String name,
        @Size(max = 500) String address,
        @NotBlank @Size(max = 100) String department,
        @Min(1) @Max(4) int year,
        @NotNull LocalDate dob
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
