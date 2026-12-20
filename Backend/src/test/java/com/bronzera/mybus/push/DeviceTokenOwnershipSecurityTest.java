package com.bronzera.mybus.push;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class DeviceTokenOwnershipSecurityTest extends IntegrationTestBase {

    @Autowired
    private PushNotificationService pushNotificationService;

    @Autowired
    private DeviceTokenRepository deviceTokenRepository;

    @Autowired
    private AdminDeviceTokenRepository adminDeviceTokenRepository;

    @Test
    void studentCannotHijackAnotherStudentsDeviceToken() {
        Long collegeId = testData.createCollege("Push Student College", "pushs.edu");
        Long studentA = testData.createStudent(collegeId, "REG-PS-A", false);
        Long studentB = testData.createStudent(collegeId, "REG-PS-B", false);
        String token = "shared-student-fcm-token-123";

        pushNotificationService.registerOrRefreshToken(studentA, token, DeviceToken.Platform.ANDROID, "1.0.0", "en");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> pushNotificationService.registerOrRefreshToken(studentB, token, DeviceToken.Platform.ANDROID, "1.0.0", "ta"));
        assertEquals(409, ex.getStatusCode().value());

        DeviceToken stored = deviceTokenRepository.findByToken(token).orElseThrow();
        assertEquals(studentA, stored.getStudent().getId());
        assertEquals("en", stored.getLanguage());

        // Original owner can still refresh the token.
        pushNotificationService.registerOrRefreshToken(studentA, token, DeviceToken.Platform.ANDROID, "1.0.1", "ta");
        assertEquals("ta", deviceTokenRepository.findByToken(token).orElseThrow().getLanguage());
    }

    @Test
    void adminCannotHijackAnotherAdminsDeviceToken() {
        Long collegeId = testData.createCollege("Push Admin College", "pusha.edu");
        Long adminA = testData.createAdmin(collegeId, "admin-a@pusha.edu", false);
        Long adminB = testData.createAdmin(collegeId, "admin-b@pusha.edu", false);
        String token = "shared-admin-fcm-token-123";

        pushNotificationService.registerOrRefreshAdminToken(adminA, token, DeviceToken.Platform.ANDROID, "1.0.0", "en");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> pushNotificationService.registerOrRefreshAdminToken(adminB, token, DeviceToken.Platform.ANDROID, "1.0.0", "ta"));
        assertEquals(409, ex.getStatusCode().value());

        AdminDeviceToken stored = adminDeviceTokenRepository.findByToken(token).orElseThrow();
        assertEquals(adminA, stored.getAdmin().getId());
        assertEquals("en", stored.getLanguage());

        // Original owner can still refresh the token.
        pushNotificationService.registerOrRefreshAdminToken(adminA, token, DeviceToken.Platform.ANDROID, "1.0.1", "ta");
        assertEquals("ta", adminDeviceTokenRepository.findByToken(token).orElseThrow().getLanguage());
    }
}
