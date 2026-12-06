package xyz.xanderxx.pluhub;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Shared native session store. Existing ciphertext/key format is retained. */
final class SecureStore {
    static final Object LOCK=new Object();
    static long generation=0;
    static final SessionAnchor loginAnchor=new SessionAnchor();
    private static long requestSerial=0;
    private static PendingRenew pendingRenew;
    private static final class PendingRenew {
        final long attempt,generation,start;final SessionRecord old;final String iv,sealed;
        PendingRenew(long attempt,long generation,long start,SessionRecord old,String iv,String sealed){this.attempt=attempt;this.generation=generation;this.start=start;this.old=old;this.iv=iv;this.sealed=sealed;}
    }
    static final String PREFS="plu_secure_session", ALIAS="plu-session-aes-v1";
    static final class Session {
        final String token;final long expiresAt,generation,localDeadline;final SessionRecord record;
        Session(SessionRecord record,long generation){this.record=record;token=record.token;expiresAt=record.expiresAt;localDeadline=record.deadline;this.generation=generation;}
    }
    static SecretKey key(String alias,boolean create)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
        if(!create)throw new IllegalStateException("Missing secure key");
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).setRandomizedEncryptionRequired(true).build());return generator.generateKey();
    }
    static void deleteKey(String alias)throws Exception{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(ks.containsAlias(alias))ks.deleteEntry(alias);}
    static void erase(Context context)throws Exception{
        synchronized(LOCK){
            generation++;loginAnchor.clear();pendingRenew=null;
            SecureSessionFailure.at("PLU_SESSION_KEYSTORE",()->{deleteKey(ALIAS);return null;});
            SecureSessionFailure.at("PLU_SESSION_PRIVATE_CLEAR",()->{WidgetState.clearPrivate(context);return null;});
            SecureSessionFailure.at("PLU_SESSION_WRITE",()->{
                if(!context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().clear().commit())throw new IllegalStateException("Secure erase failed");return null;
            });
            loginAnchor.arm(generation,System.currentTimeMillis());
        }
    }
    static SessionRecord readRecord(Context context)throws Exception{
        android.content.SharedPreferences prefs=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
        String sealed=prefs.getString("sealed",null),iv=prefs.getString("iv",null);
        if(sealed==null&&iv==null)return null;
        if(sealed==null||iv==null||sealed.length()>2048||iv.length()>64)throw new IllegalStateException("Invalid encrypted record");
        JSONObject data=new JSONObject(new String(SessionCipher.open(key(ALIAS,false),Base64.decode(iv,Base64.NO_WRAP),Base64.decode(sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8));
        return SessionRecord.parse(data,System.currentTimeMillis());
    }
    static Session read(Context context)throws Exception{
        synchronized(LOCK){try{SessionRecord record=readRecord(context);return record==null?null:new Session(record,generation);}
            catch(Exception invalid){erase(context);return null;}}
    }
    static SessionRecord loginRecord(String token,long issued,long expires,long expected)throws Exception{
        long now=System.currentTimeMillis();long start=loginAnchor.require(expected,generation,now);
        if(token==null||!token.matches("[A-Za-z0-9_-]{43}"))throw new SecureSessionFailure("PLU_SESSION_TOKEN");
        if(expires<=now)throw new SecureSessionFailure("PLU_SESSION_EXPIRED");
        return SecureSessionFailure.at("PLU_SESSION_TIME_RANGE",()->SessionRecord.create(token,issued,expires,start,now));
    }
    static void writeRecord(Context context,SessionRecord record,boolean createKey)throws Exception{
        SecretKey secret=SecureSessionFailure.at("PLU_SESSION_KEYSTORE",()->key(ALIAS,createKey));
        SessionCipher.Sealed result=SecureSessionFailure.at("PLU_SESSION_ENCRYPT",()->SessionCipher.seal(secret,record.json().toString().getBytes(StandardCharsets.UTF_8)));
        SecureSessionFailure.at("PLU_SESSION_PRIVATE_CLEAR",()->{WidgetState.clearPrivate(context);return null;});
        SecureSessionFailure.at("PLU_SESSION_WRITE",()->{
            if(!context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString("iv",Base64.encodeToString(result.iv,Base64.NO_WRAP)).putString("sealed",Base64.encodeToString(result.bytes,Base64.NO_WRAP)).commit())throw new IllegalStateException("Session write failed");return null;
        });
    }
    static void save(Context context,String token,long issued,long expires,long expected)throws Exception{
        synchronized(LOCK){writeRecord(context,loginRecord(token,issued,expires,expected),true);}
    }
    static void verifyRecord(Context context,SessionRecord expected,long expectedGeneration)throws Exception{
        if(expectedGeneration!=generation)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
        SessionRecord actual=SecureSessionFailure.at("PLU_SESSION_READBACK",()->readRecord(context));
        SessionPostcondition.require(expected,expectedGeneration,actual,generation,System.currentTimeMillis());
    }
    static void verifySaved(Context context,String token,long issued,long expires,long expected)throws Exception{
        synchronized(LOCK){verifyRecord(context,loginRecord(token,issued,expires,expected),expected);}
    }
    static long prepareRenew(Context context,String token,long expected)throws Exception{
        synchronized(LOCK){
            if(expected!=generation)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
            SessionRecord record=SecureSessionFailure.at("PLU_SESSION_READBACK",()->readRecord(context));
            if(record==null||!record.token.equals(token))throw new SecureSessionFailure("PLU_SESSION_TOKEN");
            android.content.SharedPreferences prefs=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
            String iv=prefs.getString("iv",null),sealed=prefs.getString("sealed",null);
            if(iv==null||sealed==null||requestSerial>=BridgeNumbers.MAX_SAFE_INTEGER)throw new SecureSessionFailure("PLU_SESSION_READBACK");
            long start=System.currentTimeMillis();
            if(!record.valid(start))throw new SecureSessionFailure("PLU_SESSION_EXPIRED");
            pendingRenew=new PendingRenew(++requestSerial,expected,start,record,iv,sealed);return requestSerial;
        }
    }
    private static PendingRenew renewal(long attempt,long expected,String token)throws SecureSessionFailure{
        PendingRenew p=pendingRenew;
        if(expected!=generation||p==null||p.generation!=expected||p.attempt!=attempt||!p.old.token.equals(token))throw new SecureSessionFailure("PLU_SESSION_GENERATION");return p;
    }
    private static void guard(PendingRenew p)throws SecureSessionFailure{
        if(pendingRenew!=p||generation!=p.generation)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
    }
    static void abortRenew(Context context,long attempt,long expected,String token)throws Exception{
        synchronized(LOCK){PendingRenew p=renewal(attempt,expected,token);
            try{verifyRecord(context,p.old,p.generation);}finally{if(pendingRenew==p)pendingRenew=null;}}
    }
    private static void restoreRenew(Context context,PendingRenew p)throws Exception{
        guard(p);
        // Prove the preserved encrypted record still authenticates with the existing key,
        // identity and original deadline. Never re-encrypt/re-time or create a key here.
        SessionRecord old=SecureSessionFailure.at("PLU_SESSION_READBACK",()->SessionRecord.parse(new JSONObject(new String(SessionCipher.open(key(ALIAS,false),Base64.decode(p.iv,Base64.NO_WRAP),Base64.decode(p.sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8)),System.currentTimeMillis()));
        SessionPostcondition.require(p.old,p.generation,old,generation,System.currentTimeMillis());guard(p);
        SecureSessionFailure.at("PLU_SESSION_WRITE",()->{
            if(!context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString("iv",p.iv).putString("sealed",p.sealed).commit())throw new IllegalStateException("Session restore failed");return null;
        });guard(p);
    }
    static SessionRenewFlow.Result renew(Context context,String token,long issued,long expires,long expected,long attempt)throws Exception{
        synchronized(LOCK){PendingRenew p=renewal(attempt,expected,token);
            // Do not accept a stale/malformed response, an expired old record or another identity.
            verifyRecord(context,p.old,p.generation);
            if(expires<p.old.expiresAt||issued<p.old.issuedAt)throw new SecureSessionFailure("PLU_SESSION_TIME_RANGE");
            SessionRecord next=SecureSessionFailure.at("PLU_SESSION_TIME_RANGE",()->SessionRecord.create(token,issued,expires,p.start,System.currentTimeMillis()));
            try{return SessionRenewFlow.run(
                ()->{guard(p);writeRecord(context,next,false);},
                ()->{guard(p);verifyRecord(context,next,p.generation);},
                ()->restoreRenew(context,p),
                ()->{guard(p);verifyRecord(context,p.old,p.generation);},
                ()->WidgetViews.renderAll(context),()->WidgetRefresh.schedule(context));
            }finally{if(pendingRenew==p)pendingRenew=null;}
        }
    }
    static boolean current(Context context,Session expected)throws Exception{
        Session current=read(context);return current!=null&&current.generation==expected.generation&&current.record.same(expected.record);
    }
}
