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
            generation++;loginAnchor.clear();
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
    static boolean current(Context context,Session expected)throws Exception{
        Session current=read(context);return current!=null&&current.generation==expected.generation&&current.record.same(expected.record);
    }
}
