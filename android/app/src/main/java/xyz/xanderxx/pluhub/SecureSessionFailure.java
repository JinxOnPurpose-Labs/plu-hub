package xyz.xanderxx.pluhub;

/** Fixed stage identifiers only. Never retain a raw cause or expose native details. */
final class SecureSessionFailure extends Exception {
    final String code;
    SecureSessionFailure(String code){super("Secure session operation failed");this.code=safe(code);}
    private static String safe(String code){
        if(code==null)return "PLU_SESSION_UNAVAILABLE";
        switch(code){
            case "PLU_SESSION_ARGUMENTS":case "PLU_SESSION_GENERATION":case "PLU_SESSION_TOKEN":
            case "PLU_SESSION_EXPIRED":case "PLU_SESSION_TIME_RANGE":case "PLU_SESSION_KEYSTORE":
            case "PLU_SESSION_ENCRYPT":case "PLU_SESSION_PRIVATE_CLEAR":case "PLU_SESSION_WRITE":
            case "PLU_SESSION_READBACK":case "PLU_SESSION_UNAVAILABLE":return code;
            default:return "PLU_SESSION_UNAVAILABLE";
        }
    }
    interface Operation<T>{T run()throws Exception;}
    static <T>T at(String code,Operation<T> operation)throws Exception{
        try{return operation.run();}
        catch(SecureSessionFailure failure){throw failure;}
        catch(Exception failure){throw new SecureSessionFailure(code);}
    }
}
