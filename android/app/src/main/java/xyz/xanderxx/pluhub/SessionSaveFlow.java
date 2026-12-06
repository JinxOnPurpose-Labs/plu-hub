package xyz.xanderxx.pluhub;

/** Optional UI/jobs cannot replace either required secure persistence postcondition. */
public final class SessionSaveFlow {
    private SessionSaveFlow(){}
    public interface Action{void run()throws Exception;}
    public static boolean optional(Action... effects){
        boolean updated=true;
        for(Action effect:effects){try{effect.run();}catch(Exception ignored){updated=false;}}
        return updated;
    }
    public static boolean run(Action secureSave,Action verify,Action... optionalEffects)throws Exception{
        secureSave.run(); // Includes REQUIRED old-account private cache clear and commit.
        verify.run();
        boolean updated=optional(optionalEffects);
        verify.run(); // Widget rendering may read/invalidate the store. Never fake success.
        return updated;
    }
}
