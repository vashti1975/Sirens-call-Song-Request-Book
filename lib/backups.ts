import {env} from 'cloudflare:workers';
import {songs as builtInSongs,type Song} from './songs';
export const backupPrefix='songbook-backups/';
const maximumBytes=20*1024*1024;
type SqlRow=Record<string,string|number|null>;
export type BackupSnapshot={format:'songbook-backup';version:1;createdAt:string;builtInSongs?:Song[];schema:{type:string;name:string;tbl_name:string;sql:string}[];tables:{name:string;rows:SqlRow[]}[]};
export type BackupEnvelope={payload:string;sha256:string};
const validName=(name:string)=>/^[a-z][a-z0-9_]*$/i.test(name)&&name!=='d1_migrations';
const digest=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,'0')).join('');
export async function verifyBackup(value:BackupEnvelope){
 if(typeof value?.payload!=='string'||new TextEncoder().encode(value.payload).length>maximumBytes||await digest(value.payload)!==value.sha256)throw Error('Backup integrity check failed.');
 const snapshot=JSON.parse(value.payload) as BackupSnapshot;
 if(snapshot?.format!=='songbook-backup'||snapshot.version!==1||!Array.isArray(snapshot.tables)||!Array.isArray(snapshot.schema)||snapshot.tables.length>100)throw Error('Unsupported backup format.');
 if(snapshot.tables.some(table=>!validName(table.name)||!Array.isArray(table.rows)||table.rows.length>50000)||new Set(snapshot.tables.map(table=>table.name)).size!==snapshot.tables.length)throw Error('Invalid backup tables.');
 return {createdAt:snapshot.createdAt,tables:snapshot.tables.length,rows:snapshot.tables.reduce((n,table)=>n+table.rows.length,0),sha256:value.sha256};
}
export function backupStorageConfigured(){return Boolean(env.BUCKET);}
function bucket(){if(!env.BUCKET)throw Error('Backup storage is not configured.');return env.BUCKET;}
export function validBackupKey(key:string){return /^songbook-backups\/(daily\/\d{4}-\d{2}-\d{2}|manual\/[\dTZ.:-]+-[a-f0-9-]{36})\.json$/.test(key);}
export async function readBackup(key:string){
 if(!validBackupKey(key))throw Error('Invalid backup name.');
 const object=await bucket().get(key);if(!object)throw Error('Backup not found.');
 if(object.size>maximumBytes)throw Error('Backup is too large for this reader.');
 const text=await object.text(),value=JSON.parse(text) as BackupEnvelope;return {text,...await verifyBackup(value)};
}
export async function listBackups(){
 const list=await bucket().list({prefix:backupPrefix,limit:1000});
 const objects=await Promise.all(list.objects.map(object=>bucket().head(object.key)));
 return objects.filter((object):object is R2Object=>!!object).filter(object=>validBackupKey(object.key)).map(object=>({key:object.key,createdAt:object.customMetadata?.createdAt??object.uploaded.toISOString(),bytes:object.size,rows:Number(object.customMetadata?.rows??0),sha256:object.customMetadata?.sha256??''})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function createPortableBackup(){
 const now=new Date().toISOString();
 const {results:schema}=await env.DB!.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','index','trigger') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END,name").all<BackupSnapshot['schema'][number]>();
 const tables=schema.filter(row=>row.type==='table'&&validName(row.name));
 if(!tables.length||tables.length>100)throw Error('Unexpected backup table count.');
 // D1 batch supplies a single consistent transactional snapshot across tables.
 const records=await env.DB!.batch<SqlRow>(tables.map(table=>env.DB!.prepare('SELECT * FROM "'+table.name+'" LIMIT 50001')));
 if(records.some(result=>!result.success||result.results.length>50000))throw Error('Backup exceeded the safe row limit. No existing backup was removed.');
 const snapshot:BackupSnapshot={format:'songbook-backup',version:1,createdAt:now,builtInSongs,schema:schema.filter(row=>tables.some(table=>table.name===row.tbl_name)),tables:tables.map((table,i)=>({name:table.name,rows:records[i].results}))};
 const payload=JSON.stringify(snapshot),sha256=await digest(payload),text=JSON.stringify({payload,sha256});
 if(new TextEncoder().encode(text).length>maximumBytes)throw Error('Backup exceeded 20 MB. No existing backup was removed.');
 return {text,...await verifyBackup({payload,sha256})};
}
export async function createBackup(daily=false){
 const now=new Date().toISOString(),key=backupPrefix+(daily?'daily/'+now.slice(0,10):'manual/'+now+'-'+crypto.randomUUID())+'.json';
 if(daily&&await bucket().head(key))return {key,...await readBackup(key),text:undefined};
 const {text,createdAt,sha256,rows}=await createPortableBackup();
 await bucket().put(key,text,{httpMetadata:{contentType:'application/json'},customMetadata:{createdAt,sha256,rows:String(rows)}});
 const verified=await readBackup(key);
 // Prune only after a complete snapshot has been stored and read back.
 const existing=await listBackups();
 for(const [kind,keep] of [['daily',14],['manual',5]] as const){const expired=existing.filter(item=>item.key.startsWith(backupPrefix+kind+'/')).slice(keep).map(item=>item.key);if(expired.length)await bucket().delete(expired);}
 return {key,createdAt:verified.createdAt,tables:verified.tables,rows:verified.rows,sha256:verified.sha256};
}
export async function backupWriterAuthorized(request:Request){
 const expected=(env as unknown as {SONGBOOK_BACKUP_KEY_HASH?:string}).SONGBOOK_BACKUP_KEY_HASH;
 const token=request.headers.get('X-Songbook-Backup-Key')??'';
 return !!expected&&token.length>=32&&token.length<=512&&await digest(token)===expected;
}
