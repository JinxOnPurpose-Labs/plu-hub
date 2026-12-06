package xyz.xanderxx.pluhub;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** JS sees the token only in RAM. Native widgets reuse the same encrypted store. */
@CapacitorPlugin(name="SecureSession")
public class SecureSessionPlugin extends Plugin {
    @PluginMethod public void load(PluginCall call){synchronized(SecureStore.LOCK){
        try{SecureStore.Session session=SecureStore.read(getContext());JSObject result=new JSObject();result.put("generation",SecureStore.generation);
            if(session!=null){result.put("token",session.token);result.put("expiresAt",session.expiresAt);}else WidgetViews.renderAll(getContext());call.resolve(result);
        }catch(Exception error){call.reject("Secure session storage unavailable");}
    }}
    @PluginMethod public void save(PluginCall call){synchronized(SecureStore.LOCK){
        try{long expected=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation")),expires=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("expiresAt"));
            SecureStore.save(getContext(),call.getString("token"),expires,expected);WidgetViews.renderAll(getContext());WidgetRefresh.schedule(getContext());call.resolve();
        }catch(Exception error){call.reject("Secure session could not be saved");}
    }}
    @PluginMethod public void clear(PluginCall call){synchronized(SecureStore.LOCK){
        try{SecureStore.erase(getContext());WidgetViews.renderAll(getContext());JSObject result=new JSObject();result.put("generation",SecureStore.generation);call.resolve(result);
        }catch(Exception error){WidgetViews.renderAll(getContext());call.reject("Secure session could not be erased");}
    }}
}
