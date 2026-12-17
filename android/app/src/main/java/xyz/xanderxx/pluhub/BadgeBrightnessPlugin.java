package xyz.xanderxx.pluhub;

import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="BadgeBrightness")
public class BadgeBrightnessPlugin extends Plugin {
    private MainActivity activity() { return (MainActivity)getActivity(); }
    @PluginMethod public void state(PluginCall call) {
        // Capture BEFORE queueing UI work, so background/navigation cannot mint a late lease.
        final long epoch=activity().badgeBrightness().epoch();
        getActivity().runOnUiThread(() -> {
            JSObject result=new JSObject(); result.put("epoch",epoch); call.resolve(result);
        });
    }
    @PluginMethod public void set(PluginCall call) {
        final long epoch, sequence;
        final boolean active;
        try {
            epoch=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("epoch"));
            sequence=BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("sequence"));
            Object value=call.getData().opt("active");
            if(!(value instanceof Boolean)) throw new IllegalArgumentException();
            active=(Boolean)value;
        } catch(RuntimeException invalid) { call.reject("Invalid brightness lease"); return; }
        getActivity().runOnUiThread(() -> {
            JSObject result=new JSObject();
            result.put("applied",activity().badgeBrightness().request(epoch,sequence,active));
            call.resolve(result);
        });
    }
    @Override public Boolean shouldOverrideLoad(Uri url) {
        activity().badgeBrightness().invalidate(false);
        return null; // Preserve Capacitor's existing navigation/security decision.
    }
}
