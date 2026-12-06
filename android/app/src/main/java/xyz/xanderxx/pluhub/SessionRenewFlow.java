package xyz.xanderxx.pluhub;
/** A failed update may retain ONLY a successfully restored and verified old ciphertext. */
final class SessionRenewFlow {
    static final class Result {
        final boolean persisted,widgetsUpdated;final String code;
        Result(boolean persisted,boolean widgetsUpdated,String code){this.persisted=persisted;this.widgetsUpdated=widgetsUpdated;this.code=code;}
    }
    private SessionRenewFlow(){}
    static Result run(SessionSaveFlow.Action write,SessionSaveFlow.Action verifyNew,
                      SessionSaveFlow.Action restore,SessionSaveFlow.Action verifyOld,
                      SessionSaveFlow.Action render,SessionSaveFlow.Action schedule)throws Exception{
        try{
            write.run();verifyNew.run();
            boolean widgets=SessionSaveFlow.optional(render,schedule);
            verifyNew.run();return new Result(true,widgets,null);
        }catch(Exception failure){
            restore.run();verifyOld.run();
            String code=failure instanceof SecureSessionFailure?((SecureSessionFailure)failure).code:"PLU_SESSION_UNAVAILABLE";
            return new Result(false,false,code);
        }
    }
}
