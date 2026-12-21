package com.bronzera.mybus.storage;


import com.bronzera.mybus.config.RedisRateLimits;
import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.net.URI;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
public class StorageService {

    private static final Logger log = LoggerFactory.getLogger(StorageService.class);
    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;
    private static final int MAX_UPLOADS_PER_HOUR = 20;

    private static final Map<String, String> ALLOWED_TYPES = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp"
    );

    private final String bucket;
    private final String publicUrl;
    private final S3Presigner presigner;
    private final StringRedisTemplate redisTemplate;
    private final AtomicBoolean warnedBlankPublicUrl = new AtomicBoolean(false);

    public StorageService(
            @Value("${app.r2.account-id:}") String accountId,
            @Value("${app.r2.access-key:}") String accessKey,
            @Value("${app.r2.secret-key:}") String secretKey,
            @Value("${app.r2.bucket:mybus-uploads}") String bucket,
            @Value("${app.r2.public-url:}") String publicUrl,
            @Value("${app.r2.endpoint:}") String endpoint,
            @Value("${app.r2.region:auto}") String region,
            StringRedisTemplate redisTemplate
    ) {
        this.bucket = bucket != null ? bucket.trim() : "";
        this.publicUrl = publicUrl != null ? publicUrl.trim().replaceAll("/+$", "") : "";
        this.redisTemplate = redisTemplate;

        String cleanRegion = !isBlank(region) ? region.trim() : "auto";
        boolean hasTarget = !isBlank(endpoint) || !isBlank(accountId) || !"auto".equalsIgnoreCase(cleanRegion);

        if (isBlank(accessKey) || isBlank(secretKey) || isBlank(this.bucket) || isBlank(this.publicUrl) || !hasTarget) {
            this.presigner = null;
        } else {
            S3Presigner.Builder builder = S3Presigner.builder()
                    .region(Region.of(cleanRegion))
                    .credentialsProvider(StaticCredentialsProvider.create(
                            AwsBasicCredentials.create(accessKey.trim(), secretKey.trim())));

            if (!isBlank(endpoint)) {
                builder.endpointOverride(URI.create(endpoint.trim()));
            } else if (!isBlank(accountId)) {
                builder.endpointOverride(URI.create("https://" + accountId.trim() + ".r2.cloudflarestorage.com"));
            }

            this.presigner = builder.build();
        }
    }

    public PresignedUploadResponse createBusPhotoUpload(Long userId, Long collegeId, String contentType, long sizeBytes) {
        checkUploadRateLimit(userId);
        return createPresignedUpload("buses/" + collegeId + "/" + UUID.randomUUID(), contentType, sizeBytes);
    }

    public PresignedUploadResponse createBugScreenshotUpload(Long userId, String contentType, long sizeBytes) {
        checkUploadRateLimit(userId);
        return createPresignedUpload("bugs/" + UUID.randomUUID(), contentType, sizeBytes);
    }

    public void assertOwnMediaUrl(String url) {
        if (url == null || url.isBlank()) {
            return;
        }
        if (publicUrl.isBlank()) {
            if (warnedBlankPublicUrl.compareAndSet(false, true)) {
                log.warn("app.r2.public-url is blank; skipping media URL validation");
            }
            return;
        }
        if (!url.trim().startsWith(publicUrl + "/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid media URL");
        }
    }

    private void checkUploadRateLimit(Long userId) {
        String key = "upload:rate:" + userId;
        try {
            Long count = RedisRateLimits.incrementWithExpiry(redisTemplate, key, Duration.ofHours(1));
            if (count != null && count > MAX_UPLOADS_PER_HOUR) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many upload requests");
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Redis unavailable during upload rate-limit check (failing closed): {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable. Try again shortly");
        }
    }

    private PresignedUploadResponse createPresignedUpload(String keyPrefix, String contentType, long sizeBytes) {
        if (sizeBytes < 1 || sizeBytes > MAX_IMAGE_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image too large or empty");
        }
        String cleanType = contentType != null ? contentType.trim().toLowerCase() : "";
        String ext = ALLOWED_TYPES.get(cleanType);
        if (ext == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported image type. Allowed: image/jpeg, image/png, image/webp");
        }
        if (presigner == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Image upload is not configured");
        }

        String key = keyPrefix + "." + ext;
        PutObjectRequest objectRequest = PutObjectRequest.builder()
                .bucket(bucket)
                .key(key)
                .contentType(cleanType)
                .contentLength(sizeBytes)
                .build();

        PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(5))
                .putObjectRequest(objectRequest)
                .build();

        PresignedPutObjectRequest presigned = presigner.presignPutObject(presignRequest);
        return new PresignedUploadResponse(presigned.url().toString(), publicUrl + "/" + key, key);
    }

    @PreDestroy
    public void close() {
        if (presigner != null) {
            presigner.close();
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    public record PresignedUploadResponse(String uploadUrl, String publicUrl, String key) {}
}