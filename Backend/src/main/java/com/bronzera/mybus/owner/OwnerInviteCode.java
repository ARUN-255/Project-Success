package com.bronzera.mybus.owner;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "owner_invite_code")
public class OwnerInviteCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 6)
    private String code;

    @Column(name = "created_by_admin_id")
    private Long createdByAdminId;

    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    @Column(name = "used_at")
    private OffsetDateTime usedAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public OwnerInviteCode() {}

    public OwnerInviteCode(String code, Long createdByAdminId, OffsetDateTime expiresAt) {
        this.code = code;
        this.createdByAdminId = createdByAdminId;
        this.expiresAt = expiresAt;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public Long getCreatedByAdminId() { return createdByAdminId; }
    public OffsetDateTime getExpiresAt() { return expiresAt; }
    public OffsetDateTime getUsedAt() { return usedAt; }
    public void setUsedAt(OffsetDateTime usedAt) { this.usedAt = usedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
