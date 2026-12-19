package com.bronzera.mybus.push;

import java.util.List;

public interface PushSender {

    SendResult send(List<String> tokens, PushMessage message);

    record SendResult(int sent, int failed, List<String> invalidTokens) {
        public static SendResult empty() {
            return new SendResult(0, 0, List.of());
        }
    }
}
