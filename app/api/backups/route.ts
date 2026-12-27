import {isOwner,sameOrigin,privateHeaders} from '../../../lib/owner';
import {backupWriterAuthorized,createBackup,listBackups,readBackup,createPortableBackup,backupStorageConfigured} from '../../../lib/backups';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!await isOwner())return Response.json({error:'Owner access required'},{status:403,headers:privateHeaders});
 const params=new URL(request.url).searchParams,key=params.get('download');
 try{
  if(params.get('export')==='1'){
   const backup=await createPortableBackup();
   return new Response(backup.text,{headers:{...privateHeaders,'Content-Type':'application/json','Content-Disposition':'attachment; filename="songbook-backup-'+backup.createdAt.slice(0,10)+'.json"'}});
  }
  if(key){const backup=await readBackup(key);return new Response(backup.text,{headers:{...privateHeaders,'Content-Type':'application/json','Content-Disposition':'attachment; filename="songbook-backup-'+backup.createdAt.slice(0,10)+'.json"'}});}
  return Response.json({backups:backupStorageConfigured()?await listBackups():[],storageConfigured:backupStorageConfigured(),retention:{daily:14,manual:5}},{headers:privateHeaders});
 }catch{return Response.json({error:'Backups could not be read. Check backup storage or try again.'},{status:503,headers:privateHeaders});}
}
export async function POST(request:Request){
 const unattended=await backupWriterAuthorized(request);
 if(!unattended&&(!await isOwner()||!sameOrigin(request)))return Response.json({error:'Owner access required'},{status:403,headers:privateHeaders});
 try{
  // Scheduled credentials can create one daily backup, never download profiles or restore data.
  const backup=await createBackup(unattended);
  return Response.json({ok:true,backup},{headers:privateHeaders});
 }catch(error){console.error(JSON.stringify({event:'songbook-backup-failed',reason:error instanceof Error&&/limit|20 MB|integrity|configured/.test(error.message)?error.message:'storage-or-database-error'}));return Response.json({error:'Backup could not complete. Existing backups were kept. Try again or check storage.'},{status:503,headers:privateHeaders});}
}
