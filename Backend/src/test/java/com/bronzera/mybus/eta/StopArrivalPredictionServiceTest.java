package com.bronzera.mybus.eta;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class StopArrivalPredictionServiceTest {

    @Test
    void computesMedianForOddAndEvenSamplesIgnoringOutliers() {
        assertThat(StopArrivalPredictionService.medianMinutes(List.of(2.0, 4.0, 30.0))).isEqualTo(4);
        assertThat(StopArrivalPredictionService.medianMinutes(List.of(2.0, 4.0, 6.0, 40.0))).isEqualTo(5);
        assertThat(StopArrivalPredictionService.medianMinutes(List.of(-3.0, -1.0, 0.0, 2.0, 4.0))).isEqualTo(0);
    }
}
