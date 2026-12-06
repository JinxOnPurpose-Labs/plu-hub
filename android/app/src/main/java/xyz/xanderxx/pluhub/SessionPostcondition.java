package xyz.xanderxx.pluhub;

/** Exact identity/expiry/generation after encrypted readback; no data in errors. */
final class SessionPostcondition {
    private SessionPostcondition(){}
    static void require(String token,long expires,long expected,String actual,long actualExpires,long actualGeneration,long now)throws SecureSessionFailure{
        if(actualGeneration!=expected)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
        if(token==null||!token.equals(actual)||expires!=actualExpires)throw new SecureSessionFailure("PLU_SESSION_READBACK");
        if(expires<=now)throw new SecureSessionFailure("PLU_SESSION_EXPIRED");
        if(!SessionPolicy.valid(actual,actualExpires,now))throw new SecureSessionFailure("PLU_SESSION_TIME_RANGE");
    }
}
