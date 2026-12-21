package com.dfl.bootcamp;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Duration;
import java.time.InstantSource;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Limits on the questions that reach the AI model through /api/chat, so that one person or script
 * cannot run up the bill for the Gemini key. The settings are in application.properties.
 *
 * <p>Each caller address has an allowance of {@code chat.limit.visitor-questions}, refilled evenly over
 * {@code chat.limit.visitor-window-minutes}: by default 30 questions at once, then one more every 20
 * seconds. The server makes at most {@code chat.limit.daily-questions} model calls per UTC day. Only a
 * question that is about to go to the model is counted, and a refused one is not.
 *
 * <p>The counts are kept in memory by each running copy of the server. Cloud Run can run several copies
 * and replaces them when it chooses, and a new copy starts from zero. The limits are therefore
 * approximate: the daily figure applies to each copy separately, and again after every restart. The hard
 * stops on spending are set in Google Cloud (DEPLOY.md, step 3c).
 *
 * <p>Questions never reach this class. An address is dropped at the first question to arrive once one
 * window has passed since its own last question, or sooner. Addresses are never logged.
 */
@Singleton
public class ChatLimits {

    private static final Logger LOG = Logger.getLogger(ChatLimits.class);

    /** Most addresses held at once, about 1 MB. Past it, the address that asked longest ago is dropped. */
    static final int MAX_VISITORS = 10_000;

    /** The allowance shared by requests that carry no usable address. */
    static final String UNKNOWN = "unknown";

    private static final long DAY_MILLIS = Duration.ofDays(1).toMillis();
    private static final Pattern IPV4 = Pattern.compile("(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})");
    // Text that Java can only read as an IPv6 literal: it starts with a hex digit or a colon, has a colon,
    // and holds nothing else. Anything outside this could make InetAddress look the name up in DNS.
    private static final Pattern IPV6 = Pattern.compile("(?=.*:)[0-9A-Fa-f:][0-9A-Fa-f:.]*");

    private final int dailyQuestions;
    private final long windowMillis;
    private final long intervalMillis;
    private final int forwardedForPosition;
    private final InstantSource clock;

