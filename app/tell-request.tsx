"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Clock3, MessageCirclePlus, Search, X } from "lucide-react";
import Modal from "./modal";
import { fetchWithTimeout } from "../lib/adaptive-poll";
import { formatDuration } from "../lib/durations";
import { sectionEnabled, type HolidaySettings } from "../lib/holiday-types";
import { findSongs, normalize, type Song } from "../lib/songs";
import type { ShowBudget } from "../lib/show-budget";
import "./tell-request.css";

type Props = {
  songs: Song[];
  sections: HolidaySettings;
  hidden: string[];
  queue: {id:string}[];
  requestTimes: Record<string, number[]>;
  statuses: Record<string, {played:boolean; playing?:boolean}>;
  open: boolean;
  includeNames: boolean;
  budget: ShowBudget;
  onCancel: () => void;
  onAdded: (id:string, title:string) => void;
};

export default function TellRequest({songs,sections,hidden,queue,requestTimes,statuses,open,includeNames,budget,onCancel,onAdded}:Props){
  const [query,setQuery]=useState("");
  const [chosen,setChosen]=useState("");
  const [name,setName]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const lock=useRef(false);
  const input=useRef<HTMLInputElement>(null);
  // React's autoFocus runs before the native dialog opens in Firefox.
  useEffect(()=>{input.current?.focus();},[chosen]);
  const attempt=useRef<{key:string; id:string}|null>(null);
  const matches=useMemo(()=>findSongs({query},songs),[query,songs]);
  const selected=songs.find(song=>song.id===chosen);
  // A queue refresh can confirm a lost response even if that song filled the hour.
  useEffect(()=>{
    const saved=attempt.current;
    if(error&&!busy&&selected&&saved&&queue.some(row=>row.id===saved.id)){
      onAdded(saved.id,selected.title);
    }
  },[error,busy,selected,queue,onAdded]);
  const timingUnknown=budget.enabled&&(budget.unknownPlayed>0||budget.unknownQueued>0);
  const pause=!open?"Requests are closed. Turn requests on to add a tell."
    : timingUnknown?"Requests are paused until the missing song lengths are confirmed."
    : budget.enabled&&budget.remainingSeconds===0?"The one-hour show is full.":"";

  function reservedSeconds(song:Song){
    const seconds=song.durationSeconds??0;
    const key=normalize(song.title.trim()+"|"+song.artist.trim());
    const reserved=budget.pendingSeconds?budget.pendingSeconds[key]??0:requestTimes[song.id]?.length?seconds:0;
    return reserved;
  }
  function additionalSeconds(song:Song){
    return Math.max(0,(song.durationSeconds??0)-reservedSeconds(song));
  }
  function unavailable(song:Song){
    if(hidden.includes(song.id))return "Song off";
    if(!sectionEnabled(song,sections))return "Set off";
    if(budget.enabled){
      if(!song.durationSeconds)return "Length needed";
      if(additionalSeconds(song)>budget.remainingSeconds)return "Too long";
    }
    return "";
  }
  function status(song:Song){
    if(reservedSeconds(song)>0||requestTimes[song.id]?.length)return "In queue";
    if(statuses[song.id]?.playing)return "Playing";
    if(statuses[song.id]?.played)return "Played";
    return "";
  }
  function choose(id:string){setChosen(id);setError("");}
  const blocked=selected?unavailable(selected):"";
  async function submit(event:FormEvent){
    event.preventDefault();
    if(lock.current||pause||blocked||!selected)return;
    const requesterName=name.trim();
    // Reuse the same ID after an interrupted save, even if a poll refreshed the list.
    const key=JSON.stringify([selected.id,requesterName]);
    if(attempt.current?.key!==key)attempt.current={key,id:crypto.randomUUID()};
    const id=attempt.current.id;
    lock.current=true;
    setBusy(true);
    setError("");
    try{
      const response=await fetchWithTimeout("/api/request",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({source:"tell",id,songId:selected.id,requesterName})
      });
      const data=await response.json() as {ok?:boolean;error?:string};
      if(!response.ok||data?.ok!==true){
        setError(typeof data?.error==="string"?data.error:"Could not add this request. Check the queue and try again.");
        return;
      }
      onAdded(id,selected.title);
    }catch{
      setError("Save not confirmed. Retry here to avoid adding the request twice.");
    }finally{
      lock.current=false;
      setBusy(false);
    }
  }
  return <Modal label="tell-title" onClose={()=>{if(!lock.current)onCancel();}}>
    <form className="tell-form" onSubmit={submit} autoComplete="off">
      <div className="tell-heading">
        <h2 id="tell-title"><MessageCirclePlus size={21} aria-hidden="true"/> Add /tell request</h2>
        <button type="button" aria-label="Close tell request" disabled={busy} onClick={onCancel}><X size={19}/></button>
      </div>
      {pause?<p className="tell-warning" role="status">{pause}</p>:budget.enabled?
        <div className="tell-budget"><Clock3 size={14} aria-hidden="true"/>{formatDuration(budget.remainingSeconds)} left for music</div>:null}
      {!chosen?<>
        <label className="tell-search">
          <span>Song or artist</span>
          <Search size={17} aria-hidden="true"/>
          <input type="search" ref={input} placeholder="Search your songbook" value={query}
            onChange={event=>setQuery(event.target.value)}
            onKeyDown={event=>{
              if(event.key!=="Enter"||event.nativeEvent.isComposing)return;
              event.preventDefault();
              if(!pause&&matches.length===1&&!unavailable(matches[0]))choose(matches[0].id);
            }}/>
        </label>
        <div className="tell-results" key={query} role="group" aria-label="Matching songs">
          {matches.map(song=>{
            const reason=unavailable(song);
            return <button type="button" key={song.id} className="tell-row" disabled={!!reason||!!pause} onClick={()=>choose(song.id)}>
              <span><strong>{song.title}</strong><small>{song.artist} · {song.set}</small></span>
              <span>{song.durationSeconds?formatDuration(song.durationSeconds):null}
                <small className={reason?"tell-reason":""}>{reason||status(song)}</small></span>
            </button>;
          })}
          {!matches.length&&<p role="status">No matching songs. Try another title or artist.</p>}
        </div>
      </>:<>
        <div className="tell-row tell-selection">
          <span><strong>{selected?.title||"Song no longer available"}</strong>
          {selected&&<small>{selected.artist} · {selected.set}{selected.durationSeconds?" · "+formatDuration(selected.durationSeconds):""}</small>}</span>
          <button type="button" disabled={busy} onClick={()=>choose("")}>Change</button>
        </div>
        {blocked?<p className="tell-warning" role="status">{blocked}. Choose another song.</p>
          :selected&&status(selected)&&<p className="tell-history">{status(selected)==="In queue"?
            additionalSeconds(selected)>0?`Already in the queue. This version adds ${formatDuration(additionalSeconds(selected))} to the music time.`:
            "Already in the queue. Adding another request keeps the same play time.":
            statuses[selected.id]?.playing?"Playing now. This adds a replay.":"Played this show. This adds a replay."}</p>}
        <label>In-game name (optional)
          <input value={name} ref={input} maxLength={80} disabled={busy} placeholder="Character name" aria-describedby="tell-credit"
            onChange={event=>{setName(event.target.value);setError("");}}/>
        </label>
        <p id="tell-credit">{includeNames?"This name will be announced in /say. Leave blank to skip it.":"Names in /say is off. You can still keep a name in your queue."}</p>
      </>}
      {error&&<p role="alert" className="tell-warning">{error}</p>}
      <div className="editor-actions">
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        {chosen&&<button className="primary-button" type="submit" disabled={busy||!!pause||!!blocked||!selected}>
          <Check size={17} aria-hidden="true"/>{busy?"Adding…":"Add to queue"}
        </button>}
      </div>
    </form>
  </Modal>;
}
