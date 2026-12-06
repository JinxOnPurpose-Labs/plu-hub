package xyz.xanderxx.pluhub;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Pure boundaries for widget state, intents and freshness. */
public final class WidgetPolicy {
    public static final int MAX_PREVIEW=12;
    private WidgetPolicy(){}
    public static String fingerprint(String token)throws Exception{
        byte[] bytes=MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder();for(byte b:bytes)out.append(String.format("%02x",b&255));return out.toString();
    }
    public static boolean snapshotValid(String owner,String expected,String account,long expiry,long sessionExpiry,long fetched,long now){
        return owner!=null&&owner.equals(expected)&&account!=null&&account.matches("[a-f0-9]{64}")&&expiry==sessionExpiry&&expiry>now&&fetched>0&&fetched<=now;
    }
    static boolean snapshotValid(String owner,String expected,String account,long expiry,SessionRecord session,long fetched,long now){
        return session!=null&&session.valid(now)&&snapshotValid(owner,expected,account,expiry,session.expiresAt,fetched,now);
    }
    public static boolean publicItem(long id,String name,String code){return id>0&&id<=2147483646L&&name!=null&&!name.trim().isEmpty()&&name.length()<=120&&code!=null&&!code.isEmpty()&&code.length()<=80&&!code.matches("(?s).*[\\r\\n].*");}
    public static int visibleRows(int height){return Math.max(1,Math.min(MAX_PREVIEW,(height-112)/52));}
    public static boolean route(String action,long itemId){return "floor".equals(action)||("code".equals(action)&&itemId>0&&itemId<=2147483646L);}
}
