package com.bronzera.mybus.auth;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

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

    public Long resolveCollege(Long requested){
        if(isOwner()){
            if(requested == null){
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "collegeId is required");
            }
            return requested;
        }
        return collegeId;
    }

    public void assertCollegeAccess(Long entityCollegeId){
        if(!isOwner() && (collegeId == null || !collegeId.equals(entityCollegeId))){
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied for this college");
        }
    }
}