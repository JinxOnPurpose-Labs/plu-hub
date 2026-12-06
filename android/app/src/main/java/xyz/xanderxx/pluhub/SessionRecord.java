package xyz.xanderxx.pluhub;
import org.json.JSONObject;
/** Timing is carried ONLY in this authenticated encrypted record. Legacy is not re-timed. */
final class SessionRecord {
    final String token;final long expiresAt,issuedAt,startedAt,deadline;final boolean timed;
    private SessionRecord(String token,long expires,long issued,long start,long deadline,boolean timed){this.token=token;expiresAt=expires;issuedAt=issued;startedAt=start;this.deadline=deadline;this.timed=timed;}
    static SessionRecord create(String token,long issued,long expires,long start,long now){
        long deadline=SessionTiming.localDeadline(issued,expires,start,now);
        if(!SessionTiming.validSaved(token,issued,expires,start,deadline,now))throw new IllegalArgumentException();
        return new SessionRecord(token,expires,issued,start,deadline,true);
    }
    static SessionRecord parse(JSONObject data,long now)throws Exception{
        boolean any=data.has("issuedAt")||data.has("startedAt")||data.has("deadline");
        String token=data.getString("token");
        if(!any){
            long expiry=data.getLong("expiresAt");
            if(data.length()!=2||!SessionPolicy.valid(token,expiry,now))throw new IllegalArgumentException();
            return new SessionRecord(token,expiry,0,0,expiry,false);
        }
        if(data.length()!=5||!(data.opt("token")instanceof String))throw new IllegalArgumentException();
        long issued=BridgeNumbers.nonNegativeSafeInteger(data.opt("issuedAt")),expiry=BridgeNumbers.nonNegativeSafeInteger(data.opt("expiresAt")),start=BridgeNumbers.nonNegativeSafeInteger(data.opt("startedAt")),deadline=BridgeNumbers.nonNegativeSafeInteger(data.opt("deadline"));
        if(!SessionTiming.validSaved(token,issued,expiry,start,deadline,now))throw new IllegalArgumentException();
        return new SessionRecord(token,expiry,issued,start,deadline,true);
    }
    JSONObject json()throws Exception{
        JSONObject data=new JSONObject();data.put("token",token);data.put("expiresAt",expiresAt);
        if(timed){data.put("issuedAt",issuedAt);data.put("startedAt",startedAt);data.put("deadline",deadline);}return data;
    }
    boolean valid(long now){return timed?SessionTiming.validSaved(token,issuedAt,expiresAt,startedAt,deadline,now):SessionPolicy.valid(token,expiresAt,now);}
    boolean same(SessionRecord other){return other!=null&&token.equals(other.token)&&expiresAt==other.expiresAt&&timed==other.timed&&issuedAt==other.issuedAt&&startedAt==other.startedAt&&deadline==other.deadline;}
}
