"use client";
import {useEffect,useRef,useState} from "react";
import {Check,Copy} from "lucide-react";

export default function CopySongName({title}:{title:string}){
 const [status,setStatus]=useState<"idle"|"copied"|"failed">("idle");
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 async function copy(){
  if(timer.current)clearTimeout(timer.current);
  try{await navigator.clipboard.writeText(title);setStatus("copied")}
  catch{setStatus("failed")}
  timer.current=setTimeout(()=>setStatus("idle"),2500);
 }
 return <button type="button" className="copy-request-title" title={status==="failed"?"Clipboard unavailable — select the song title and copy manually":"Copy song name"} aria-label={`Copy song name: ${title}`} onClick={copy}>
  {status==="copied"?<Check size={15} aria-hidden="true"/>:<Copy size={15} aria-hidden="true"/>}
  <span role="status">{status==="copied"?"Copied":status==="failed"?"Copy failed":"Copy"}</span>
 </button>
}
