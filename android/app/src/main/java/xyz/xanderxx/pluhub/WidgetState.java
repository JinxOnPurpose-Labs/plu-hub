package xyz.xanderxx.pluhub;

import android.content.Context;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;

/** Public codes and encrypted private previews use separate stores and keys. */
final class WidgetState {
    static long refreshEpoch=0;
    static final String PUBLIC="plu_widget_codes",PRIVATE="plu_widget_floor",ALIAS="plu-widget-floor-aes-v1";
    static void clearPrivate(Context context)throws Exception{
        SecureStore.deleteKey(ALIAS);
        if(!context.getSharedPreferences(PRIVATE,Context.MODE_PRIVATE).edit().clear().commit())throw new IllegalStateException("Widget erase failed");
    }
    static JSONArray catalogue(JSONArray data)throws Exception{
        if(data.length()>5000)throw new IllegalArgumentException("Catalogue too large");JSONArray result=new JSONArray();
        for(int i=0;i<data.length();i++){JSONObject row=data.getJSONObject(i);long id=row.getLong("id");String name=row.getString("name"),code=row.getString("plu");
            if(!WidgetPolicy.publicItem(id,name,code))throw new IllegalArgumentException("Invalid catalogue");
            JSONObject item=new JSONObject();item.put("id",id);item.put("name",name);item.put("plu",code);result.put(item);
        }return result;
    }
    static void savePublic(Context context,JSONArray items,JSONArray favorites,long fetched,boolean offline)throws Exception{
        synchronized(SecureStore.LOCK){
        JSONArray clean=catalogue(items);if(favorites.length()>5000)throw new IllegalArgumentException();JSONArray pins=new JSONArray();
        for(int i=0;i<favorites.length();i++){long id=favorites.getLong(i);if(id<1||id>2147483646L)throw new IllegalArgumentException();pins.put(id);}
        if(fetched<0||fetched>System.currentTimeMillis())throw new IllegalArgumentException();
        android.content.SharedPreferences current=context.getSharedPreferences(PUBLIC,Context.MODE_PRIVATE);
        if(current.getLong("fetched",0)>fetched){clean=new JSONArray(current.getString("items","[]"));fetched=current.getLong("fetched",0);offline=current.getBoolean("offline",true);}
        if(!current.edit().putString("items",clean.toString()).putString("favorites",pins.toString()).putLong("fetched",fetched).putBoolean("offline",offline).commit())throw new IllegalStateException("Public cache write failed");
    }
    }
    static void refreshPublic(Context context,JSONArray items,long epoch)throws Exception{synchronized(SecureStore.LOCK){
        if(epoch!=refreshEpoch)return;
        savePublic(context,items,new JSONArray(context.getSharedPreferences(PUBLIC,Context.MODE_PRIVATE).getString("favorites","[]")),System.currentTimeMillis(),false);
    }}
    static void saveFloor(Context context,SecureStore.Session session,JSONObject me,JSONObject floor,long epoch)throws Exception{
        synchronized(SecureStore.LOCK){
            if(epoch!=refreshEpoch||!SecureStore.current(context,session))return;
            String account=me.getString("accountId");long now=System.currentTimeMillis();
            if(!me.getBoolean("authenticated")||!account.matches("[a-f0-9]{64}")||me.getLong("expiresAt")!=session.expiresAt)throw new IllegalArgumentException("Invalid account binding");
            JSONObject previous=floor(context,session);if(previous!=null&&previous.optLong("revision",-1)>floor.getLong("revision"))return;
            JSONArray rows=floor.getJSONArray("rows"),preview=new JSONArray();if(rows.length()<1||rows.length()>200||floor.getLong("revision")<0)throw new IllegalArgumentException();int total=0;
            java.util.Set<Long> ids=new java.util.HashSet<>();
            for(int i=0;i<rows.length();i++){
                JSONObject row=rows.getJSONObject(i);String text=row.getString("text");long id=row.getLong("id");Object checked=row.get("checked");
                if(!(checked instanceof Boolean)||id<1||id>2147483646L||!ids.add(id)||text.length()>1000||text.contains("\n")||text.contains("\r"))throw new IllegalArgumentException("Invalid row");
                if(!((Boolean)checked)&&!text.trim().isEmpty()){total++;if(preview.length()<WidgetPolicy.MAX_PREVIEW)preview.put(text);}
            }
            JSONObject value=new JSONObject();value.put("owner",WidgetPolicy.fingerprint(session.token));value.put("account",account);value.put("expiresAt",session.expiresAt);value.put("fetched",now);value.put("rows",preview);value.put("total",total);value.put("revision",floor.getLong("revision"));
            SessionCipher.Sealed encrypted=SessionCipher.sealWidget(SecureStore.key(ALIAS,true),value.toString().getBytes(StandardCharsets.UTF_8));
            if(!context.getSharedPreferences(PRIVATE,Context.MODE_PRIVATE).edit().putString("iv",Base64.encodeToString(encrypted.iv,Base64.NO_WRAP)).putString("sealed",Base64.encodeToString(encrypted.bytes,Base64.NO_WRAP)).commit())throw new IllegalStateException("Widget write failed");
        }
    }
    static JSONObject floor(Context context,SecureStore.Session session){
        synchronized(SecureStore.LOCK){
            try{
                if(!SecureStore.current(context,session))return null;
                android.content.SharedPreferences prefs=context.getSharedPreferences(PRIVATE,Context.MODE_PRIVATE);String sealed=prefs.getString("sealed",null),iv=prefs.getString("iv",null);
                if(sealed==null||iv==null)return null;if(sealed.length()>90000||iv.length()>64)throw new IllegalArgumentException();
                JSONObject data=new JSONObject(new String(SessionCipher.openWidget(SecureStore.key(ALIAS,false),Base64.decode(iv,Base64.NO_WRAP),Base64.decode(sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8));
                if(!WidgetPolicy.snapshotValid(data.getString("owner"),WidgetPolicy.fingerprint(session.token),data.getString("account"),data.getLong("expiresAt"),session.record,data.getLong("fetched"),System.currentTimeMillis()))throw new IllegalArgumentException();
                return data;
            }catch(Exception error){try{clearPrivate(context);}catch(Exception ignored){}return null;}
        }
    }
}
