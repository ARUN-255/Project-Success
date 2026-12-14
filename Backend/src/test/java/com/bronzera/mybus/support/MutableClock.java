package com.bronzera.mybus.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.concurrent.atomic.AtomicReference;

public class MutableClock extends Clock {

    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    public static final Instant DEFAULT_INSTANT =
            ZonedDateTime.of(2026, 12, 14, 8, 0, 0, 0, IST).toInstant();

    private final AtomicReference<Instant> current;
    private final ZoneId zone;

    public MutableClock() {
        this(DEFAULT_INSTANT, IST);
    }

    private MutableClock(Instant initial, ZoneId zone) {
        this.current = new AtomicReference<>(initial);
        this.zone = zone;
    }

    public void setInstant(Instant instant) {
        current.set(instant);
    }

    public void setDateTime(LocalDate date, LocalTime time) {
        current.set(ZonedDateTime.of(date, time, zone).toInstant());
    }

    public void advance(Duration duration) {
        current.updateAndGet(inst -> inst.plus(duration));
    }

    public void reset() {
        current.set(DEFAULT_INSTANT);
    }

    @Override
    public ZoneId getZone() {
        return zone;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        return new MutableClock(current.get(), zone);
    }

    @Override
    public Instant instant() {
        return current.get();
    }
}
