package xyz.xanderxx.pluhub;
import org.junit.Test;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import static org.junit.Assert.*;
public class SessionRenewFlowTest {
    static final long NOW=1800000000000L,DAY=86400000L;
    static final String TOKEN="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    static class Fixture {
        final SecretKeySpec key=new SecretKeySpec(new byte[32],"AES");
        final SessionRecord old=SessionRecord.create(TOKEN,NOW,NOW+SessionPolicy.MAX_TTL,NOW,NOW);
        final SessionRecord next=SessionRecord.create(TOKEN,NOW+DAY,NOW+DAY+SessionPolicy.MAX_TTL,NOW+DAY-100,NOW+DAY);
        final SessionCipher.Sealed previous=seal(old);SessionCipher.Sealed stored=previous;
        int generation=7,restores=0,verifies=0;long now=NOW+DAY;
        Fixture()throws Exception{}
        SessionCipher.Sealed seal(SessionRecord r)throws Exception{return SessionCipher.seal(key,r.json().toString().getBytes(StandardCharsets.UTF_8));}
        void guard()throws Exception{if(generation!=7)throw new SecureSessionFailure("PLU_SESSION_GENERATION");}
        SessionRecord read(SessionCipher.Sealed s)throws Exception{return SessionRecord.parse(new JSONObject(new String(SessionCipher.open(key,s.iv,s.bytes),StandardCharsets.UTF_8)),now);}
        void verify(SessionRecord r)throws Exception{guard();SessionPostcondition.require(r,7,read(stored),generation,now);verifies++;}
        void restore()throws Exception{guard();SessionPostcondition.require(old,7,read(previous),generation,now);stored=previous;restores++;}
        SessionRenewFlow.Result run(SessionSaveFlow.Action write,SessionSaveFlow.Action render,SessionSaveFlow.Action schedule)throws Exception{
            return SessionRenewFlow.run(write,()->verify(next),()->restore(),()->verify(old),render,schedule);
        }
    }
    @Test public void successfulWindowPersistsAndVerifiesTwiceWithoutRotatingToken()throws Exception{
        Fixture f=new Fixture();SessionRenewFlow.Result r=f.run(()->f.stored=f.seal(f.next),()->{},()->{});
        assertTrue(r.persisted);assertTrue(r.widgetsUpdated);assertEquals(0,f.restores);assertEquals(2,f.verifies);assertEquals(TOKEN,f.read(f.stored).token);
        assertEquals(f.next.deadline,f.read(f.stored).deadline);assertFalse(f.next.valid(f.next.deadline));
    }
    @Test public void optionalFailureIsNotAFalseLogoutOrSkippedOtherJob()throws Exception{
        Fixture f=new Fixture();int[] effects={0};SessionRenewFlow.Result r=f.run(()->f.stored=f.seal(f.next),()->{throw new Exception("synthetic raw private cause");},()->effects[0]++);
        assertTrue(r.persisted);assertFalse(r.widgetsUpdated);assertEquals(1,effects[0]);assertEquals(0,f.restores);
    }
    @Test public void failedWriteRestoresExactPriorCiphertextNotFreshTtl()throws Exception{
        Fixture f=new Fixture();SessionRenewFlow.Result r=f.run(()->{throw new SecureSessionFailure("PLU_SESSION_WRITE");},()->{},()->{});
        assertFalse(r.persisted);assertEquals("PLU_SESSION_WRITE",r.code);assertSame(f.previous,f.stored);assertEquals(f.old.deadline,f.read(f.stored).deadline);assertEquals(1,f.restores);assertEquals(1,f.verifies);
    }
    @Test public void tamperedNewReadbackRestoresAuthenticatedOriginalEnvelope()throws Exception{
        Fixture f=new Fixture();SessionRenewFlow.Result r=f.run(()->{f.stored=f.seal(f.next);f.stored.bytes[0]^=1;},()->{},()->{});
        assertFalse(r.persisted);assertEquals("PLU_SESSION_UNAVAILABLE",r.code);assertTrue(Arrays.equals(f.previous.bytes,f.stored.bytes));assertEquals(1,f.restores);f.verify(f.old);
    }
    @Test public void postWidgetFailureAlsoRequiresOldPostcondition()throws Exception{
        Fixture f=new Fixture();SessionRenewFlow.Result r=f.run(()->f.stored=f.seal(f.next),()->f.stored.bytes[0]^=1,()->{});
        assertFalse(r.persisted);assertEquals(1,f.restores);assertTrue(f.read(f.stored).same(f.old));
    }
    @Test public void generationChangeNeverRestoresOverLogoutOrNewAccount()throws Exception{
        Fixture f=new Fixture();try{f.run(()->f.stored=f.seal(f.next),()->f.generation++,()->{});fail();}
        catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_GENERATION",expected.code);}assertEquals(0,f.restores);
    }
    @Test public void expiredPriorWindowOrInvalidPriorCipherCannotClaimRetained()throws Exception{
        Fixture f=new Fixture();f.now=f.old.deadline;
        try{f.run(()->{throw new SecureSessionFailure("PLU_SESSION_WRITE");},()->{},()->{});fail();}catch(IllegalArgumentException expected){}assertEquals(0,f.restores);
        Fixture g=new Fixture();g.previous.bytes[0]^=1;
        try{g.run(()->{throw new SecureSessionFailure("PLU_SESSION_WRITE");},()->{},()->{});fail();}catch(javax.crypto.AEADBadTagException expected){}assertEquals(0,g.restores);
    }
    @Test public void failedOldReadbackCannotReturnRetainedTrue()throws Exception{
        try{SessionRenewFlow.run(()->{throw new SecureSessionFailure("PLU_SESSION_WRITE");},()->{},()->{},()->{throw new SecureSessionFailure("PLU_SESSION_READBACK");},()->{},()->{});fail();}
        catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_READBACK",expected.code);}
    }
}
