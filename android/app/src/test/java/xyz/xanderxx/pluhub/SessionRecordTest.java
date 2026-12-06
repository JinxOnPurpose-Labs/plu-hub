package xyz.xanderxx.pluhub;
import org.junit.Test;
import org.json.JSONObject;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.*;
public class SessionRecordTest {
    static final long NOW=1800000000000L,TTL=SessionPolicy.MAX_TTL;
    static final String TOKEN="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    @Test public void encryptedTimingRoundtripAndPostconditionKeepCanonicalExpiry()throws Exception{
        SessionRecord a=SessionRecord.create(TOKEN,NOW+1000,NOW+1000+TTL,NOW,NOW+100);
        assertEquals(NOW+TTL,a.deadline);assertEquals(NOW+1000+TTL,a.expiresAt);
        SecretKeySpec key=new SecretKeySpec(new byte[32],"AES");SessionCipher.Sealed sealed=SessionCipher.seal(key,a.json().toString().getBytes(StandardCharsets.UTF_8));
        SessionRecord b=SessionRecord.parse(new JSONObject(new String(SessionCipher.open(key,sealed.iv,sealed.bytes),StandardCharsets.UTF_8)),NOW+200);
        SessionPostcondition.require(a,1,b,1,NOW+200);assertTrue(a.same(b));assertEquals(a.deadline,b.deadline);
        assertFalse(b.valid(a.deadline));assertFalse(b.valid(NOW-1));
    }
    @Test public void legacyDoesNotGainFreshLifetimeOrTiming()throws Exception{
        JSONObject old=new JSONObject();old.put("token",TOKEN);old.put("expiresAt",NOW+TTL);
        SessionRecord r=SessionRecord.parse(old,NOW);assertFalse(r.timed);assertEquals(NOW+TTL,r.deadline);assertEquals(2,r.json().length());assertFalse(r.valid(NOW+TTL));
        try{SessionRecord.parse(old,NOW-1);fail();}catch(IllegalArgumentException expected){}
    }
    @Test public void partialMalformedOrExtendedMetadataCannotFallBackToLegacy()throws Exception{
        SessionRecord r=SessionRecord.create(TOKEN,NOW+1000,NOW+1000+TTL,NOW,NOW);
        for(String field:new String[]{"issuedAt","startedAt","deadline"}){
            JSONObject d=r.json();d.remove(field);reject(d);
            d=r.json();d.put(field,"1800000000000");reject(d);
        }
        JSONObject d=r.json();d.put("deadline",r.deadline+1);reject(d);
        d=r.json();d.put("extra",1);reject(d);
        d=new JSONObject();d.put("token",TOKEN);d.put("expiresAt",NOW+TTL);d.put("issuedAt",JSONObject.NULL);reject(d);
    }
    @Test public void nativeAnchorCannotBeRefreshedByReadOrBorrowedAcrossGeneration()throws Exception{
        SessionAnchor a=new SessionAnchor();try{a.require(0,0,NOW);fail();}catch(SecureSessionFailure expected){}
        a.arm(1,NOW);assertEquals(NOW,a.require(1,1,NOW+10000));assertEquals(NOW,a.require(1,1,NOW+20000));
        a.clear();a.arm(2,NOW+20000);try{a.require(1,2,NOW+20001);fail();}catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_GENERATION",expected.code);}
        try{a.require(2,2,NOW);fail();}catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_TIME_RANGE",expected.code);}
    }
    @Test public void changedGenerationOrMetadataFailsReadback()throws Exception{
        SessionRecord a=SessionRecord.create(TOKEN,NOW+1000,NOW+1000+TTL,NOW,NOW),b=SessionRecord.create(TOKEN,NOW+1000,NOW+1000+TTL,NOW+1,NOW+1);
        try{SessionPostcondition.require(a,1,b,1,NOW+2);fail();}catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_READBACK",expected.code);}
        try{SessionPostcondition.require(a,1,a,2,NOW+2);fail();}catch(SecureSessionFailure expected){assertEquals("PLU_SESSION_GENERATION",expected.code);}
    }
    @Test public void widgetPreviewRequiresLocalDeadlineAndUnchangedCanonicalBinding()throws Exception{
        SessionRecord a=SessionRecord.create(TOKEN,NOW+1000,NOW+1000+TTL,NOW,NOW);
        String owner=WidgetPolicy.fingerprint(TOKEN),account="a".repeat(64);
        assertTrue(WidgetPolicy.snapshotValid(owner,owner,account,a.expiresAt,a,NOW,NOW+1));
        assertFalse(WidgetPolicy.snapshotValid(owner,owner,account,a.expiresAt,a,NOW,a.deadline));
        assertFalse(WidgetPolicy.snapshotValid(owner,owner,account,a.expiresAt-1,a,NOW,NOW+1));
        assertFalse(WidgetPolicy.snapshotValid(owner,"other",account,a.expiresAt,a,NOW,NOW+1));
    }
    static void reject(JSONObject data)throws Exception{try{SessionRecord.parse(data,NOW);fail();}catch(IllegalArgumentException|org.json.JSONException expected){}}
}
