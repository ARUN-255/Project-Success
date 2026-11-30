package com.bronzera.mybus.student;

import com.bronzera.mybus.auth.AuthUser;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {

    private final StudentService studentService;

    public MeController(StudentService studentService) {
        this.studentService = studentService;
    }

    @GetMapping("/route-pref")
    public List<StudentService.RoutePrefResponse> getMyRoutePref(@AuthenticationPrincipal AuthUser user) {
        return studentService.getRoutePreferences(user.id());
    }

    @PutMapping("/route-pref")
    public ResponseEntity<Void> saveMyRoutePref(
        @AuthenticationPrincipal AuthUser user,
        @Valid @RequestBody StudentController.RoutePrefRequest request
    ) {
        studentService.saveRoutePreference(user.id(), request.routeId(), request.stopId(), request.tripType());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/share-location")
    public StudentService.StudentResponse setMyShareLocation(
        @AuthenticationPrincipal AuthUser user,
        @RequestParam boolean allowed
    ) {
        return studentService.setShareLocationAllowed(user.id(), allowed);
    }
}