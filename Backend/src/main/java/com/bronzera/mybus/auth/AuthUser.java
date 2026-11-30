package com.bronzera.mybus.auth;

public record AuthUser(Long id, String role, Long collegeId, String deviceId){

    public boolean isOwner(){
        return "OWNER".equals(role);
    }

    public boolean isAdmin(){
        return "ADMIN".equals(role);
    }

    public boolean isAdminOrOwner(){
        return isAdmin() || isOwner();
    }
}