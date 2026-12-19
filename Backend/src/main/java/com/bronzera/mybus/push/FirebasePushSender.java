package com.bronzera.mybus.push;

import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.BatchResponse;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.MulticastMessage;
import com.google.firebase.messaging.Notification;
import com.google.firebase.messaging.SendResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;

public class FirebasePushSender implements PushSender {

    private static final Logger log = LoggerFactory.getLogger(FirebasePushSender.class);
    private static final int BATCH_SIZE = 500;

    private final FirebaseMessaging messaging;

    public FirebasePushSender(FirebaseApp firebaseApp) {
        this.messaging = FirebaseMessaging.getInstance(firebaseApp);
    }

    @Override
    @SuppressWarnings("deprecation")
    public SendResult send(List<String> tokens, PushMessage message) {
        if (tokens == null || tokens.isEmpty()) {
            return SendResult.empty();
        }

        int totalSent = 0;
        int totalFailed = 0;
        List<String> invalidTokens = new ArrayList<>();

        AndroidConfig androidConfig = AndroidConfig.builder()
            .setPriority(AndroidConfig.Priority.HIGH)
            .setNotification(
                AndroidNotification.builder()
                    .setChannelId(message.androidChannelId())
                    .build()
            )
            .build();

        Notification notification = Notification.builder()
            .setTitle(message.title())
            .setBody(message.body())
            .build();

        for (int start = 0; start < tokens.size(); start += BATCH_SIZE) {
            int end = Math.min(start + BATCH_SIZE, tokens.size());
            List<String> batch = tokens.subList(start, end);

            MulticastMessage.Builder builder = MulticastMessage.builder()
                .addAllTokens(batch)
                .setNotification(notification)
                .setAndroidConfig(androidConfig);

            if (message.data() != null && !message.data().isEmpty()) {
                builder.putAllData(message.data());
            }

            try {
                BatchResponse response = messaging.sendEachForMulticast(builder.build());
                totalSent += response.getSuccessCount();
                totalFailed += response.getFailureCount();

                List<SendResponse> responses = response.getResponses();
                for (int i = 0; i < responses.size(); i++) {
                    SendResponse r = responses.get(i);
                    if (!r.isSuccessful() && r.getException() != null) {
                        if (isInvalidTokenError(r.getException())) {
                            invalidTokens.add(batch.get(i));
                        }
                    }
                }
            } catch (FirebaseMessagingException e) {
                totalFailed += batch.size();
                log.warn("FCM multicast send failed for type={} batchSize={} code={}",
                    message.type(), batch.size(), e.getMessagingErrorCode());
            }
        }

        return new SendResult(totalSent, totalFailed, invalidTokens);
    }

    private boolean isInvalidTokenError(FirebaseMessagingException ex) {
        MessagingErrorCode code = ex.getMessagingErrorCode();
        return code == MessagingErrorCode.UNREGISTERED
            || code == MessagingErrorCode.INVALID_ARGUMENT
            || code == MessagingErrorCode.SENDER_ID_MISMATCH;
    }
}
