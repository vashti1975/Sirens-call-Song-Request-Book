import {useEffect,useRef,useState} from "react";
import {fetchWithTimeout} from "../lib/adaptive-poll";
import {holidays,musicSections,type HolidaySettings,type MusicSection} from "../lib/holiday-types";

const master="Normal music";
const regular=musicSections.filter(name=>name!==master&&!holidays.some(h=>h===name));
type Change={holiday:MusicSection;enabled:boolean;onlyRegular?:boolean};

export function isOn(settings:HolidaySettings,name:MusicSection){
  return settings[name]&&(!regular.includes(name)||settings[master]);
}

function apply(settings:HolidaySettings,change:Change):HolidaySettings{
  const next={...settings};
  if(change.onlyRegular){
    next[master]=true;
    for(const name of regular)next[name]=false;
  }
  next[change.holiday]=change.enabled;
  return next;
}

// Save clicks in order, including changes made while a prior save is in
// flight. Only confirmed settings are used as a base for the next preview.
export function useMusicSections(){
  const [settings,display]=useState<HolidaySettings|null>(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const version=useRef(0);
  const confirmed=useRef<HolidaySettings|null>(null);
  const preview=useRef<HolidaySettings|null>(null);
  const pending=useRef<Change[]>([]);
  const active=useRef(true);
  useEffect(()=>{
    active.current=true;
    return ()=>{active.current=false;pending.current=[];};
  },[]);

  function accept(next:HolidaySettings,at:number){
    if(!active.current||pending.current.length||at!==version.current)return;
    confirmed.current=preview.current=next;
    display(next);
  }

  async function save(){
    setSaving(true);
    setError("");
    let changed=false;
    while(pending.current.length){
      const change=pending.current[0];
      try{
        const response=await fetchWithTimeout("/api/manage",{
          method:"PATCH",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({action:"set-holiday",...change})
        });
        const data=await response.json() as {ok?:boolean;holidays:HolidaySettings;error?:string};
        if(!response.ok||data.ok!==true||!musicSections.every(name=>typeof data.holidays?.[name]==="boolean")||
          isOn(data.holidays,change.holiday)!==change.enabled){
          throw Error(data?.error||"Save not confirmed. Try again.");
        }
        confirmed.current=data.holidays;
        changed=true;
      }catch(e){
        if(!active.current)return;
        const detail=e instanceof Error&&e.name==="Error"?e.message:"Check your connection and try again.";
        setError(previous=>[previous,change.holiday+" could not be saved. "+detail].filter(Boolean).join(" "));
      }
      if(!active.current)return;
      pending.current.shift();
      version.current++;
      preview.current=pending.current.reduce(apply,confirmed.current!);
      display(preview.current);
    }
    setSaving(false);
    // Other devices keep using their normal poll. A local open listener tab
    // can refresh immediately, without receiving any owner data.
    if(changed)try{
      const channel=new BroadcastChannel("songbook-sections");
      channel.postMessage("refresh");
      channel.close();
    }catch{}
  }

  function toggle(holiday:MusicSection){
    const current=preview.current;
    if(!current)return;
    const change:Change={holiday,enabled:!isOn(current,holiday)};
    if(!current[master]&&regular.includes(holiday))change.onlyRegular=true;
    pending.current.push(change);
    version.current++;
    preview.current=apply(current,change);
    display(preview.current);
    if(pending.current.length===1)void save();
  }
  return {settings,saving,error,toggle,accept,version};
}
