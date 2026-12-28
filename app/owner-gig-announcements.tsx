'use client'
import {useEffect,useState} from 'react'
import {startPolling,fetchWithTimeout} from '../lib/adaptive-poll'
import type {Gig} from '../lib/gig-announcements'
type Schedule={configured:boolean;enabled:boolean;gigs:Gig[];popup:{band:string;crosspost:boolean}}
export default function OwnerGigAnnouncements(){
 const [zone,setZone]=useState('');
 useEffect(()=>setZone(Intl.DateTimeFormat().resolvedOptions().timeZone),[]);
 const [data,setData]=useState<Schedule|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [popupBand,setPopupBand]=useState<string|null>(null),[popupCrosspost,setPopupCrosspost]=useState<boolean|null>(null);
 const [band,setBand]=useState(''),[title,setTitle]=useState(''),[location,setLocation]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[crosspost,setCrosspost]=useState(false);
 async function request(action:string,fields:Record<string,unknown>={}){
  const r=await fetchWithTimeout('/api/gig-announcements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields}),cache:'no-store'});
  const value=await r.json() as Schedule & {error?:string};if(!r.ok)throw Error(value.error||'Gig announcement unavailable');setData(value);
 }
 useEffect(()=>startPolling(async()=>{try{await request('check');return true}catch{return false}},{interval:60000,background:true,maxDelay:120000}),[]);
 async function change(action:string,fields:Record<string,unknown>={}){
  setBusy(true);setError('');try{await request(action,fields);return true}catch(e){setError(e instanceof Error?e.message:'Could not save');return false}finally{setBusy(false)}
 }
 return <details className="owner-maintenance"><summary>Gig announcements · {data?.enabled?'On':'Off'}</summary><div>
 <p>Posts to Discord at a scheduled start or when live music begins at a saved pop-up location. Keep the owner Songbook open. No music starts automatically.</p>
 {!data?.configured&&<p>Set the server-side Discord bot token and channel ID using the setup guide.</p>}
 <label><input type="checkbox" checked={!!data?.enabled} disabled={busy||!data?.configured} onChange={e=>void change('enable',{enabled:e.target.checked})}/> Enable automatic announcements</label>
 <form onSubmit={async e=>{e.preventDefault();if(await change('popup-settings',{band:popupBand??data?.popup?.band??'',crosspost:popupCrosspost??data?.popup?.crosspost??false})){setPopupBand(null);setPopupCrosspost(null)}}}>
 <label>Pop-up band name <input value={popupBand??data?.popup?.band??''} maxLength={100} onChange={e=>setPopupBand(e.target.value)}/></label>
 <label><input type="checkbox" checked={popupCrosspost??data?.popup?.crosspost??false} onChange={e=>setPopupCrosspost(e.target.checked)}/> Publish pop-ups to followers</label>
 <button className="edit-button" type="submit" disabled={busy}>Save pop-up settings</button>
 <p>Save &amp; show a Pop-up performance location, then start playing. Hide the location when finished. Leave the band name empty to disable pop-up announcements.</p>
 </form>
 <form onSubmit={async e=>{e.preventDefault();if(await change('add',{band,title,location,start:new Date(start).getTime(),end:new Date(end).getTime(),crosspost})){setTitle('');setLocation('');setStart('');setEnd('')}}}>
 <label>Band <input value={band} maxLength={100} required onChange={e=>setBand(e.target.value)}/></label>
 <label>Gig <input value={title} maxLength={160} required onChange={e=>setTitle(e.target.value)}/></label>
 <label>Location <input value={location} maxLength={480} required onChange={e=>setLocation(e.target.value)}/></label>
 <label>Start (local time) <input type="datetime-local" value={start} required onChange={e=>setStart(e.target.value)}/></label>
 <label>End (local time) <input type="datetime-local" value={end} required onChange={e=>setEnd(e.target.value)}/></label>
 <p>Time zone: {zone||'your device time zone'}</p>
 <label><input type="checkbox" checked={crosspost} onChange={e=>setCrosspost(e.target.checked)}/> Publish to followers (announcement channel)</label>
 <button className="edit-button" disabled={busy} type="submit">Add scheduled gig</button>
 </form>
 {error&&<p role="alert">{error}</p>}
 <ul>{data?.gigs.map(g=><li key={g.id}><strong>{g.title}</strong> · {new Date(g.start).toLocaleString()} · {g.location} · {g.state==='scheduled'&&Date.now()>=Math.min(g.end,g.start+15*60000)?'missed':g.state}{g.followers?' · Followers: '+g.followers:''} {g.state==='scheduled'&&<button type="button" className="edit-button" disabled={busy} onClick={()=>void change('remove',{id:g.id})}>Remove</button>}{g.state!=='scheduled'&&g.state!=='working'&&Date.now()>=g.start+15*60000&&<button type="button" className="edit-button" disabled={busy} onClick={()=>void change('remove',{id:g.id})}>Archive</button>}</li>)}</ul>
 </div></details>
}
