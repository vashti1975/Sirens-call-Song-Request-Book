'use client';
import {useEffect,useState} from 'react';
import {fetchWithTimeout} from '../lib/adaptive-poll';
type Backup={key:string;createdAt:string;bytes:number;rows:number;sha256:string};
export default function BackupControls(){
 const [open,setOpen]=useState(false),[items,setItems]=useState<Backup[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function load(){const response=await fetchWithTimeout('/api/backups',{cache:'no-store'});if(!response.ok)throw Error('Backups could not load. Try again.');const data=await response.json() as {backups:Backup[]};setItems(data.backups);}
 useEffect(()=>{if(open)void load().catch(error=>setMessage(error.message));},[open]);
 async function create(){setBusy(true);setMessage('Creating and checking your backup…');try{const response=await fetchWithTimeout('/api/backups',{method:'POST'});const data=await response.json() as {ok?:boolean;error?:string};if(!response.ok)throw Error(data.error||'Backup could not complete.');await load();setMessage('Backup saved and integrity checked.');}catch(error){setMessage(error instanceof Error?error.message:'Backup failed.');}finally{setBusy(false);}}
 return <details className="owner-maintenance" onToggle={event=>setOpen(event.currentTarget.open)}><summary>Backups <span>Daily copies &amp; downloads</span></summary>{open&&<div><p>Private backups include songs, requests, profiles, sticker books and settings. Keep downloads private. The latest 14 daily and 5 manual backups are retained.</p><button type="button" className="edit-button" disabled={busy} onClick={()=>void create()}>Create backup now</button><p role="status">{message}</p>{items.length?<ul>{items.map(item=><li key={item.key}><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time> · {item.rows.toLocaleString()} records · <a href={'/api/backups?download='+encodeURIComponent(item.key)}>Download backup</a></li>)}</ul>:<p>No completed backups yet.</p>}<p>Restoring a backup is a separate recovery step. Downloads include a checksum checked by the restore tool.</p></div>}</details>;
}
