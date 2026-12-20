package com.bronzera.mybus.college;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.ZoneId;
import java.util.List;

@Service
public class CollegeService {

    private final CollegeRepository collegeRepository;

    public CollegeService(CollegeRepository collegeRepository) {
        this.collegeRepository = collegeRepository;
    }

    @Transactional(readOnly = true)
    public List<CollegeResponse> listColleges() {
        return collegeRepository.findAll().stream().map(CollegeResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public CollegeResponse getCollege(Long id) {
        College college = collegeRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));
        return CollegeResponse.from(college);
    }

    @Transactional
    public CollegeResponse createCollege(String name, String emailDomain, String timezone) {
        String cleanName = name.trim();
        String domain = normalizeDomain(emailDomain);
        String tz = validateTimezone(timezone);

        if (collegeRepository.existsByNameIgnoreCase(cleanName)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "College already exists");
        }

        College college = new College();
        college.setName(cleanName);
        college.setEmailDomain(domain);
        college.setTimezone(tz);
        college.setActive(true);
        return CollegeResponse.from(collegeRepository.save(college));
    }

    @Transactional
    public CollegeResponse updateCollege(Long id, String name, String emailDomain, String timezone) {
        College college = collegeRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));

        if (name != null && !name.isBlank()) {
            String cleanName = name.trim();
            if (!cleanName.equalsIgnoreCase(college.getName()) && collegeRepository.existsByNameIgnoreCase(cleanName)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "College already exists");
            }
            college.setName(cleanName);
        }
        if (emailDomain != null && !emailDomain.isBlank()) {
            college.setEmailDomain(normalizeDomain(emailDomain));
        }
        if (timezone != null && !timezone.isBlank()) {
            college.setTimezone(validateTimezone(timezone));
        }
        return CollegeResponse.from(collegeRepository.save(college));
    }

    @Transactional
    public CollegeResponse setActive(Long id, boolean active) {
        College college = collegeRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "College not found"));
        college.setActive(active);
        return CollegeResponse.from(collegeRepository.save(college));
    }

    private String normalizeDomain(String emailDomain) {
        String domain = emailDomain.trim().toLowerCase();
        return domain.startsWith("@") ? domain.substring(1) : domain;
    }

    private String validateTimezone(String timezone) {
        String tz = (timezone == null || timezone.isBlank()) ? "Asia/Kolkata" : timezone.trim();
        try {
            return ZoneId.of(tz).getId();
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid timezone: " + tz);
        }
    }

    public record CollegeResponse(Long id, String name, String emailDomain, String timezone, boolean active) {
        public static CollegeResponse from(College c) {
            return new CollegeResponse(c.getId(), c.getName(), c.getEmailDomain(), c.getTimezone(), c.isActive());
        }
    }
}
