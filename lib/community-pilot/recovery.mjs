const pattern=/^[a-f0-9]{64}$/;
const valid=value=>typeof value==='string'&&pattern.test(value);
const enc=new TextEncoder();
const hex=buf=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');
const digest=async input=>hex(await crypto.subtle.digest('SHA-256',enc.encode(input)));
const denied={status:403,error:'Recovery could not be completed. Check your saved details and try again.'};
const invalid={status:400,error:'Enter valid, distinct private keys and your exact band name.'};
function label(raw){
 if(typeof raw!=='string')return null;
 const value=raw.normalize('NFKC').trim().replace(/\s+/gu,' ');
 return value.length>=2&&value.length<=64&&!/[\p{C}<>]/u.test(value)?value.toLowerCase():null;
}
// First enrollment is possible with the existing owner key only when there is
// no recovery code. A stolen owner key cannot replace an enrolled recovery code.
export async function enrollRecovery(db,name,owner,recovery){
 const nameKey=label(name);
 if(!nameKey||!valid(owner)||!valid(recovery)||owner===recovery)return invalid;
 const [ownerHash,newHash]=await Promise.all([digest(owner),digest(recovery)]);
 const row=await db.prepare(`UPDATE slots SET recovery_hash=?
 WHERE name_key=? AND owner_hash=? AND enabled=1 AND recovery_hash IS NULL
 AND NOT EXISTS(SELECT 1 FROM slots WHERE owner_hash=? OR recovery_hash=?)
 AND NOT EXISTS(SELECT 1 FROM retired_recovery_hashes WHERE hash=?)
 RETURNING id,origin,name`).bind(newHash,nameKey,ownerHash,newHash,newHash,newHash).first();
 return row?{status:200,...row}:denied;
}
// CAS on single-use proof atomically rotates both keys. Neither a rejected
// attempt nor an already-enrolled owner key can change the recovery proof.
export async function recoverOwner(db,name,proof,newOwner,newRecovery){
 const nameKey=label(name);
 if(!nameKey||![proof,newOwner,newRecovery].every(valid)||new Set([proof,newOwner,newRecovery]).size!==3)return invalid;
 const [oldHash,ownerHash,recoveryHash]=await Promise.all([digest(proof),digest(newOwner),digest(newRecovery)]);
 const row=await db.prepare(`UPDATE slots SET owner_hash=?,recovery_hash=?
 WHERE name_key=? AND enabled=1 AND recovery_hash=? AND owner_hash IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM slots WHERE owner_hash IN (?,?) OR recovery_hash IN (?,?))
 AND NOT EXISTS(SELECT 1 FROM retired_recovery_hashes WHERE hash IN (?,?))
 RETURNING id,origin,name`).bind(ownerHash,recoveryHash,nameKey,oldHash,ownerHash,recoveryHash,ownerHash,recoveryHash,ownerHash,recoveryHash).first();
 return row?{status:200,...row}:denied;
}
// Only called after verified Turnstile. HMAC of the Cloudflare-provided client IP
// and UTC day avoids saving raw IPs; cap the registry's accepted challenge writes.
export async function takeRecoveryBudget(db,ip,secret,now=Date.now()){
 if(typeof ip!=='string'||!ip||ip.length>64||typeof secret!=='string'||secret.length<32)return false;
 const day=Math.floor(now/86400000),hour=Math.floor(now/3600000);
 const signingKey=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const client=hex(await crypto.subtle.sign('HMAC',signingKey,enc.encode(day+':'+ip)));
 // First check existing hourly budget without writing; then consume bounded
 // global budget. Race-safe per-client update follows. Max 96 per UTC day.
 const existing=await db.prepare('SELECT hits FROM recovery_clients WHERE client=? AND hour=?').bind(client,hour).first();
 if(existing?.hits>=6)return false;
 const reserve=await db.prepare(`INSERT INTO recovery_budget(id,day,hits) VALUES(1,?,1)
 ON CONFLICT(id) DO UPDATE SET day=excluded.day,hits=CASE WHEN recovery_budget.day=excluded.day THEN recovery_budget.hits+1 ELSE 1 END
 WHERE recovery_budget.day<excluded.day OR (recovery_budget.day=excluded.day AND recovery_budget.hits<96)
 RETURNING hits`).bind(day).first();
 if(!reserve)return false;
 if(reserve.hits===1||reserve.hits===96)await db.prepare('DELETE FROM recovery_clients WHERE hour<?').bind(day*24).run();
 const allowed=await db.prepare(`INSERT INTO recovery_clients(client,hour,hits) VALUES(?,?,1)
 ON CONFLICT(client) DO UPDATE SET hour=excluded.hour,hits=CASE WHEN recovery_clients.hour=excluded.hour THEN recovery_clients.hits+1 ELSE 1 END
 WHERE recovery_clients.hour<excluded.hour OR (recovery_clients.hour=excluded.hour AND recovery_clients.hits<6)
 RETURNING hits`).bind(client,hour).first();
 return Boolean(allowed);
}
