package com.dfl.bootcamp;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** Who a question is counted against, and what the limits keep in memory. The clock is moved by hand. */
class ChatLimitsTest {

    private final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2026-12-21T12:00:00Z"));

    private ChatLimits limits(int perVisitor, Duration window) {
        return new ChatLimits(perVisitor, window, 1_000_000, 1, now::get);
    }

    private void advance(Duration time) {
        now.set(now.get().plus(time));
    }

    @Test
    void theCallerIsTheEntryCountedFromTheRight() {
        assertEquals("203.0.113.7", ChatLimits.entryFromRight(List.of("198.51.100.1, 203.0.113.7"), 1));
        assertEquals("203.0.113.7", ChatLimits.entryFromRight(List.of("198.51.100.1", "203.0.113.7"), 1), "the header sent twice");
        assertEquals("203.0.113.7", ChatLimits.entryFromRight(List.of("198.51.100.1,203.0.113.7,192.0.2.10"), 2), "behind a load balancer");
        assertNull(ChatLimits.entryFromRight(List.of("203.0.113.7"), 2));
        assertNull(ChatLimits.entryFromRight(List.of(), 1));
        assertNull(ChatLimits.entryFromRight(null, 1));
    }

    @Test
    void onlyAddressLiteralsAreAccepted() {
        assertEquals("203.0.113.7", ChatLimits.addressKey("203.0.113.7"));
        assertEquals("203.0.113.7", ChatLimits.addressKey("::ffff:203.0.113.7"), "an IPv4 address written as IPv6");
        for (String notAnAddress : new String[] {"", "unknown", "localhost", "example.com", "203.0.113.256", "203.0.113",
                "zz:zz", ".:1", "example.com:80", "fe80::1%en0", "2001:db8::1::2"}) {
            assertNull(ChatLimits.addressKey(notAnAddress), notAnAddress);
        }
    }

    @Test
    void ipv6AddressesInOneNetworkShareAnAllowance() {
        assertEquals("2001:db8:1:2::/64", ChatLimits.addressKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd"));
        assertEquals("2001:db8:1:2::/64", ChatLimits.addressKey("[2001:db8:1:2::1]"));

        ChatLimits limits = limits(2, Duration.ofMinutes(10));
        assertTrue(limits.admit(List.of("2001:db8:1:2::1")).allowed());
        assertTrue(limits.admit(List.of("2001:db8:1:2::2")).allowed());
        assertFalse(limits.admit(List.of("2001:db8:1:2:ffff::3")).allowed(), "a new address in the same /64 got a fresh allowance");
        assertTrue(limits.admit(List.of("2001:db8:1:3::1")).allowed(), "the next /64 is another network");
    }

    @Test
    void requestsWithoutAUsableAddressShareOneAllowance() {
        ChatLimits limits = limits(2, Duration.ofMinutes(10));
        assertTrue(limits.admit(null).allowed());
        assertTrue(limits.admit(List.of("not-an-address")).allowed());
        assertFalse(limits.admit(List.of()).allowed());
        assertTrue(limits.admit(List.of("203.0.113.7")).allowed());
    }

    @Test
    void anAddressIsHeldOnlyUntilItsAllowanceIsWholeAgain() {
        ChatLimits limits = limits(30, Duration.ofMinutes(10));
        for (int i = 0; i < 30; i++) limits.admit(List.of("203.0.113.7"));
        advance(Duration.ofMinutes(10).minusSeconds(1));
        limits.admit(List.of("198.51.100.4"));
        assertEquals(2, limits.heldAddresses(), "30 questions take the whole window to come back");
        advance(Duration.ofSeconds(1));
        limits.admit(List.of("198.51.100.4"));
        assertEquals(1, limits.heldAddresses(), "an address was kept after its allowance was whole again");
    }

    @Test
    void holdsNoMoreThanMaxVisitorsAddresses() {
        ChatLimits limits = limits(30, Duration.ofMinutes(10));
        for (int i = 0; i < ChatLimits.MAX_VISITORS + 50; i++) {
            limits.admit(List.of("10." + (i >> 16 & 255) + "." + (i >> 8 & 255) + "." + (i & 255)));
        }
        assertEquals(ChatLimits.MAX_VISITORS, limits.heldAddresses());
    }

    @Test
    void retryAfterIsInWholeSecondsAndNeverZero() {
        ChatLimits limits = limits(7, Duration.ofMinutes(1));   // one question back every 8.571 s
        for (int i = 0; i < 7; i++) limits.admit(List.of("203.0.113.7"));
        assertEquals(9, limits.admit(List.of("203.0.113.7")).retryAfterSeconds());
        advance(Duration.ofSeconds(8));
        assertEquals(1, limits.admit(List.of("203.0.113.7")).retryAfterSeconds());
        advance(Duration.ofMillis(568));
        assertTrue(limits.admit(List.of("203.0.113.7")).allowed());
    }

    @Test
    void settingsThatWouldSwitchALimitOffAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> new ChatLimits(0, Duration.ofMinutes(10), 500, 1, now::get));
        assertThrows(IllegalArgumentException.class, () -> new ChatLimits(30, Duration.ZERO, 500, 1, now::get));
        assertThrows(IllegalArgumentException.class, () -> new ChatLimits(30, Duration.ofMinutes(10), 0, 1, now::get));
        assertThrows(IllegalArgumentException.class, () -> new ChatLimits(30, Duration.ofMinutes(10), 500, 0, now::get));
    }
}
