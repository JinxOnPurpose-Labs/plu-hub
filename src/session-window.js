// Server-authoritative 30-day inactivity windows. Reading a session never renews it.
const APP_TTL=30*24*60*60*1000;
function activeWindow(row,accountId,now){
 if(!row||row.account_id!==accountId||!Number.isSafeInteger(now)||now<=0
   ||!Number.isSafeInteger(row.created_at)||row.created_at<=0||row.created_at>now
   ||!Number.isSafeInteger(row.expires_at))return null;
 const issuedAt=row.renewed_at==null?row.created_at:row.renewed_at;
 if(!Number.isSafeInteger(issuedAt)||issuedAt<row.created_at||issuedAt>now
   ||row.expires_at<=issuedAt||row.expires_at<=now||row.expires_at-issuedAt>APP_TTL)return null;
 return{issuedAt,expiresAt:row.expires_at};
}
module.exports={APP_TTL,activeWindow};
