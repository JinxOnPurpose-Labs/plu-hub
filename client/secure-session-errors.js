// Only fixed, non-sensitive stage codes may cross into user-visible diagnostics.
// Never echo native exception messages, stack traces, tokens or arbitrary error fields.
const CODES=new Set([
 'PLU_SESSION_ARGUMENTS','PLU_SESSION_GENERATION','PLU_SESSION_TOKEN',
 'PLU_SESSION_EXPIRED','PLU_SESSION_TIME_RANGE','PLU_SESSION_KEYSTORE',
 'PLU_SESSION_ENCRYPT','PLU_SESSION_PRIVATE_CLEAR','PLU_SESSION_WRITE',
 'PLU_SESSION_READBACK','PLU_SESSION_UNAVAILABLE','PLU_SESSION_BRIDGE'
]);
function secureSessionFailureMessage(error){
 const supplied=typeof error?.code==='string'?error.code:'';
 const code=CODES.has(supplied)?supplied:['UNIMPLEMENTED','UNAVAILABLE'].includes(supplied)?'PLU_SESSION_BRIDGE':'PLU_SESSION_UNAVAILABLE';
 return `Secure sign-in storage is unavailable (${code}). No plaintext fallback was used.`;
}
module.exports={secureSessionFailureMessage};
