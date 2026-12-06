package xyz.xanderxx.pluhub;
import org.junit.Test;
import static org.junit.Assert.*;
public class SessionPolicyTest {
    @Test public void clockOffsetReproductionDoesNotSilentlyRelaxAbsoluteExpiry() {
        long serverNow=1800000000000L;String token="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        assertTrue(SessionPolicy.valid(token,serverNow+SessionPolicy.MAX_TTL,serverNow));
        assertFalse(SessionPolicy.valid(token,serverNow+SessionPolicy.MAX_TTL,serverNow-1000));
    }
    @Test public void sessionBoundaryIsAbsoluteAndBounded() {
        long now=1700000000000L;String token="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        assertTrue(SessionPolicy.valid(token,now+SessionPolicy.MAX_TTL,now));
        assertFalse(SessionPolicy.valid(token,now+SessionPolicy.MAX_TTL+1,now));
        assertFalse(SessionPolicy.valid(token,now,now));
        assertFalse(SessionPolicy.valid("short",now+1000,now));
        assertFalse(SessionPolicy.valid(null,now+1000,now));
        assertFalse(SessionPolicy.valid(token,now+1,now+2));
    }
}
