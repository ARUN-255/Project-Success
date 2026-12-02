package com.bronzera.mybus.config;

import com.bronzera.mybus.admin.Admin;
import com.bronzera.mybus.admin.AdminRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class OwnerSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(OwnerSeeder.class);

    private final AdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final String ownerEmail;
    private final String ownerPassword;

    public OwnerSeeder(
            AdminRepository adminRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.owner.email:}") String ownerEmail,
            @Value("${app.owner.password:}") String ownerPassword
    ) {
        this.adminRepository = adminRepository;
        this.passwordEncoder = passwordEncoder;
        this.ownerEmail = ownerEmail;
        this.ownerPassword = ownerPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (adminRepository.existsByOwnerTrue()) {
            return;
        }
        if (ownerEmail == null || ownerEmail.isBlank() || ownerPassword == null || ownerPassword.length() < 12) {
            log.warn("No owner account exists and OWNER_EMAIL / OWNER_PASSWORD (min 12 chars) are not configured; skipping owner seeding");
            return;
        }

        String cleanEmail = ownerEmail.trim().toLowerCase();
        Admin owner = new Admin();
        owner.setCollege(null);
        owner.setEmail(cleanEmail);
        owner.setPasswordHash(passwordEncoder.encode(ownerPassword));
        owner.setOwner(true);
        owner.setActive(true);
        adminRepository.save(owner);
        log.info("Seeded initial owner account: {}", cleanEmail);
    }
}