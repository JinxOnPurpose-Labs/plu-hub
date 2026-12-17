package xyz.xanderxx.pluhub;
import org.junit.Test;
import static org.junit.Assert.*;
public class BadgeBrightnessPolicyTest {
    static final class Window implements BadgeBrightnessPolicy.Window {
        float value=-1; int reads=0,writes=0,failWrites=0; boolean failRead;
        public float read(){reads++;if(failRead)throw new IllegalStateException();return value;}
        public void write(float v){writes++;if(failWrites-->0)throw new IllegalStateException();value=v;}
    }
    @Test public void defaultAndManualRestoredExactly(){for(float previous:new float[]{-1,0,.42f,1}){Window w=new Window();w.value=previous;BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();assertTrue(p.request(p.epoch(),1,true));assertEquals(1,w.value,0);assertTrue(p.request(p.epoch(),2,false));assertEquals(previous,w.value,0);}}
    @Test public void retriesCaptureOnce(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();for(int i=1;i<5;i++)assertTrue(p.request(p.epoch(),i,true));assertEquals(1,w.reads);p.request(p.epoch(),5,false);assertEquals(-1,w.value,0);}
    @Test public void staleRestoreCannotDimNewView(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();long e=p.epoch();p.request(e,1,true);p.request(e,3,true);assertFalse(p.request(e,2,false));assertEquals(1,w.value,0);p.request(e,4,false);assertEquals(-1,w.value,0);}
    @Test public void lateBoostAfterCloseIsRejected(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();long e=p.epoch();p.request(e,2,false);assertFalse(p.request(e,1,true));assertEquals(-1,w.value,0);}
    @Test public void nativePauseStopDestroyNeedNoJavascript(){for(int i=0;i<3;i++){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();long e=p.epoch();p.request(e,1,true);p.invalidate(true);assertEquals(-1,w.value,0);assertFalse(p.request(e,100,true));p.resume();assertEquals(-1,w.value,0);assertFalse(p.request(e,101,true));assertTrue(p.request(p.epoch(),102,true));}}
    @Test public void navigationInvalidatesQueuedWorkWithoutBackgrounding(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();long e=p.epoch();p.request(e,1,true);p.invalidate(false);assertFalse(p.request(e,2,true));assertEquals(-1,w.value,0);assertTrue(p.request(p.epoch(),3,true));}
    @Test public void backgroundNeverBoosts(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);assertFalse(p.request(p.epoch(),1,true));assertEquals(-1,w.value,0);}
    @Test public void failedBoostOrReadIsNonfatal(){Window w=new Window();BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();w.failWrites=1;assertFalse(p.request(p.epoch(),1,true));assertEquals(-1,w.value,0);w.failRead=true;assertFalse(p.request(p.epoch(),2,true));assertEquals(-1,w.value,0);}
    @Test public void restorationFailureKeepsOriginalForLifecycleRetry(){Window w=new Window();w.value=.3f;BadgeBrightnessPolicy p=new BadgeBrightnessPolicy(w);p.resume();p.request(p.epoch(),1,true);w.failWrites=1;assertFalse(p.request(p.epoch(),2,false));p.invalidate(true);assertEquals(.3f,w.value,0);assertEquals(1,w.reads);}
}
