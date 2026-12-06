package xyz.xanderxx.pluhub;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import androidx.activity.OnBackPressedCallback;

public class MainActivity extends BridgeActivity {
    private com.getcapacitor.JSObject widgetAction=new com.getcapacitor.JSObject();
    synchronized com.getcapacitor.JSObject takeWidgetAction(){com.getcapacitor.JSObject value=widgetAction;widgetAction=new com.getcapacitor.JSObject();return value;}
    private synchronized void routeWidget(android.content.Intent intent){
        if(intent==null)return;String action=intent.getAction();int id=intent.getIntExtra("itemId",0);
        String route=WidgetViews.FLOOR.equals(action)?"floor":WidgetViews.CODE.equals(action)?"code":null;
        if(!WidgetPolicy.route(route,id))return;
        widgetAction=new com.getcapacitor.JSObject();widgetAction.put("action",route);if("code".equals(route))widgetAction.put("itemId",id);
        if(bridge!=null&&bridge.getWebView()!=null)bridge.getWebView().evaluateJavascript("window.dispatchEvent(new Event('plu-widget-open'))",null);
    }
    @Override protected void onNewIntent(android.content.Intent intent){super.onNewIntent(intent);setIntent(intent);routeWidget(intent);}

    @Override public void onResume(){
        super.onResume();
        if(bridge!=null&&bridge.getWebView()!=null)bridge.getWebView().evaluateJavascript("window.dispatchEvent(new Event('plu-app-foreground'))",null);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SecureSessionPlugin.class);
        registerPlugin(HomeWidgetsPlugin.class);
        registerPlugin(ScreenAwakePlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(BarcodeScannerPlugin.class);
        super.onCreate(savedInstanceState);
        routeWidget(getIntent());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) { moveTaskToBack(true); return; }
                // The app is a single WebView document: its dialogs/tabs are not browser history.
                // Fixed trusted code only; camera/settings/installer activities retain their own Back.
                bridge.getWebView().evaluateJavascript(
                    "(function(){try{return typeof window.pluHandleBack==='function' && window.pluHandleBack()===true;}catch(e){return false;}})()",
                    handled -> {
                        if ("true".equals(handled)) return;
                        if (bridge.getWebView().canGoBack()) bridge.getWebView().goBack();
                        else moveTaskToBack(true); // Home/root Back backgrounds, never kills a save/session.
                    });
            }
        });
    }
}
