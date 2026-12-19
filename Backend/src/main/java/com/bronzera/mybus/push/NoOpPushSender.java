package com.bronzera.mybus.push;

import java.util.List;

public class NoOpPushSender implements PushSender {

    @Override
    public SendResult send(List<String> tokens, PushMessage message) {
        return SendResult.empty();
    }
}
