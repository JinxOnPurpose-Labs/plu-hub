package xyz.xanderxx.pluhub;

/** UI-thread window override only. No settings, preferences or wake locks. */
public final class BadgeBrightnessPolicy {
    public interface Window { float read(); void write(float value); }
    private final Window window;
    private long epoch=0, sequence=-1;
    private boolean foreground=false, captured=false;
    private float previous;
    public BadgeBrightnessPolicy(Window window) { this.window=window; }
    public synchronized long epoch() { return epoch; }
    public synchronized void resume() { foreground=true; } // Never reboost on resume.
    public synchronized void invalidate(boolean background) {
        if(background) foreground=false;
        epoch++; sequence=-1;
        restore();
    }
    private boolean restore() {
        if(!captured) return true;
        try { window.write(previous); captured=false; return true; }
        catch(RuntimeException failure) { return false; } // Keep original for a lifecycle retry.
    }
    public synchronized boolean request(long expectedEpoch,long order,boolean active) {
        if(expectedEpoch!=epoch || order<0 || order<=sequence) return false;
        sequence=order;
        if(!active) return restore();
        if(!foreground) return false;
        try {
            if(!captured) { previous=window.read(); captured=true; }
            window.write(1.0f);
            return true;
        } catch(RuntimeException failure) { restore(); return false; }
    }
}
