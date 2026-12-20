package com.bronzera.mybus.push;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AdminDeviceTokenRepository extends JpaRepository<AdminDeviceToken, Long> {

    Optional<AdminDeviceToken> findByToken(String token);

    @Query("SELECT adt.token AS token, adt.language AS language FROM AdminDeviceToken adt "
         + "WHERE adt.admin.active = true AND (adt.admin.college.id = :collegeId OR adt.admin.owner = true)")
    List<DeviceTokenRepository.TokenLanguageProjection> findActiveTokensForCollegeOrOwner(@Param("collegeId") Long collegeId);

    @Modifying
    @Query("DELETE FROM AdminDeviceToken adt WHERE adt.admin.id = :adminId AND adt.token = :token")
    int deleteByAdminIdAndToken(@Param("adminId") Long adminId, @Param("token") String token);

    @Modifying
    @Query("DELETE FROM AdminDeviceToken adt WHERE adt.token IN :tokens")
    int deleteByTokenIn(@Param("tokens") Collection<String> tokens);
}