    /**
     * For each address, the time its allowance is whole again. A question moves that time one interval
     * later. The address is refused while it is more than (window - interval) away. Kept in the order
     * the addresses last asked, so the oldest are dropped first.
     */
    private final Map<String, Long> visitors = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Long> eldest) {
            return size() > MAX_VISITORS;
        }
    };

    private long day = Long.MIN_VALUE;   // the UTC day usedToday belongs to, in days since 1970
    private int usedToday;
    private boolean reportedToday;
    private boolean reportedUnknown;

    @Inject
    ChatLimits(@ConfigProperty(name = "chat.limit.visitor-questions") int visitorQuestions,
               @ConfigProperty(name = "chat.limit.visitor-window-minutes") int windowMinutes,
               @ConfigProperty(name = "chat.limit.daily-questions") int dailyQuestions,
               @ConfigProperty(name = "chat.limit.forwarded-for-position") int forwardedForPosition) {
        this(visitorQuestions, Duration.ofMinutes(windowMinutes), dailyQuestions, forwardedForPosition, InstantSource.system());
    }

    ChatLimits(int visitorQuestions, Duration window, int dailyQuestions, int forwardedForPosition, InstantSource clock) {
        if (visitorQuestions < 1 || window.toMillis() < visitorQuestions || dailyQuestions < 1 || forwardedForPosition < 1) {
            throw new IllegalArgumentException("chat.limit settings must all be 1 or more");
        }
        this.dailyQuestions = dailyQuestions;
        this.windowMillis = window.toMillis();
        this.intervalMillis = windowMillis / visitorQuestions;
        this.forwardedForPosition = forwardedForPosition;
        this.clock = clock;
    }

    /** Whether a question may go to the model. When it may not, how many seconds to wait. */
    public record Verdict(boolean allowed, long retryAfterSeconds) {
        static final Verdict ALLOWED = new Verdict(true, 0);

        static Verdict refused(long waitMillis) {
            return new Verdict(false, Math.max(1, Math.ceilDiv(waitMillis, 1000)));
        }
    }

    /**
     * Counts a question that is about to go to the model, or refuses it. A refused question is not
     * counted, so asking again too early does not make the wait longer.
     *
     * @param forwardedFor the request's X-Forwarded-For values, in the order received
     */
    synchronized Verdict admit(List<String> forwardedFor) {
        long now = clock.millis();
        forgetWholeAllowances(now);

        String visitor = visitorOf(forwardedFor);
        long wholeAt = Math.max(visitors.getOrDefault(visitor, now), now);
        long visitorWait = wholeAt - now - (windowMillis - intervalMillis);

        long today = Math.floorDiv(now, DAY_MILLIS);
        if (today != day) {
            day = today;
            usedToday = 0;
            reportedToday = false;
        }
        long dailyWait = usedToday < dailyQuestions ? 0 : (today + 1) * DAY_MILLIS - now;
        if (dailyWait > 0 && !reportedToday) {
            reportedToday = true;
            LOG.warnf("Chat reached its daily limit of %d model calls on this copy of the server. Questions are refused until 00:00 UTC.", dailyQuestions);
        }

        if (visitorWait > 0 || dailyWait > 0) return Verdict.refused(Math.max(visitorWait, dailyWait));
        visitors.put(visitor, wholeAt + intervalMillis);
        usedToday++;
        return Verdict.ALLOWED;
    }

    /**
     * The allowance a request draws on. On Cloud Run the caller's address arrives in X-Forwarded-For.
     * Google's load balancer documentation says its front end adds the address it received the request
     * from after anything the caller sent, and does not check the entries before it
     * (cloud.google.com/load-balancing/docs/https, "X-Forwarded-For header"). Cloud Run's own documentation
     * says nothing more about it. So the address is read from the end of the header:
     * {@code chat.limit.forwarded-for-position} is 1 when Cloud Run is reached directly. That holds whether
     * the front end adds to the caller's value or replaces it, and nothing the caller writes is used.
     *
     * <p>An IPv6 address is grouped by its first 64 bits: a home or office network usually has a whole
     * /64 to itself, and could otherwise ask each question from a new address. A request without a usable
     * address shares one allowance with the others like it. On Cloud Run that should not happen, so the
     * first one is logged.
     */
    private String visitorOf(List<String> forwardedFor) {
        String entry = entryFromRight(forwardedFor, forwardedForPosition);
        String address = entry == null ? null : addressKey(entry);
        if (address != null) return address;
        if (!reportedUnknown) {
            reportedUnknown = true;
            LOG.warn("A chat request had no usable caller address in X-Forwarded-For. Requests like it share one allowance.");
        }
        return UNKNOWN;
    }

    /** The entry {@code position} places from the right of the X-Forwarded-For values, or null if there is none. */
    static String entryFromRight(List<String> values, int position) {
        if (values == null || values.isEmpty()) return null;
        String[] entries = String.join(",", values).split(",", -1);
        int at = entries.length - position;
        return at >= 0 ? entries[at].strip() : null;
    }

    /** An IPv4 address, or an IPv6 address as its /64 network. Null for anything else. Never looks a name up. */
    static String addressKey(String entry) {
        String text = entry.startsWith("[") && entry.endsWith("]") ? entry.substring(1, entry.length() - 1) : entry;
        Matcher v4 = IPV4.matcher(text);
        if (v4.matches()) {
            int[] parts = new int[4];
            for (int i = 0; i < 4; i++) {
                parts[i] = Integer.parseInt(v4.group(i + 1));
                if (parts[i] > 255) return null;
            }
            return parts[0] + "." + parts[1] + "." + parts[2] + "." + parts[3];
        }
        if (!IPV6.matcher(text).matches()) return null;
        try {
            InetAddress address = InetAddress.getByName(text);
            if (address instanceof Inet4Address) return address.getHostAddress();   // an IPv4 address written as IPv6
            byte[] b = address.getAddress();
            StringBuilder network = new StringBuilder();
            for (int i = 0; i < 8; i += 2) network.append(Integer.toHexString((b[i] & 0xff) << 8 | (b[i + 1] & 0xff))).append(':');
            return network.append(":/64").toString();
        } catch (UnknownHostException e) {
            return null;
        }
    }

    /**
     * Drops addresses whose allowance is whole again, which are no different from an address never seen,
     * starting with the one that asked longest ago and stopping at the first that is not whole. Everything
     * ahead of an address last asked before it did, so each is dropped at the first question to arrive
     * once a window has passed since its own last question.
     */
    private void forgetWholeAllowances(long now) {
        var oldest = visitors.values().iterator();
        while (oldest.hasNext() && oldest.next() <= now) oldest.remove();
    }

    /** For tests: how many addresses are held. */
    synchronized int heldAddresses() {
        return visitors.size();
    }
}
