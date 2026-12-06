package xyz.xanderxx.pluhub;
import org.junit.Test;
import static org.junit.Assert.*;

public class SessionTimingTest {
    private static final String TOKEN="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    private static final long BASE=1800000000000L,TTL=SessionPolicy.MAX_TTL;
    @Test public void smallClockDifferenceDoesNotRejectValidServerLifetime(){
        long start=BASE,issued=BASE+1000,expiry=issued+TTL,now=BASE+500;
        assertFalse(SessionPolicy.valid(TOKEN,expiry,now)); // Original reproduced defect.
        long deadline=SessionTiming.localDeadline(issued,expiry,start,now);
        assertEquals(start+TTL,deadline);
        assertTrue(SessionTiming.validSaved(TOKEN,issued,expiry,start,deadline,now));
        assertEquals(BASE+1000+TTL,expiry); // Server binding is not rewritten/clamped.
    }
    @Test public void earlierCanonicalExpiryWinsAndNetworkDelayNeverRestartsLifetime(){
        long start=BASE,issued=BASE-1000,expiry=issued+TTL;
        assertEquals(expiry,SessionTiming.localDeadline(issued,expiry,start,BASE+500));
        assertEquals(BASE+TTL,SessionTiming.localDeadline(BASE+1000,BASE+1000+TTL,start,BASE+60000));
    }
    @Test public void localExpiryAndMetadataCannotBeExtendedOnRead(){
        long issued=BASE+1000,expiry=issued+TTL,deadline=BASE+TTL;
        assertFalse(SessionTiming.validSaved(TOKEN,issued,expiry,BASE,deadline+1,BASE+1000));
        assertFalse(SessionTiming.validSaved(TOKEN,issued,expiry,BASE,deadline,deadline));
        assertFalse(SessionTiming.validSaved(TOKEN,issued,expiry,BASE,deadline,BASE-1));
        assertFalse(SessionTiming.validSaved("invalid",issued,expiry,BASE,deadline,BASE+1000));
    }
    @Test public void invalidOrOversizedServerLifetimesFailClosed(){
        long[][] invalid={{BASE,BASE+TTL+1,BASE,BASE},{BASE,BASE,BASE,BASE},{0,BASE+TTL,BASE,BASE},
            {BASE,BASE+TTL,BASE+1,BASE},{BASE,BASE+TTL,BASE,BASE+TTL},
            {BASE,BASE+TTL,BridgeNumbers.MAX_SAFE_INTEGER,BridgeNumbers.MAX_SAFE_INTEGER}};
        for(long[] v:invalid){try{SessionTiming.localDeadline(v[0],v[1],v[2],v[3]);fail("Invalid timing accepted");}catch(IllegalArgumentException expected){}}
    }
}
