package xyz.xanderxx.pluhub;

/** Strict JSON/JavaScript integer boundary. Never coerce strings or truncate fractions. */
public final class BridgeNumbers {
    public static final long MAX_SAFE_INTEGER=9_007_199_254_740_991L;
    private BridgeNumbers() {}
    public static long nonNegativeSafeInteger(Object value) {
        final long result;
        if(value instanceof Integer || value instanceof Long) {
            result=((Number)value).longValue();
        } else if(value instanceof Double) {
            double number=(Double)value;
            if(!Double.isFinite(number)||number<0||number>MAX_SAFE_INTEGER||number!=Math.rint(number))
                throw new IllegalArgumentException("Expected a nonnegative safe integer");
            result=(long)number;
        } else {
            throw new IllegalArgumentException("Expected a numeric safe integer");
        }
        if(result<0||result>MAX_SAFE_INTEGER)
            throw new IllegalArgumentException("Integer outside safe range");
        return result;
    }
}
