package xyz.xanderxx.pluhub;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.DateFormat;
import java.util.Date;

/** Static RemoteViews: no exported collection service carrying private row text. */
final class WidgetViews {
    static final String REFRESH="xyz.xanderxx.pluhub.WIDGET_REFRESH", EXPIRY="xyz.xanderxx.pluhub.WIDGET_EXPIRY";
    static final String CODE="xyz.xanderxx.pluhub.OPEN_CODE", FLOOR="xyz.xanderxx.pluhub.OPEN_FLOOR";
    private static PendingIntent open(Context context,int widget,String action,int item){
        Intent intent=new Intent(context,MainActivity.class).setAction(action).setData(Uri.parse("pluhub://widget/"+widget+"/"+item+"/"+(FLOOR.equals(action)?"floor":"code")))
            .putExtra("itemId",item).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context,widget,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private static PendingIntent refresh(Context context,int id,Class<?> provider){
        Intent intent=new Intent(context,provider).setAction(REFRESH).setData(Uri.parse("pluhub://refresh/"+id));
        return PendingIntent.getBroadcast(context,id,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static void renderAll(Context context){
        AppWidgetManager manager=AppWidgetManager.getInstance(context);
        for(Class<?> provider:new Class<?>[]{CodesWidget.class,FloorWidget.class})for(int id:manager.getAppWidgetIds(new ComponentName(context,provider)))render(context,manager,id,provider==FloorWidget.class);
    }
    private static String stamp(long time){return time>0?DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(new Date(time)):"not yet checked";}
    static void render(Context context,AppWidgetManager manager,int id,boolean floor){
        RemoteViews views=new RemoteViews(context.getPackageName(),R.layout.home_widget);views.removeAllViews(R.id.widget_rows);
        views.setTextViewText(R.id.widget_title,floor?"Needed on floor":"Pinned codes");
        views.setOnClickPendingIntent(R.id.widget_title,open(context,id,floor?FLOOR:CODE,0));
        views.setOnClickPendingIntent(R.id.widget_refresh,refresh(context,id,floor?FloorWidget.class:CodesWidget.class));
        Bundle options=manager.getAppWidgetOptions(id);int limit=WidgetPolicy.visibleRows((int)(options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,180)/Math.max(1f,context.getResources().getConfiguration().fontScale)));
        String status="",empty="";int shown=0,total=0;
        try{
            if(floor){
                SecureStore.Session session=SecureStore.read(context);JSONObject snapshot=session==null?null:WidgetState.floor(context,session);
                if(session==null)empty="Sign in inside PLU Hub to preview your saved account list. Guest drafts stay in the app.";
                else{
                    scheduleExpiry(context,session.localDeadline);
                    if(snapshot==null)empty="Open your list or refresh to load a private preview.";
                    else{
                        JSONArray rows=snapshot.getJSONArray("rows");total=snapshot.getInt("total");
                        for(int i=0;i<Math.min(limit,rows.length());i++){add(context,views,rows.getString(i),open(context,id,FLOOR,0));shown++;}
                        if(total==0)empty="Nothing unchecked in the last saved list.";
                        status="Last checked "+stamp(snapshot.getLong("fetched"))+" · may be out of date";
                    }
                }
            }else{
                android.content.SharedPreferences prefs=context.getSharedPreferences(WidgetState.PUBLIC,Context.MODE_PRIVATE);
                JSONArray items=new JSONArray(prefs.getString("items","[]")),favorites=new JSONArray(prefs.getString("favorites","[]"));total=favorites.length();
                for(int i=0;i<Math.min(limit,total);i++){
                    int itemId=favorites.getInt(i);JSONObject item=null;for(int j=0;j<items.length();j++)if(items.getJSONObject(j).getLong("id")==itemId){item=items.getJSONObject(j);break;}
                    add(context,views,item==null?"Pinned item unavailable · open app":item.getString("name")+"\n"+item.getString("plu"),open(context,id,CODE,itemId));shown++;
                }
                if(total==0)empty="Pin favourites in PLU Hub to show their exact codes here.";
                status=(prefs.getBoolean("offline",true)?"Saved/offline · ":"Last checked ")+stamp(prefs.getLong("fetched",0));
            }
        }catch(Exception error){empty="Preview unavailable. Open PLU Hub or refresh.";views.removeAllViews(R.id.widget_rows);shown=0;}
        if(!empty.isEmpty())add(context,views,empty,open(context,id,floor?FLOOR:CODE,0));
        if(total>shown&&shown>0)status="Showing "+shown+" of "+total+" · "+status;
        views.setTextViewText(R.id.widget_status,status);manager.updateAppWidget(id,views);
    }
    private static void add(Context context,RemoteViews root,String text,PendingIntent click){
        RemoteViews row=new RemoteViews(context.getPackageName(),R.layout.widget_row);row.setTextViewText(R.id.widget_row_text,text);row.setOnClickPendingIntent(R.id.widget_row_text,click);root.addView(R.id.widget_rows,row);
    }
    private static void scheduleExpiry(Context context,long time){
        AlarmManager alarms=(AlarmManager)context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent alarm=PendingIntent.getBroadcast(context,26002,new Intent(context,FloorWidget.class).setAction(EXPIRY),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        // No exact-alarm permission. Re-render at expiry when Android dispatches it;
        // every other render also checks expiry. Launcher/OS retention is not controllable.
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,time,alarm);
    }
}
