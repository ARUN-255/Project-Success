package com.bronzera.mybus.conflict;

import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;
import com.bronzera.mybus.audit.AdminAuditLogService;
import com.bronzera.mybus.bus.Bus;
import com.bronzera.mybus.bus.BusImportService;
import com.bronzera.mybus.bus.BusRepository;
import com.bronzera.mybus.college.College;
import com.bronzera.mybus.college.CollegeRepository;
import com.bronzera.mybus.driver.Driver;
import com.bronzera.mybus.driver.DriverImportService;
import com.bronzera.mybus.driver.DriverRepository;
import com.bronzera.mybus.owner.AdminAccessRequest;
import com.bronzera.mybus.owner.AdminAccessRequestRepository;
import com.bronzera.mybus.owner.OwnerInviteCode;
import com.bronzera.mybus.owner.OwnerInviteCodeRepository;
import com.bronzera.mybus.owner.OwnerPortalService;
import com.bronzera.mybus.student.Student;
import com.bronzera.mybus.student.StudentRepository;
import com.bronzera.mybus.student.StudentService;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DataIntegrityConflictMappingTest {

    private static College college(Long id, String domain) {
        College c = new College();
        c.setName("Test College");
        c.setEmailDomain(domain);
        try {
            var f = College.class.getDeclaredField("id");
            f.setAccessible(true);
            f.set(c, id);
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException(e);
        }
        return c;
    }

    @Test
    void studentCreate_mapsDataIntegrityViolationTo409() {
        StudentRepository studentRepo = mock(StudentRepository.class);
        CollegeRepository collegeRepo = mock(CollegeRepository.class);
        when(collegeRepo.findById(1L)).thenReturn(Optional.of(college(1L, "test.edu")));
        when(studentRepo.saveAndFlush(any(Student.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate reg_no"));

        StudentService service = new StudentService(studentRepo, null, collegeRepo, null, null);
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.createStudent(1L, "REG1", "Alice", "Addr", "CSE", 2, LocalDate.of(2005, 1, 1), "alice@test.edu"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void studentAdminLinkEmail_mapsDataIntegrityViolationTo409() {
        StudentRepository studentRepo = mock(StudentRepository.class);
        Student s = new Student();
        s.setCollege(college(1L, "test.edu"));
        when(studentRepo.findById(10L)).thenReturn(Optional.of(s));
        when(studentRepo.saveAndFlush(any(Student.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate college_email"));

        StudentService service = new StudentService(studentRepo, null, null, null, null);
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.adminLinkEmail(10L, "alice@test.edu"));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void busImport_mapsDataIntegrityViolationTo409() {
        BusRepository busRepo = mock(BusRepository.class);
        CollegeRepository collegeRepo = mock(CollegeRepository.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        when(collegeRepo.findById(1L)).thenReturn(Optional.of(college(1L, "test.edu")));
        when(busRepo.saveAndFlush(any(Bus.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate bus_number"));

        BusImportService service = new BusImportService(busRepo, collegeRepo, redis);
        MockMultipartFile csv = new MockMultipartFile(
                "file", "buses.csv", "text/csv",
                "bus_number,registration_number,bus_type\n12,TN01AB1234,AC\n".getBytes(StandardCharsets.UTF_8)
        );
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.processCsv(1L, 1L, csv, false));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void driverImport_mapsDataIntegrityViolationTo409() {
        DriverRepository driverRepo = mock(DriverRepository.class);
        CollegeRepository collegeRepo = mock(CollegeRepository.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        when(collegeRepo.findById(1L)).thenReturn(Optional.of(college(1L, "test.edu")));
        when(driverRepo.saveAndFlush(any(Driver.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate driver email/login_id"));

        DriverImportService service = new DriverImportService(driverRepo, collegeRepo, new BCryptPasswordEncoder(), redis);
        MockMultipartFile csv = new MockMultipartFile(
                "file", "drivers.csv", "text/csv",
                "email,name,login_id,password,dob\ndrv@test.edu,Bob,DRV01,Pass12345!,1990-05-10\n".getBytes(StandardCharsets.UTF_8)
        );
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.processCsv(1L, 1L, csv, false));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void ownerPortal_inviteCodeAndApprovalAdminCreation_mapDataIntegrityViolationTo409() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OwnerInviteCodeRepository inviteRepo = mock(OwnerInviteCodeRepository.class);
        AdminAccessRequestRepository reqRepo = mock(AdminAccessRequestRepository.class);
        CollegeRepository collegeRepo = mock(CollegeRepository.class);
        AdminRepository adminRepo = mock(AdminRepository.class);
        AdminAuditLogService audit = mock(AdminAuditLogService.class);
        Clock clock = Clock.fixed(Instant.parse("2026-12-24T00:00:00Z"), ZoneOffset.UTC);

        OwnerPortalService service = new OwnerPortalService(
                jdbc, inviteRepo, reqRepo, collegeRepo, adminRepo, new BCryptPasswordEncoder(), audit, clock
        );

        when(inviteRepo.saveAndFlush(any(OwnerInviteCode.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate invite code"));
        ResponseStatusException inviteEx = assertThrows(ResponseStatusException.class,
                () -> service.generateInviteCode(1L, 7));
        assertEquals(HttpStatus.CONFLICT, inviteEx.getStatusCode());

        AdminAccessRequest req = new AdminAccessRequest();
        req.setCollege(college(1L, "test.edu"));
        req.setEmail("newadmin@test.edu");
        req.setName("New Admin");
        req.setPasswordHash("hashed");
        req.setStatus(AdminAccessRequest.Status.PENDING);
        when(reqRepo.findById(5L)).thenReturn(Optional.of(req));
        when(adminRepo.saveAndFlush(any(Admin.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate admin email"));
        ResponseStatusException approveEx = assertThrows(ResponseStatusException.class,
                () -> service.approveRequest(5L, 1L));
        assertEquals(HttpStatus.CONFLICT, approveEx.getStatusCode());
    }
}
