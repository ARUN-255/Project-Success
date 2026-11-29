package com.bronzera.mybus.bugreport;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "bug_report")
public class BugReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "app_name", nullable = false, length = 50)
    private String appName;

    @Column(name = "app_version", length = 30)
    private String appVersion;

    @Column(name = "device_info", length = 255)
    private String deviceInfo;

    @Column(name = "reporter_id")
    private Long reporterId;

    @Column(nullable = false, length = 20)
    private String role;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "screenshot_url", columnDefinition = "TEXT")
    private String screenshotUrl;

    @Column(nullable = false)
    private boolean emailed = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public Long getId(){
        return id;
    }

    public String getAppName(){
        return appName;
    }

    public void setAppName(String appName){
        this.appName = appName;
    }

    public String getAppVersion(){
        return appVersion;
    }

    public void setAppVersion(String appVersion){
        this.appVersion = appVersion;
    }

    public String getDeviceInfo(){
        return deviceInfo;
    }

    public void setDeviceInfo(String deviceInfo){
        this.deviceInfo = deviceInfo;
    }

    public Long getReporterId(){
        return reporterId;
    }

    public void setReporterId(Long reporterId){
        this.reporterId = reporterId;
    }

    public String getRole(){
        return role;
    }

    public void setRole(String role){
        this.role = role;
    }

    public String getDescription(){
        return description;
    }

    public void setDescription(String description){
        this.description = description;
    }

    public String getScreenshotUrl(){
        return screenshotUrl;
    }

    public void setScreenshotUrl(String screenshotUrl){
        this.screenshotUrl = screenshotUrl;
    }

    public boolean isEmailed(){
        return emailed;
    }

    public void setEmailed(boolean emailed){
        this.emailed = emailed;
    }

    public OffsetDateTime getCreatedAt(){
        return createdAt;
    }
}