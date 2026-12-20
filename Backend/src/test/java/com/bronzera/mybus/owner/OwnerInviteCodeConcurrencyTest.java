package com.bronzera.mybus.owner;

import com.bronzera.mybus.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;

class OwnerInviteCodeConcurrencyTest extends IntegrationTestBase {

    @Autowired
    private OwnerPortalService ownerPortalService;

    @Autowired
    private AdminAccessRequestRepository accessRequestRepository;

    @Test
    void concurrentRedemptionOfSameInviteCodeCreatesExactlyOneRequest() throws Exception {
        Long collegeId = testData.createCollege("Invite Race College", "invrace.edu");
        Long ownerId = testData.createAdmin(collegeId, "owner@invrace.edu", true);
        String code = ownerPortalService.generateInviteCode(ownerId, 7).code();

        int contenders = 2;
        ExecutorService pool = Executors.newFixedThreadPool(contenders);
        CountDownLatch ready = new CountDownLatch(contenders);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger(0);
        AtomicInteger rejected = new AtomicInteger(0);

        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < contenders; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                ready.countDown();
                try {
                    start.await(5, TimeUnit.SECONDS);
                    ownerPortalService.submitAccessRequest(
                            collegeId,
                            "contender" + idx + "@invrace.edu",
                            "Contender " + idx,
                            "StrongPass123!",
                            code
                    );
                    succeeded.incrementAndGet();
                } catch (ResponseStatusException e) {
                    if (e.getStatusCode().value() == 400) {
                        rejected.incrementAndGet();
                    } else {
                        throw e;
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new RuntimeException(e);
                }
            }));
        }

        ready.await(5, TimeUnit.SECONDS);
        start.countDown();
        for (Future<?> f : futures) {
            f.get(15, TimeUnit.SECONDS);
        }
        pool.shutdownNow();

        assertEquals(1, succeeded.get(), "Exactly one concurrent redemption must succeed");
        assertEquals(1, rejected.get(), "The losing concurrent redemption must fail with 400");
        assertEquals(1L, accessRequestRepository.count(), "Exactly one access request row must be created");
    }
}
