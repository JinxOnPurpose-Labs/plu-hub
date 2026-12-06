package xyz.xanderxx.pluhub;
import org.junit.Test;
import java.util.ArrayList;
import java.util.List;
import static org.junit.Assert.*;

public class SessionSaveFlowTest {
    @Test public void criticalStagesFailBeforeAnyOptionalEffect()throws Exception {
        for(String code:new String[]{"PLU_SESSION_KEYSTORE","PLU_SESSION_ENCRYPT","PLU_SESSION_PRIVATE_CLEAR","PLU_SESSION_WRITE"}){
            List<String> calls=new ArrayList<>();
            try{SessionSaveFlow.run(()->{calls.add("save");throw new SecureSessionFailure(code);},()->calls.add("verify"),()->calls.add("widget"));fail();}
            catch(SecureSessionFailure failure){assertEquals(code,failure.code);}
            assertEquals(java.util.Arrays.asList("save"),calls);
        }
    }
    @Test public void readbackBeforeWidgetsIsRequired()throws Exception {
        List<String> calls=new ArrayList<>();
        try{SessionSaveFlow.run(()->calls.add("save"),()->{calls.add("verify");throw new SecureSessionFailure("PLU_SESSION_READBACK");},()->calls.add("widget"));fail();}
        catch(SecureSessionFailure failure){assertEquals("PLU_SESSION_READBACK",failure.code);}
        assertEquals(java.util.Arrays.asList("save","verify"),calls);
    }
    @Test public void optionalExceptionsDoNotSkipEitherPostconditionOrOtherEffects()throws Exception {
        List<String> calls=new ArrayList<>();
        boolean result=SessionSaveFlow.run(()->calls.add("save"),()->calls.add("verify"),()->{calls.add("render");throw new SecurityException("synthetic");},()->{calls.add("schedule");throw new IllegalStateException("synthetic");});
        assertFalse(result);assertEquals(java.util.Arrays.asList("save","verify","render","schedule","verify"),calls);
    }
    @Test public void optionalReadInvalidationCannotProduceAuthenticationSuccess()throws Exception {
        boolean[] valid={true};
        try{SessionSaveFlow.run(()->{},()->{if(!valid[0])throw new SecureSessionFailure("PLU_SESSION_READBACK");},()->{valid[0]=false;throw new SecurityException("synthetic");});fail();}
        catch(SecureSessionFailure failure){assertEquals("PLU_SESSION_READBACK",failure.code);}
    }
    @Test public void successfulFlowVerifiesTwiceAndReportsTrue()throws Exception {
        int[] checks={0};assertTrue(SessionSaveFlow.run(()->{},()->checks[0]++,()->{}));assertEquals(2,checks[0]);
    }
    @Test public void safeFailureCannotRetainRawCauseOrArbitraryCode()throws Exception {
        try{SecureSessionFailure.at("PLU_SESSION_KEYSTORE",()->{throw new Exception("SYNTHETIC_SECRET_DETAIL");});fail();}
        catch(SecureSessionFailure f){assertEquals("PLU_SESSION_KEYSTORE",f.code);assertNull(f.getCause());assertFalse(f.toString().contains("SYNTHETIC_SECRET"));}
        assertEquals("PLU_SESSION_UNAVAILABLE",new SecureSessionFailure("SYNTHETIC_SECRET_DETAIL").code);
        assertEquals("PLU_SESSION_UNAVAILABLE",new SecureSessionFailure(null).code);
    }
    @Test public void identityExpiryGenerationAndClockPostconditionsRemainFailClosed()throws Exception {
        String token="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";long now=1800000000000L,expiry=now+SessionPolicy.MAX_TTL;
        SessionPostcondition.require(token,expiry,1,token,expiry,1,now);
        reject("PLU_SESSION_READBACK",token,expiry,1,"BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",expiry,1,now);
        reject("PLU_SESSION_READBACK",token,expiry,1,token,expiry-1,1,now);
        reject("PLU_SESSION_READBACK",token,expiry,1,null,expiry,1,now);
        reject("PLU_SESSION_GENERATION",token,expiry,1,token,expiry,2,now);
        reject("PLU_SESSION_TIME_RANGE",token,expiry,1,token,expiry,1,now-1000);
        reject("PLU_SESSION_EXPIRED",token,expiry,1,token,expiry,1,expiry);
    }
    @Test public void realCipherReadbackIsRequiredAgainAfterOptionalEffects()throws Exception {
        javax.crypto.SecretKey key=new javax.crypto.spec.SecretKeySpec(new byte[32],"AES");
        String token="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";long now=1800000000000L,expiry=now+10000;
        SessionCipher.Sealed[] record={null};int[] reads={0};
        SessionSaveFlow.Action save=()->{org.json.JSONObject data=new org.json.JSONObject();data.put("token",token);data.put("expiresAt",expiry);record[0]=SessionCipher.seal(key,data.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));};
        SessionSaveFlow.Action verify=()->SecureSessionFailure.at("PLU_SESSION_READBACK",()->{
            reads[0]++;org.json.JSONObject data=new org.json.JSONObject(new String(SessionCipher.open(key,record[0].iv,record[0].bytes),java.nio.charset.StandardCharsets.UTF_8));
            SessionPostcondition.require(token,expiry,1,data.getString("token"),data.getLong("expiresAt"),1,now);return null;
        });
        assertTrue(SessionSaveFlow.run(save,verify));assertEquals(2,reads[0]);
        try{SessionSaveFlow.run(save,verify,()->record[0].bytes[0]^=1);fail();}
        catch(SecureSessionFailure failure){assertEquals("PLU_SESSION_READBACK",failure.code);assertNull(failure.getCause());}
    }
    private static void reject(String code,String token,long expiry,long expected,String actual,long actualExpiry,long generation,long now)throws Exception{
        try{SessionPostcondition.require(token,expiry,expected,actual,actualExpiry,generation,now);fail();}
        catch(SecureSessionFailure f){assertEquals(code,f.code);}
    }
}
