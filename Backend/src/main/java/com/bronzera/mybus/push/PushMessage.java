package com.bronzera.mybus.push;

import java.util.Map;

public record PushMessage(
    String type,
    String title,
    String body,
    Map<String, String> data,
    String androidChannelId
) {
    public static final String CHANNEL_BUS_UPDATES = "bus-updates";
}
