'use client';
import {useEffect,useRef,useState} from 'react';
import {createRequestRefresh} from '../lib/request-refresh';
import {queueWaitLabel,type PersonalQueueEntry} from '../lib/personal-queue';
export default function PersonalQueue({refreshKey=''}:{refreshKey?:string}){
 const [entries,setEntries]=useState<PersonalQueueEntry[]>([]),[stale,setStale]=useState(false);
 const refresh=useRef(createRequestRefresh()).current;
 useEffect(()=>{
  const load=()=>refresh.run(async signal=>{const response=await fetch('/api/listener/queue',{cache:'no-store',signal});if(!response.ok)throw Error('Could not update personal queue.');return response.json() as Promise<{entries:PersonalQueueEntry[]}>;},value=>{setEntries(value.entries);setStale(false);},()=>setStale(true));
  void load();const timer=setInterval(()=>void load(),5000);const resume=()=>{if(document.visibilityState!=='hidden')void load();};window.addEventListener('focus',resume);
  return()=>{clearInterval(timer);window.removeEventListener('focus',resume);refresh.invalidate();};
 },[refreshKey,refresh]);
 return <PersonalQueueView entries={entries} stale={stale}/>;
}
export function PersonalQueueView({entries,stale=false}:{entries:PersonalQueueEntry[];stale?:boolean}){
 if(!entries.length)return null;
 return <section className="personal-request-queue" aria-labelledby="personal-queue-title"><div><span className="profile-eyebrow">JUST FOR YOU</span><h2 id="personal-queue-title">Your waiting requests</h2></div>{stale&&<p role="status">Updating your request status… Estimates will return when the connection recovers.</p>}<ol>{entries.map(entry=><li key={entry.id}><span className="personal-queue-position" aria-label={`Queue position ${entry.position}`}>#{entry.position}</span><div><strong>{entry.title}</strong><p>{entry.artist}{entry.requests>1&&<> · {entry.requests} of your requests</>}</p></div><span className="personal-queue-estimate">{stale?'Updating…':queueWaitLabel(entry)}</span></li>)}</ol><p className="personal-queue-note">Positions follow the oldest requested songs. Requests for the same song share a place. Estimates use song lengths and current playback; performance order and pauses can change the wait.</p></section>;
}
