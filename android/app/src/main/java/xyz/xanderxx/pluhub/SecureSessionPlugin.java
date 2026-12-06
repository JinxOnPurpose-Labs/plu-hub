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
        try{SecureStore.Session session=SecureStore.read(getContext());
            if(session==null)SessionSaveFlow.optional(()->WidgetViews.renderAll(getContext()));
            JSObject result=new JSObject();result.put("generation",SecureStore.generation);
            if(session!=null){result.put("token",session.token);result.put("expiresAt",session.expiresAt);}call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session storage unavailable",error.code);}
        catch(Exception error){call.reject("Secure session storage unavailable","PLU_SESSION_UNAVAILABLE");}
    }}
    @PluginMethod public void save(PluginCall call){synchronized(SecureStore.LOCK){
        try{long expected=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation")),expires=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("expiresAt")),issued=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("issuedAt"));
            boolean widgetsUpdated=SessionSaveFlow.run(
                ()->SecureStore.save(getContext(),call.getString("token"),issued,expires,expected),
                ()->SecureStore.verifySaved(getContext(),call.getString("token"),issued,expires,expected),
                ()->WidgetViews.renderAll(getContext()),()->WidgetRefresh.schedule(getContext()));
            JSObject result=new JSObject();result.put("persisted",true);result.put("widgetsUpdated",widgetsUpdated);call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session could not be saved",error.code);}
        catch(IllegalArgumentException error){call.reject("Secure session arguments are invalid","PLU_SESSION_ARGUMENTS");}
        catch(Exception error){call.reject("Secure session could not be saved","PLU_SESSION_UNAVAILABLE");}
    }}
    @PluginMethod public void prepareRenew(PluginCall call){synchronized(SecureStore.LOCK){
        try{long expected=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation"));
            long attempt=SecureStore.prepareRenew(getContext(),call.getString("token"),expected);
            JSObject result=new JSObject();result.put("attempt",attempt);call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session renewal unavailable",error.code);}
        catch(Exception error){call.reject("Secure session renewal unavailable","PLU_SESSION_UNAVAILABLE");}
    }}
    @PluginMethod public void abortRenew(PluginCall call){synchronized(SecureStore.LOCK){
        try{long expected=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation")),attempt=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("attempt"));
            SecureStore.abortRenew(getContext(),attempt,expected,call.getString("token"));JSObject result=new JSObject();result.put("retained",true);call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session renewal unavailable",error.code);}
        catch(Exception error){call.reject("Secure session renewal unavailable","PLU_SESSION_UNAVAILABLE");}
    }}
    @PluginMethod public void renew(PluginCall call){synchronized(SecureStore.LOCK){
        try{long expected=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation")),attempt=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("attempt")),issued=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("issuedAt")),expires=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("expiresAt"));
            SessionRenewFlow.Result state=SecureStore.renew(getContext(),call.getString("token"),issued,expires,expected,attempt);
            JSObject result=new JSObject();result.put("persisted",state.persisted);result.put("widgetsUpdated",state.widgetsUpdated);
            if(!state.persisted){result.put("retained",true);result.put("code",state.code);}call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session renewal unavailable",error.code);}
        catch(Exception error){call.reject("Secure session renewal unavailable","PLU_SESSION_UNAVAILABLE");}
    }}
    @PluginMethod public void clear(PluginCall call){synchronized(SecureStore.LOCK){
        try{SecureStore.erase(getContext());SessionSaveFlow.optional(()->WidgetViews.renderAll(getContext()));
            JSObject result=new JSObject();result.put("generation",SecureStore.generation);call.resolve(result);
        }catch(SecureSessionFailure error){call.reject("Secure session could not be erased",error.code);}
        catch(Exception error){call.reject("Secure session could not be erased","PLU_SESSION_UNAVAILABLE");}
    }}
}
