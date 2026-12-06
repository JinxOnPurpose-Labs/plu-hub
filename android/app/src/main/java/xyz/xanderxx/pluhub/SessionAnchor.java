package xyz.xanderxx.pluhub;
/** Native-only pre-request wall anchor; reads/saves never refresh it. */
final class SessionAnchor {
    private long generation=-1,start=-1;
    void clear(){generation=-1;start=-1;}
    void arm(long current,long now){
        if(current<0||current>BridgeNumbers.MAX_SAFE_INTEGER||now<=0||now>BridgeNumbers.MAX_SAFE_INTEGER)throw new IllegalArgumentException();
        generation=current;start=now;
    }
    long require(long expected,long current,long now)throws SecureSessionFailure{
        if(expected!=current||expected!=generation||start<=0)throw new SecureSessionFailure("PLU_SESSION_GENERATION");
        if(now<start)throw new SecureSessionFailure("PLU_SESSION_TIME_RANGE");
        return start;
    }
}
