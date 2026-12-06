package xyz.xanderxx.pluhub;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class BridgeNumbersTest {
    @Test public void realCapacitorGetterRejectsNormalJsonGenerationButStrictReaderAcceptsIt()throws Exception {
        JSObject data=new JSObject("{\"generation\":1,\"expiresAt\":1800000000000}");
        PluginCall call=new PluginCall(null,"SecureSession","synthetic","save",data);
        assertTrue(data.get("generation") instanceof Integer);
        assertNull(call.getLong("generation")); // Original failure, BEFORE encryption.
        assertEquals(Long.valueOf(1800000000000L),call.getLong("expiresAt"));
        assertEquals(1L,BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("generation")));
        assertEquals(1800000000000L,BridgeNumbers.nonNegativeSafeInteger(call.getData().opt("expiresAt")));
    }
    @Test public void zeroAndSafeBoundariesPreserveTheirExactValues() {
        assertEquals(0L,BridgeNumbers.nonNegativeSafeInteger(0));
        assertEquals(1L,BridgeNumbers.nonNegativeSafeInteger(1));
        assertEquals(Integer.MAX_VALUE,BridgeNumbers.nonNegativeSafeInteger(Integer.MAX_VALUE));
        assertEquals(2147483648L,BridgeNumbers.nonNegativeSafeInteger(2147483648L));
        assertEquals(42L,BridgeNumbers.nonNegativeSafeInteger(42.0d));
        assertEquals(BridgeNumbers.MAX_SAFE_INTEGER,BridgeNumbers.nonNegativeSafeInteger(BridgeNumbers.MAX_SAFE_INTEGER));
    }
    @Test public void invalidTypesFractionsAndUnsafeIntegersFailClosed() {
        Object[] invalid={null,JSONObject.NULL,"1",true,false,-1,-1L,0.5d,Double.NaN,
            Double.POSITIVE_INFINITY,Double.NEGATIVE_INFINITY,Long.MAX_VALUE,
            BridgeNumbers.MAX_SAFE_INTEGER+1,9007199254740992d};
        for(Object value:invalid){
            try{BridgeNumbers.nonNegativeSafeInteger(value);fail("Invalid numeric input accepted");}
            catch(IllegalArgumentException expected){}
        }
    }
}
