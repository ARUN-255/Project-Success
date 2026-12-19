package com.bronzera.mybus.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

@Service
public class AdminAuditLogService {

    private final AdminAuditLogRepository repository;

    public AdminAuditLogService(AdminAuditLogRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void record(Long adminId, String actionType, String targetType, Long targetId, Long collegeId, String description) {
        String safeDesc = description == null ? "" : description.trim();
        if (safeDesc.length() > 500) {
            safeDesc = safeDesc.substring(0, 500);
        }
        repository.save(new AdminAuditLog(adminId, actionType, targetType, targetId, collegeId, safeDesc));
    }

    @Transactional(readOnly = true)
    public Page<AuditLogResponse> list(Long adminId, OffsetDateTime from, OffsetDateTime to, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return repository.findFiltered(adminId, from, to, PageRequest.of(safePage, safeSize))
                .map(AuditLogResponse::from);
    }

    public record AuditLogResponse(
            Long id,
            Long adminId,
            String actionType,
            String targetType,
            Long targetId,
            Long collegeId,
            String description,
            OffsetDateTime createdAt
    ) {
        public static AuditLogResponse from(AdminAuditLog log) {
            return new AuditLogResponse(
                    log.getId(),
                    log.getAdminId(),
                    log.getActionType(),
                    log.getTargetType(),
                    log.getTargetId(),
                    log.getCollegeId(),
                    log.getDescription(),
                    log.getCreatedAt()
            );
        }
    }
}
