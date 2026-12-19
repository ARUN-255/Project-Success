package com.bronzera.mybus.audit;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "admin_audit_log")
public class AdminAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "admin_id")
    private Long adminId;

    @Column(name = "action_type", nullable = false, length = 64)
    private String actionType;

    @Column(name = "target_type", nullable = false, length = 64)
    private String targetType;

    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "college_id")
    private Long collegeId;

    @Column(name = "description", nullable = false, length = 500)
    private String description;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    public AdminAuditLog() {}

    public AdminAuditLog(Long adminId, String actionType, String targetType, Long targetId, Long collegeId, String description) {
        this.adminId = adminId;
        this.actionType = actionType;
        this.targetType = targetType;
        this.targetId = targetId;
        this.collegeId = collegeId;
        this.description = description;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Long getAdminId() { return adminId; }
    public String getActionType() { return actionType; }
    public String getTargetType() { return targetType; }
    public Long getTargetId() { return targetId; }
    public Long getCollegeId() { return collegeId; }
    public String getDescription() { return description; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
