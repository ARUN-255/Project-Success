package com.bronzera.mybus.student;

import com.bronzera.mybus.auth.JwtService;
import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MandatoryStudentEmailIntegrationTest extends IntegrationTestBase {

    @Autowired
    private JwtService jwtService;

    @Test
    void createStudentRejectsMissingCollegeEmail() throws Exception {
        Long collegeId = testData.createCollege("Req Email College", "req.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@req.edu", false);
        String adminToken = jwtService.generateToken(adminId, "ADMIN", collegeId, null, 0);

        mockMvc.perform(post("/api/v1/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "regNo": "REG-NOEMAIL",
                                  "name": "No Email Student",
                                  "department": "CSE",
                                  "year": 2,
                                  "dob": "2004-05-10"
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void csvUploadRequiresOfficialEmailColumnAndPerRowValue() throws Exception {
        Long collegeId = testData.createCollege("Csv Email College", "csve.edu");
        Long adminId = testData.createAdmin(collegeId, "admin@csve.edu", false);
        String adminToken = jwtService.generateToken(adminId, "ADMIN", collegeId, null, 0);

        MockMultipartFile missingCol = new MockMultipartFile(
                "file",
                "students.csv",
                "text/csv",
                "reg_no,name,address,department,year,dob\nR1,Alice,Campus,CSE,1,2005-01-01\n".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/v1/students/upload")
                        .file(missingCol)
                        .param("dryRun", "true")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        MockMultipartFile missingRowVal = new MockMultipartFile(
                "file",
                "students.csv",
                "text/csv",
                "reg_no,name,address,department,year,dob,official_email\nR1,Alice,Campus,CSE,1,2005-01-01,\n".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/v1/students/upload")
                        .file(missingRowVal)
                        .param("dryRun", "true")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.validCount").value(0))
                .andExpect(jsonPath("$.errorCount").value(1))
                .andExpect(jsonPath("$.errors[0]").value("Row 1: official_email is required"));
    }

    @Test
    void adminLinkEmailWorksAndIsTenantChecked() throws Exception {
        Long collegeA = testData.createCollege("Link College A", "linka.edu");
        Long collegeB = testData.createCollege("Link College B", "linkb.edu");
        Long adminA = testData.createAdmin(collegeA, "admin@linka.edu", false);
        Long adminB = testData.createAdmin(collegeB, "admin@linkb.edu", false);
        Long studentA = testData.createStudent(collegeA, "REG-LINK-A", false);

        String tokenA = jwtService.generateToken(adminA, "ADMIN", collegeA, null, 0);
        String tokenB = jwtService.generateToken(adminB, "ADMIN", collegeB, null, 0);

        mockMvc.perform(post("/api/v1/students/{id}/admin-link-email", studentA)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeEmail\":\"alice@linka.edu\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/students/{id}/admin-link-email", studentA)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeEmail\":\"alice@wrong.edu\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/students/{id}/admin-link-email", studentA)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"collegeEmail\":\"alice@linka.edu\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.collegeEmail").value("alice@linka.edu"));
    }
}
