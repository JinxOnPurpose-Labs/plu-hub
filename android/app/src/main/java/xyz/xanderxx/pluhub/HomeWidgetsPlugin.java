package xyz.xanderxx.pluhub;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="HomeWidgets")
public class HomeWidgetsPlugin extends Plugin {
    @PluginMethod public void syncCodes(PluginCall call){
        try{Long fetched=call.getLong("lastSync");if(fetched==null)throw new IllegalArgumentException();WidgetState.savePublic(getContext(),call.getArray("items"),call.getArray("favorites"),fetched,Boolean.TRUE.equals(call.getBoolean("offline")));WidgetViews.renderAll(getContext());call.resolve();}
        catch(Exception error){call.reject("Public widget cache could not be updated");}
    }
    @PluginMethod public void refresh(PluginCall call){WidgetViews.renderAll(getContext());WidgetRefresh.schedule(getContext());call.resolve();}
    @PluginMethod public void takeAction(PluginCall call){JSObject result=getActivity() instanceof MainActivity?((MainActivity)getActivity()).takeWidgetAction():new JSObject();call.resolve(result);}
}
