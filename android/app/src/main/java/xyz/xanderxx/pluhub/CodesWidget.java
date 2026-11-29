package xyz.xanderxx.pluhub;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
public class CodesWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context context,AppWidgetManager manager,int[] ids){for(int id:ids)WidgetViews.render(context,manager,id,this instanceof FloorWidget);WidgetRefresh.schedule(context);}
    @Override public void onAppWidgetOptionsChanged(Context context,AppWidgetManager manager,int id,Bundle options){WidgetViews.render(context,manager,id,this instanceof FloorWidget);}
    @Override public void onReceive(Context context,Intent intent){
        String action=intent.getAction();if(WidgetViews.REFRESH.equals(action)||WidgetViews.EXPIRY.equals(action)){WidgetViews.renderAll(context);WidgetRefresh.schedule(context);return;}super.onReceive(context,intent);
    }
    @Override public void onDeleted(Context context,int[] ids){if(this instanceof FloorWidget){synchronized(SecureStore.LOCK){WidgetState.refreshEpoch++;try{WidgetState.clearPrivate(context);}catch(Exception ignored){}}WidgetViews.renderAll(context);WidgetRefresh.schedule(context);}}
}
