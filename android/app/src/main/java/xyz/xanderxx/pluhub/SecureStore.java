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
    static final String PREFS="plu_secure_session", ALIAS="plu-session-aes-v1";
    static final class Session {
        final String token; final long expiresAt, generation;
        Session(String token,long expiresAt,long generation){this.token=token;this.expiresAt=expiresAt;this.generation=generation;}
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
            generation++;
            SecureSessionFailure.at("PLU_SESSION_KEYSTORE",()->{deleteKey(ALIAS);return null;});
            SecureSessionFailure.at("PLU_SESSION_PRIVATE_CLEAR",()->{WidgetState.clearPrivate(context);return null;});
            SecureSessionFailure.at("PLU_SESSION_WRITE",()->{
                if(!context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().clear().commit())throw new IllegalStateException("Secure erase failed");return null;
            });
        }
    }
    static Session read(Context context)throws Exception{
        synchronized(LOCK){
            try{
                android.content.SharedPreferences prefs=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
                String sealed=prefs.getString("sealed",null),iv=prefs.getString("iv",null);
                if(sealed==null&&iv==null)return null;
                if(sealed==null||iv==null||sealed.length()>2048||iv.length()>64)throw new IllegalStateException("Invalid session");
                JSONObject data=new JSONObject(new String(SessionCipher.open(key(ALIAS,false),Base64.decode(iv,Base64.NO_WRAP),Base64.decode(sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8));
                String token=data.getString("token");long expires=data.getLong("expiresAt");
                if(!SessionPolicy.valid(token,expires,System.currentTimeMillis()))throw new IllegalStateException("Expired session");
                return new Session(token,expires,generation);
            }catch(Exception error){erase(context);return null;}
        }
    }
    static void save(Context context,String token,long expires,long expected)throws Exception{
        synchronized(LOCK){
            if(expected!=generation)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
            long now=System.currentTimeMillis();
            if(token==null||!token.matches("[A-Za-z0-9_-]{43}"))throw new SecureSessionFailure("PLU_SESSION_TOKEN");
            if(expires<=now)throw new SecureSessionFailure("PLU_SESSION_EXPIRED");
            if(!SessionPolicy.valid(token,expires,now))throw new SecureSessionFailure("PLU_SESSION_TIME_RANGE");
            JSONObject data=new JSONObject();data.put("token",token);data.put("expiresAt",expires);
            SecretKey secret=SecureSessionFailure.at("PLU_SESSION_KEYSTORE",()->key(ALIAS,true));
            SessionCipher.Sealed result=SecureSessionFailure.at("PLU_SESSION_ENCRYPT",()->SessionCipher.seal(secret,data.toString().getBytes(StandardCharsets.UTF_8)));
            // Required privacy step, NOT an optional widget display operation.
            SecureSessionFailure.at("PLU_SESSION_PRIVATE_CLEAR",()->{WidgetState.clearPrivate(context);return null;});
            SecureSessionFailure.at("PLU_SESSION_WRITE",()->{
                if(!context.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().putString("iv",Base64.encodeToString(result.iv,Base64.NO_WRAP)).putString("sealed",Base64.encodeToString(result.bytes,Base64.NO_WRAP)).commit())throw new IllegalStateException("Session write failed");
                return null;
            });
        }
    }
    /** Read ciphertext back without erase/key rotation on verification failure. */
    static void verifySaved(Context context,String token,long expires,long expected)throws Exception{
        synchronized(LOCK){
            if(generation!=expected)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
            Session actual=SecureSessionFailure.at("PLU_SESSION_READBACK",()->{
                android.content.SharedPreferences prefs=context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
                String sealed=prefs.getString("sealed",null),iv=prefs.getString("iv",null);
                if(sealed==null||iv==null||sealed.length()>2048||iv.length()>64)throw new IllegalStateException("Invalid encrypted record");
                JSONObject data=new JSONObject(new String(SessionCipher.open(key(ALIAS,false),Base64.decode(iv,Base64.NO_WRAP),Base64.decode(sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8));
                return new Session(data.getString("token"),data.getLong("expiresAt"),generation);
            });
            SessionPostcondition.require(token,expires,expected,actual.token,actual.expiresAt,actual.generation,System.currentTimeMillis());
        }
    }
    static boolean current(Context context,Session expected)throws Exception{
        Session current=read(context);return current!=null&&current.generation==expected.generation&&current.token.equals(expected.token)&&current.expiresAt==expected.expiresAt;
    }
}
