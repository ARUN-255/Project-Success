package com.bronzera.mybus.storage;

import jakarta.annotation.PreDestroy;

import org.springframework.beans.factory.annotation.Value;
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

@Service
public class StorageService {

    private static final Map<String, String> ALLOWED_TYPES = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp"
    );

    private final String bucket;
    private final String publicUrl;
    private final S3Presigner presigner;

    public StorageService(
            @Value("${app.r2.account-id:}") String accountId,
            @Value("${app.r2.access-key:}") String accessKey,
            @Value("${app.r2.secret-key:}") String secretKey,
            @Value("${app.r2.bucket:mybus-uploads}") String bucket,
            @Value("${app.r2.public-url:}") String publicUrl
    ) {
        this.bucket = bucket != null ? bucket.trim() : "";
        this.publicUrl = publicUrl != null ? publicUrl.trim().replaceAll("/+$", "") : "";

        if (isBlank(accountId) || isBlank(accessKey) || isBlank(secretKey) || isBlank(this.bucket) || isBlank(this.publicUrl)) {
            this.presigner = null;
        } else {
            String endpoint = "https://" + accountId.trim() + ".r2.cloudflarestorage.com";
            this.presigner = S3Presigner.builder()
                    .endpointOverride(URI.create(endpoint))
                    .region(Region.of("auto"))
                    .credentialsProvider(StaticCredentialsProvider.create(
                            AwsBasicCredentials.create(accessKey.trim(), secretKey.trim())))
                    .build();
        }
    }

    public PresignedUploadResponse createBusPhotoUpload(Long collegeId, String contentType) {
        return createPresignedUpload("buses/" + collegeId + "/" + UUID.randomUUID(), contentType);
    }

    public PresignedUploadResponse createBugScreenshotUpload(String contentType) {
        return createPresignedUpload("bugs/" + UUID.randomUUID(), contentType);
    }

    private PresignedUploadResponse createPresignedUpload(String keyPrefix, String contentType) {
        if (presigner == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Image upload is not configured");
        }
        String cleanType = contentType != null ? contentType.trim().toLowerCase() : "";
        String ext = ALLOWED_TYPES.get(cleanType);
        if (ext == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported image type. Allowed: image/jpeg, image/png, image/webp");
        }

        String key = keyPrefix + "." + ext;
        PutObjectRequest objectRequest = PutObjectRequest.builder()
                .bucket(bucket)
                .key(key)
                .contentType(cleanType)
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