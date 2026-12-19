package com.bronzera.mybus.push;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DeviceTokenRepository extends JpaRepository<DeviceToken, Long> {

    interface TokenLanguageProjection {
        String getToken();
        String getLanguage();
    }

    Optional<DeviceToken> findByToken(String token);

    @Query("SELECT dt.token AS token, dt.language AS language FROM DeviceToken dt WHERE dt.student.id IN :studentIds")
    List<TokenLanguageProjection> findTokensWithLanguageByStudentIds(@Param("studentIds") Collection<Long> studentIds);

    @Modifying
    @Query("DELETE FROM DeviceToken dt WHERE dt.student.id = :studentId AND dt.token = :token")
    int deleteByStudentIdAndToken(@Param("studentId") Long studentId, @Param("token") String token);

    @Modifying
    @Query("DELETE FROM DeviceToken dt WHERE dt.token IN :tokens")
    int deleteByTokenIn(@Param("tokens") Collection<String> tokens);

    @Modifying
    @Query("DELETE FROM DeviceToken dt WHERE dt.student.id = :studentId")
    int deleteByStudentId(@Param("studentId") Long studentId);
}
