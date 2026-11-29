package xyz.xanderxx.pluhub;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

/** OS-scheduled, bounded reads only. No daemon, arbitrary URL or saved password. */
public class WidgetRefresh extends JobService {
    private static final int JOB=26001;
    private AtomicBoolean stopped;
    static void schedule(Context context){
        synchronized(SecureStore.LOCK){WidgetState.refreshEpoch++;}
        android.appwidget.AppWidgetManager widgets=android.appwidget.AppWidgetManager.getInstance(context);
        if(widgets.getAppWidgetIds(new ComponentName(context,FloorWidget.class)).length==0&&widgets.getAppWidgetIds(new ComponentName(context,CodesWidget.class)).length==0)return;
        JobScheduler scheduler=(JobScheduler)context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        scheduler.schedule(new JobInfo.Builder(JOB,new ComponentName(context,WidgetRefresh.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }
    private static final class Unauthorized extends Exception{}
    private static String get(String path,String token,int max)throws Exception{
        if(!path.equals("/api/items")&&!path.equals("/api/app/me")&&!path.equals("/api/app/floor-list"))throw new IllegalArgumentException();
        HttpsURLConnection connection=(HttpsURLConnection)new URL("https://plus.xanderxx.xyz"+path).openConnection();
        try{
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(6000);connection.setReadTimeout(8000);connection.setUseCaches(false);
            connection.setRequestProperty("Accept","application/json");connection.setRequestProperty("Cache-Control","no-cache");
            if(token!=null)connection.setRequestProperty("Authorization","Bearer "+token);
            int status=connection.getResponseCode();if(status==401||status==403)throw new Unauthorized();
            String type=connection.getContentType();if(status!=200||type==null||!type.toLowerCase(java.util.Locale.ROOT).startsWith("application/json"))throw new IllegalStateException("Widget response unavailable");
            if(connection.getContentLengthLong()>max)throw new IllegalStateException("Response too large");
            try(InputStream input=connection.getInputStream();ByteArrayOutputStream output=new ByteArrayOutputStream()){
                byte[] buffer=new byte[4096];int count;long deadline=System.nanoTime()+15000000000L;
                while((count=input.read(buffer))!=-1){if(output.size()+count>max||System.nanoTime()>deadline)throw new IllegalStateException("Response limit");output.write(buffer,0,count);}
                return output.toString(StandardCharsets.UTF_8.name());
            }
        }finally{connection.disconnect();}
    }
    @Override public boolean onStartJob(JobParameters params){
        AtomicBoolean cancelled=new AtomicBoolean(false);stopped=cancelled;
        final long epoch;synchronized(SecureStore.LOCK){epoch=WidgetState.refreshEpoch;}
        new Thread(()->{
            Context context=getApplicationContext();
            try{
                boolean hasFloor=android.appwidget.AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context,FloorWidget.class)).length>0;
                SecureStore.Session session=hasFloor?SecureStore.read(context):null;
                if(session!=null&&!cancelled.get()){
                    try{
                        JSONObject me=new JSONObject(get("/api/app/me",session.token,8192));
                        JSONObject floor=new JSONObject(get("/api/app/floor-list",session.token,1000000));
                        if(!cancelled.get())WidgetState.saveFloor(context,session,me,floor,epoch);
                    }catch(Unauthorized error){synchronized(SecureStore.LOCK){if(!cancelled.get()&&epoch==WidgetState.refreshEpoch&&SecureStore.current(context,session))SecureStore.erase(context);}}
                    catch(Exception error){/* Keep only an unexpired encrypted last-known preview; never log data. */}
                }
                if(!cancelled.get()){
                    try{
                        JSONArray items=new JSONArray(get("/api/items",null,4000000));
                        if(!cancelled.get())WidgetState.refreshPublic(context,items,epoch);
                    }catch(Exception error){synchronized(SecureStore.LOCK){if(epoch==WidgetState.refreshEpoch)context.getSharedPreferences(WidgetState.PUBLIC,MODE_PRIVATE).edit().putBoolean("offline",true).apply();}}
                }
            }catch(Exception ignored){}
            finally{WidgetViews.renderAll(context);if(!cancelled.get())jobFinished(params,false);}
        },"plu-widget-read").start();return true;
    }
    @Override public boolean onStopJob(JobParameters params){if(stopped!=null)stopped.set(true);return true;}
}
