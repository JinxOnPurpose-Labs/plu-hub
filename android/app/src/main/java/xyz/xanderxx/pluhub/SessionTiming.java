package xyz.xanderxx.pluhub;

/** Validate server lifetime, then impose a conservative device-local deadline.
 * Canonical server expiry is retained unchanged for server/account/widget binding.
 * This is not clock leeway: neither the server nor local lifetime may exceed 30 days.
 */
public final class SessionTiming {
    private SessionTiming(){}
    private static boolean positiveSafe(long value){return value>0&&value<=BridgeNumbers.MAX_SAFE_INTEGER;}
    public static long localDeadline(long issuedAt,long expiresAt,long startedAt,long now){
        if(!positiveSafe(issuedAt)||!positiveSafe(expiresAt)||!positiveSafe(startedAt)||!positiveSafe(now)
            ||expiresAt<=issuedAt||expiresAt<=now||now<startedAt)
            throw new IllegalArgumentException("Invalid session timing");
        long lifetime=expiresAt-issuedAt;
        if(lifetime>SessionPolicy.MAX_TTL||startedAt>BridgeNumbers.MAX_SAFE_INTEGER-lifetime)
            throw new IllegalArgumentException("Invalid session lifetime");
        long deadline=Math.min(expiresAt,startedAt+lifetime);
        if(deadline<=now)throw new IllegalArgumentException("Session deadline passed");
        return deadline;
    }
    public static boolean validSaved(String token,long issuedAt,long expiresAt,long startedAt,long deadline,long now){
        if(token==null||!token.matches("[A-Za-z0-9_-]{43}"))return false;
        try{return deadline==localDeadline(issuedAt,expiresAt,startedAt,now);}
        catch(IllegalArgumentException invalid){return false;}
    }
}
