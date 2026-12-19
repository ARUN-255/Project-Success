package com.bronzera.mybus.push;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PushDisabledTest {

    @Test
    void whenCredentialsFileIsBlankPushIsDisabledAndReturnsNoOpSender() {
        PushConfig config = new PushConfig();
        PushSender sender = config.pushSender("");

        assertThat(sender).isInstanceOf(NoOpPushSender.class);
        PushSender.SendResult result = sender.send(
            List.of("tok-1"),
            new PushMessage("started", "Title", "Body", Map.of(), PushMessage.CHANNEL_BUS_UPDATES)
        );
        assertThat(result.sent()).isZero();
        assertThat(result.failed()).isZero();
        assertThat(result.invalidTokens()).isEmpty();
    }
}
