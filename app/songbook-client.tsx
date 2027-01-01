"use client";
import {startPolling,fetchWithTimeout} from "../lib/adaptive-poll";
import BackupControls from "./backup-controls";
import CopySongName from "./copy-song-name";
import Modal from "./modal";
import {requestAvailability} from "../lib/request-availability";
import TellRequest from "./tell-request";
import type {ConnectionStatus} from "../lib/connection-status";
import { useRequestAlert } from "./use-request-alert";
import "./owner-dashboard.css";
import SongbookBrand from "./songbook-brand";
import OwnerRewards from "./owner-rewards";
import OwnerGigAnnouncements from "./owner-gig-announcements";
import OwnerAppearance from "./owner-appearance";
import { pendingRequestTimes } from "../lib/request-times";
import { createRequestRefresh } from "../lib/request-refresh";
import MidiBardSync from "./midibard-sync";
import OwnerFeedback from "./owner-feedback";
import SongTimings from "./song-timings";
import PlaybackProgress from "./playback-progress";
import OwnerPlayingLocation from "./owner-playing-location";
import {formatDuration,parseDuration} from "../lib/durations";
import type {ShowBudget} from "../lib/show-budget";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Mic, RefreshCw, RotateCcw, Volume2, Globe, Inbox, Ticket, ArrowDown, ArrowUp, ArrowUpDown, Clock3, ChevronLeft, ChevronRight, Disc3, Keyboard, ListMusic, LockKeyhole, MessageCirclePlus, MessageSquare, Search, Settings2, Star, UnlockKeyhole, X } from "lucide-react";
import { compare, findSongs, normalize, setNames, type Song, type SortField } from "../lib/songs";

import {isOn,useMusicSections} from "./use-music-sections";
import { musicSections, sectionEnabled, type HolidaySettings } from "../lib/holiday-types";
type QueueRequest = {source?:"tell"|"listener";id:string;songId:string;createdAt:number;requesterName?:string|null;song?:Song};
const colors: Record<string, string> = { Anime: "sky", Disney: "gold", "Final Fantasy": "violet", Game: "teal", Movies: "blue", "Rock/Metal": "sand", "Pop/Soft Rock": "violet", Country: "gold", Halloween: "violet", Christmas: "teal" };
const favoriteKey = "songbook-updated-songbook-favorites-v1";
function SetTag({ name }: { name: string }) { return <span className={`set-tag ${colors[name]}`}><span />{name}</span>; }

function RequestStamp({times}: {times: number[]}) {
  if (!times.length) return null;
  const first = new Date(times[0]);
  return <span className="request-stamp" title={times.map(time => new Date(time).toLocaleString()).join(" · ")}><Clock3 size={14} aria-hidden="true" /><span>Requested at <time dateTime={first.toISOString()}>{first.toLocaleTimeString([], {hour:"numeric",minute:"2-digit",second:"2-digit"})}</time>{times.length > 1 && <span> · {times.length} waiting</span>}</span></span>;
}

export default function Home({passportOwnerUrl=null}:{passportOwnerUrl?:string|null}) {
  const requestAlert = useRequestAlert();
  const [ownerView,setOwnerView]=useState<"live"|"songs"|"setup"|"comments">("live");
  const toolsRef=useRef<HTMLElement>(null);
  function openTools(view:"songs"|"setup"|"comments"){setOwnerView(view);}
  function closeTools(){setOwnerView("live");setBrowseAll(false);}
  const [queueVisible,setQueueVisible]=useState(true);
  function toggleTools(view:"songs"|"setup"|"comments"){
    if(ownerView===view){closeTools();return;}
    openTools(view);
    requestAnimationFrame(()=>{
      if(view==="songs")searchRef.current?.focus();
      else toolsRef.current?.scrollIntoView({block:"nearest"});
    });
  }
  function toggleRequestPanel(){
    if(ownerView!=="live"){closeTools();setQueueVisible(true);}
    else if(queueVisible){setQueueVisible(false);return;}
    else setQueueVisible(true);
    requestAnimationFrame(()=>document.getElementById("request-queue")?.scrollIntoView({block:"nearest"}));
  }
  const [feedbackCount,setFeedbackCount]=useState(0);
  const [connectionStatus,setConnectionStatus]=useState<ConnectionStatus|null>(null),[connectionStale,setConnectionStale]=useState(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const [requestCounts, setRequestCounts] = useState<Record<string,number>>({});
  const [queue,setQueue]=useState<QueueRequest[]>([]);
  const [tellOpen,setTellOpen]=useState(false);
  const [addedTell,setAddedTell]=useState<{id:string; title:string}|null>(null);
  const addedPosition=addedTell?queue.findIndex(entry=>entry.id===addedTell.id)+1:0;
  useEffect(()=>{
    if(!addedTell)return;
    const timer=setTimeout(()=>setAddedTell(null),7000);
    return ()=>clearTimeout(timer);
  },[addedTell]);
  function tellAdded(id:string,title:string){
    setTellOpen(false);
    setAddedTell({id,title});
    catalogRefresh.invalidate();
    void refreshCatalog();
  }
  const [requestsOpen,setRequestsOpen]=useState<boolean|null>(null);
  const music=useMusicSections();
  const holidayState=music.settings;
  const [disabledSongs,setDisabledSongs]=useState<string[]>([]);
  async function toggleSong(song:Song){
    if(!holidayState||!beginQueueChange())return;let updated=false;setHolidayError("");
    try{const r=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-song-availability",songId:song.id,enabled:disabledSongs.includes(song.id)})});const data=await r.json() as {disabledSongs:string[];error?:string};if(!r.ok)throw new Error(data.error||"Could not save song availability.");setDisabledSongs(data.disabledSongs);updated=true;}catch(e){setHolidayError(e instanceof Error?e.message:"Could not save song availability.");}finally{endQueueChange(updated);}
  }
  const [holidayError,setHolidayError]=useState("");
  const listenerSongs=useMemo(()=>{
    if(!holidayState)return [];
    const hidden=new Set(disabledSongs);
    return songs.filter(song=>sectionEnabled(song,holidayState)&&!hidden.has(song.id));
  },[songs,holidayState,disabledSongs]);
  const [requestGateBusy,setRequestGateBusy]=useState(false);
  const [includeRequesterNames,setIncludeRequesterNames]=useState<boolean|null>(null);
  const [nameSettingBusy,setNameSettingBusy]=useState(false);
  const [showBudget,setShowBudget]=useState<ShowBudget|null>(null);
  const [statuses,setStatuses]=useState<Record<string,{requested:boolean;played:boolean;playing?:boolean;positionSeconds?:number;durationSeconds?:number}>>({});
  const [resetShow,setResetShow]=useState(false);
  const [confirmTotalsReset,setConfirmTotalsReset]=useState(false),[totalsResetError,setTotalsResetError]=useState("");
  const totalsResetOperation=useRef("");
  const [queueBusy,setQueueBusy]=useState(false);
  const mutationBusy=useRef(false);
  const ownerCatalogRevision=useRef('');
  const catalogRefresh=useRef(createRequestRefresh()).current;
  const [confirmPlayed,setConfirmPlayed]=useState<{entry:QueueRequest}|{song:Song}|null>(null);
  const [queueError,setQueueError]=useState("");
  const [lastPlayed,setLastPlayed]=useState<QueueRequest|null>(null);
  const [queueLoaded,setQueueLoaded]=useState(false);
  const [queueUpdated,setQueueUpdated]=useState("");
  const [totalRequests,setTotalRequests]=useState(0);
  // One ID per new-song editor, including retries after a lost response.
  const [editor, setEditor] = useState<(Partial<Song>&{creationId?:string}) | null>(null);
  const [confirmRemoval,setConfirmRemoval]=useState<Song|null>(null);
  const [durationInput,setDurationInput]=useState("");
  useEffect(()=>{setDurationInput(editor?.durationSeconds?formatDuration(editor.durationSeconds):"");},[editor?.id,!!editor]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function refreshCatalog() {
    if (mutationBusy.current) return;
    let ok=true;
    const musicVersion=music.version.current;
    await catalogRefresh.run(async signal => {
      const response=await fetchWithTimeout("/api/manage?mode=live&revision="+ownerCatalogRevision.current,{cache:"no-store",signal});
      if(response.status===401||response.status===403){
        setSongs([]);setQueue([]);setQueueLoaded(false);setEditor(null);setTellOpen(false);
        location.replace("/");
        throw new Error("Owner sign-in expired.");
      }
      if(!response.ok) throw new Error("Could not load your songs and requests.");
      const result=await response.json() as {catalogRevision:string;connectionStatus:ConnectionStatus|null;holidays:HolidaySettings;disabledSongs:string[];songs?:Song[];counts:{songId:string;total:number}[];totalRequests:number;queue:QueueRequest[];statuses:Record<string,{requested:boolean;played:boolean;playing?:boolean}>;requestsOpen:boolean;includeRequesterNames:boolean;showBudget:ShowBudget};
      if(typeof result?.catalogRevision!=="string"||!Array.isArray(result.queue)||!Array.isArray(result.counts)||
          !result.statuses||!result.showBudget||typeof result.requestsOpen!=="boolean"||
          !musicSections.every(name=>typeof result.holidays?.[name]==="boolean")||
          (result.catalogRevision!==ownerCatalogRevision.current&&!Array.isArray(result.songs))){
        throw new Error("Incomplete update. Keeping the last saved song list.");
      }
      return result;
    }, data => {
      ownerCatalogRevision.current=data.catalogRevision;
      setConnectionStatus(data.connectionStatus);setConnectionStale(false);
      requestAlert.observe(data.queue.filter(entry=>entry.source!=="tell").map(entry=>entry.id));
      music.accept(data.holidays,musicVersion);setDisabledSongs(data.disabledSongs??[]);setShowBudget(data.showBudget);
      setIncludeRequesterNames(data.includeRequesterNames);setRequestsOpen(data.requestsOpen);setStatuses(data.statuses);setQueue(data.queue);setQueueLoaded(true);setQueueUpdated(new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit",second:"2-digit"}));setQueueError("");if(data.songs)setSongs(data.songs);setTotalRequests(data.totalRequests);setRequestCounts(Object.fromEntries(data.counts.map(r=>[r.songId,r.total])));
    }, error => {ok=false;setConnectionStale(true);setQueueError(error instanceof Error?error.message:"Unable to load requests.");});
    return ok;
  }
  useEffect(()=>{
    const stop=startPolling(refreshCatalog,{background:true});
    return ()=>{stop();catalogRefresh.invalidate();};
  },[]);
  function beginQueueChange() {
    if(mutationBusy.current)return false;
    mutationBusy.current=true;setQueueBusy(true);setQueueError("");catalogRefresh.invalidate();
    return true;
  }
  function endQueueChange(updated:boolean) {
    mutationBusy.current=false;setQueueBusy(false);if(updated)void refreshCatalog();
  }
  function needsPlayedConfirmation() {
    return window.matchMedia("(max-width: 1100px), (any-pointer: coarse)").matches;
  }
  function choosePlayed(target:{entry:QueueRequest}|{song:Song}) {
    if(mutationBusy.current)return;
    if(needsPlayedConfirmation())setConfirmPlayed(target);
    else if("entry" in target)void finishRequest(target.entry);
    else void markSongPlayed(target.song);
  }
  async function toggleRequests() {
    if(requestsOpen===null||requestGateBusy||!beginQueueChange())return;
    setRequestGateBusy(true);let updated=false;
    try {
      const r=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-requests-open",open:!requestsOpen})});
      const data=await r.json() as {requestsOpen:boolean;error?:string};
      if(!r.ok)throw new Error(data.error||"Could not change request availability. Please try again.");
      setRequestsOpen(data.requestsOpen);updated=true;
    } catch(error){setQueueError(error instanceof Error?error.message:"Unable to change request availability.");}
    finally{setRequestGateBusy(false);endQueueChange(updated);}
  }
  async function toggleRequesterNames() {
    if(includeRequesterNames===null||nameSettingBusy||!beginQueueChange())return;
    setNameSettingBusy(true);let updated=false;
    try {
      const response=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-say-requester-names",includeNames:!includeRequesterNames})});
      const data=await response.json() as {includeRequesterNames:boolean;error?:string};
      if(!response.ok)throw new Error(data.error||"Could not save the announcement setting. Please try again.");
      setIncludeRequesterNames(data.includeRequesterNames);updated=true;
    } catch(error){setQueueError(error instanceof Error?error.message:"Could not save the announcement setting.");}
    finally{setNameSettingBusy(false);endQueueChange(updated);}
  }
  async function markSongPlayed(song:Song){
    if(!beginQueueChange())return;
    let updated=false;
    try{const r=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"mark-song-played",songId:song.id})});if(!r.ok)throw new Error("Could not mark song played. Please try again.");setConfirmPlayed(null);updated=true;}
    catch(e){setQueueError(e instanceof Error?e.message:"Unable to mark played");}finally{endQueueChange(updated);}
  }
  async function toggleHourLimit(){
    if(!showBudget||!beginQueueChange())return;let updated=false;
    try{const r=await fetchWithTimeout('/api/manage',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'set-hour-limit',enabled:!showBudget.enabled})});if(!r.ok)throw new Error('Could not update the one-hour limit.');setShowBudget({...showBudget,enabled:!showBudget.enabled});updated=true;}catch(e){setQueueError(e instanceof Error?e.message:'Unable to change limit.');}finally{endQueueChange(updated);}
  }
  async function updateShowBuffer(minutes:number){
    if(!showBudget||!beginQueueChange())return;
    let updated=false;
    try{
      const reply=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"set-show-buffer",minutes})});
      if(!reply.ok)throw Error();
      const data=await reply.json() as {showBudget:ShowBudget};
      if(data.showBudget?.bufferMinutes!==minutes)throw Error();
      setShowBudget(data.showBudget);
      updated=true;
    }catch{setQueueError("Could not confirm the time for bows and cheers. Refresh to check it.");}
    finally{endQueueChange(updated);}
  }
  async function startNewShow(){
    if(!beginQueueChange())return;
    let updated=false;
    try{const r=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"reset-show"})});if(!r.ok)throw new Error("Could not reset the show. Please try again.");setLastPlayed(null);setQueue([]);setResetShow(false);setMessage("New show started. Listener labels and request list are clear; lifetime totals are saved.");updated=true;}
    catch(e){setQueueError(e instanceof Error?e.message:"Unable to reset show");}finally{endQueueChange(updated);}
  }
  async function resetAllRequestTotals(){
    if(!confirmTotalsReset||!totalsResetOperation.current||!beginQueueChange())return;
    setTotalsResetError("");let updated=false;
    try{const response=await fetchWithTimeout('/api/manage',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset-request-totals',confirmed:true,operationId:totalsResetOperation.current})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||'Could not reset request totals. Please try again.');setConfirmTotalsReset(false);setMessage('All song request totals have been reset to zero.');updated=true;}
    catch(e){setTotalsResetError(e instanceof Error?e.message:'Unable to reset request totals.');}finally{endQueueChange(updated);}
  }
  async function finishRequest(entry:QueueRequest,undo=false) {
    if(!beginQueueChange())return;
    let updated=false;
    try {const response=await fetchWithTimeout("/api/manage",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:entry.id,undo})});const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"Could not update request");setQueue(previous=>undo?[...previous,entry].sort((a,b)=>a.createdAt-b.createdAt):previous.filter(r=>r.id!==entry.id));setLastPlayed(undo?null:entry);setConfirmPlayed(null);updated=true;}
    catch(error){setQueueError(error instanceof Error?error.message:"Could not update request");}finally{endQueueChange(updated);}
  }
  async function saveSong(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(saving||confirmRemoval)return;const durationSeconds=parseDuration(durationInput);if(durationSeconds===undefined){setMessage('Enter the song length as minutes:seconds, such as 3:45.');return;}setSaving(true);setMessage("");
    try {const response=await fetchWithTimeout("/api/manage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...editor,durationSeconds})});const data=await response.json() as {ok?:boolean;error?:string};if(!response.ok||data.ok!==true)throw new Error(data.error||"Could not confirm the song save. Check the library before retrying.");catalogRefresh.invalidate();await refreshCatalog();setEditor(null);setMessage("Song saved. Listener availability follows your music settings and show limit.");}
    catch(error){setMessage(error instanceof Error?error.message:"Unable to save song.");}finally{setSaving(false);}
  }
  async function removeSong() {
    if(!confirmRemoval||saving||!beginQueueChange())return;
    const song=confirmRemoval;setSaving(true);setMessage("");let updated=false;
    try {
      const response=await fetchWithTimeout('/api/manage',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:song.id,confirmed:true})});
      const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||'Could not remove song. Please try again.');
      setSongs(previous=>previous.filter(s=>s.id!==song.id));setQueue(previous=>previous.filter(r=>r.songId!==song.id));setFavorites(previous=>previous.filter(id=>id!==song.id));
      if(currentId===song.id)setCurrentId(null);if(lastPlayed?.songId===song.id)setLastPlayed(null);
      setConfirmRemoval(null);setEditor(null);setMessage(`“${song.title}” removed from your songbook and listener catalog.`);updated=true;
    }catch(error){setMessage(error instanceof Error?error.message:'Unable to remove song.');}finally{setSaving(false);endQueueChange(updated);}
  }

  const [query, setQuery] = useState("");
  const [libraryPage,setLibraryPage]=useState(1);
  const [browseAll,setBrowseAll]=useState(false);
  const [requestPage,setRequestPage]=useState(1);
  const [set, setSet] = useState("All");
  const [artist, setArtist] = useState("All");
  const [showFilter, setShowFilter] = useState("all");
  const [sort, setSort] = useState<SortField>("title");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const helpRef = useRef<HTMLDialogElement>(null);
  const artists = useMemo(() => [...new Set(songs.map(song => song.artist))].sort(compare), [songs]);
  const visible = useMemo(() => findSongs({ query, set, artist, sort, direction, favoritesOnly, favorites }, songs).filter(song => showFilter === "all" || (queueLoaded && (showFilter === "played" ? !!statuses[song.id]?.played : !statuses[song.id]?.played))), [query, set, artist, sort, direction, favoritesOnly, favorites, songs, showFilter, statuses, queueLoaded]);
  // Keep only one page of the library in the DOM. The first pending request stays visible on every request page.
  const libraryPageCount=Math.max(1,Math.ceil(visible.length/15));
  const actualLibraryPage=Math.min(libraryPage,libraryPageCount);
  const pageSongs=visible.slice((actualLibraryPage-1)*15,actualLibraryPage*15);
  const requestPageCount=Math.max(1,Math.ceil(Math.max(0,queue.length-1)/6));
  const actualRequestPage=Math.min(requestPage,requestPageCount);
  const remainingRequests=queue.slice(1+(actualRequestPage-1)*6,1+actualRequestPage*6);
  useEffect(()=>{setLibraryPage(1);},[query,set,artist,sort,direction,favoritesOnly,showFilter]);
  const ownerHasFit=useMemo(()=>{
    if(!showBudget?.enabled)return true;
    const reserved=new Set(showBudget.pendingKeys);
    return listenerSongs.some(song=>{
      if(!song.durationSeconds)return false;
      const key=normalize(song.title.trim()+"|"+song.artist.trim());
      const seconds=showBudget.pendingSeconds?.[key]??(!showBudget.pendingSeconds&&reserved.has(key)?song.durationSeconds:0);
      return song.durationSeconds<=showBudget.remainingSeconds+seconds;
    });
  },[listenerSongs,showBudget]);
  const availability=requestAvailability(requestsOpen,showBudget,connectionStale,holidayState?listenerSongs.length:undefined,ownerHasFit);
  const nowPlaying=connectionStale?undefined:songs.find(song=>statuses[song.id]?.playing);
  const popular=useMemo(()=>{
    const unique=new Map<string,{song:Song;count:number}>();
    for(const song of songs){
      const key=normalize(song.title.trim()+"|"+song.artist.trim());
      const count=requestCounts[song.id]||0;
      if(count>(unique.get(key)?.count||0))unique.set(key,{song,count});
    }
    return [...unique.values()].sort((a,b)=>b.count-a.count||compare(a.song.title,b.song.title)).slice(0,5);
  },[songs,requestCounts]);
  const requestTimes = useMemo(() => pendingRequestTimes(songs, queue), [songs, queue]);
  const current = songs.find(song => song.id === currentId);
  const currentIndex = visible.findIndex(song => song.id === currentId);
  const filtered = !!query.trim() || set !== "All" || artist !== "All" || favoritesOnly || showFilter !== "all";
  const showLibraryResults = filtered || browseAll;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteKey) || "[]");
      if (Array.isArray(saved)) setFavorites(saved.filter(id => typeof id === "string"));
    } catch { setStorageWarning(true); }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(favoriteKey, JSON.stringify(favorites)); }
    catch { setStorageWarning(true); }
  }, [favorites, loaded]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
      if (event.metaKey || event.ctrlKey || event.altKey || helpRef.current?.open || target.closest("dialog")) return;
      if (event.key === "/" && !typing) { event.preventDefault(); openTools("songs"); requestAnimationFrame(()=>searchRef.current?.focus()); }
      if (event.key === "Escape") { setQuery(""); searchRef.current?.blur(); }
      if (!typing && currentIndex >= 0 && event.key === "ArrowRight" && currentIndex < visible.length - 1) { event.preventDefault(); setCurrentId(visible[currentIndex + 1].id); }
      if (!typing && currentIndex > 0 && event.key === "ArrowLeft") { event.preventDefault(); setCurrentId(visible[currentIndex - 1].id); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentIndex, visible]);
  function reset() { setBrowseAll(false); setQuery(""); setSet("All"); setArtist("All"); setFavoritesOnly(false); setShowFilter("all"); }
  function toggleFavorite(song: Song) { setFavorites(previous => previous.includes(song.id) ? previous.filter(id => id !== song.id) : [...previous, song.id]); }
  function columnSort(field: SortField) { if (sort === field) setDirection(value => value === "asc" ? "desc" : "asc"); else { setSort(field); setDirection("asc"); } }
  function sortIcon(field: SortField) { return sort === field ? direction === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : <ArrowUpDown size={13} />; }

  function renderRequest(entry:QueueRequest,index:number){return <li key={entry.id} className={index===0?"next-request":undefined}><span className="queue-position">{index+1}</span><div className="queue-song"><div className="queue-title-row"><button onClick={()=>setCurrentId(entry.songId)}>{entry.song?.title||"Song request"}</button>{entry.song?.title&&<CopySongName title={entry.song.title}/>}</div><p>{entry.song?.artist}{entry.song?.durationSeconds&&<> · {formatDuration(entry.song.durationSeconds)}</>}</p>{entry.requesterName&&<p className="queue-requester">Requested by <strong>{entry.requesterName}</strong></p>}<p className="queue-request-time">{entry.source==="tell"&&<span className="tell-badge">/tell</span>}<Clock3 size={14} aria-hidden="true" />Requested at <time dateTime={new Date(entry.createdAt).toISOString()} title={new Date(entry.createdAt).toLocaleString()}>{new Date(entry.createdAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit",second:"2-digit"})}</time></p></div><button className="primary-button" disabled={queueBusy} aria-label={`Mark ${entry.song?.title||"request"} played and clear from request list`} onClick={()=>choosePlayed({entry})}>✓ Played</button></li>;}

  return <div className={`songbook owner-dashboard ${current ? "has-current" : ""}`}>
    <button className="skip-link" onClick={()=>{openTools("songs");requestAnimationFrame(()=>searchRef.current?.focus());}}>Skip to songs</button>
    <div className="main-shell">
      <header className="topbar owner-topbar"><div className="owner-brand"><SongbookBrand/></div><div className="topbar-actions"><button className="edit-button" type="button" aria-expanded={queueVisible} aria-controls="request-queue" onClick={toggleRequestPanel}><Inbox size={16}/> Requests{queue.length>0&&<b aria-label={`${queue.length} waiting`}>{queue.length}</b>}</button><button className="edit-button" type="button" aria-expanded={ownerView==="songs"} aria-controls="owner-panel-songs" onClick={()=>toggleTools("songs")}><ListMusic size={16}/> Songs</button><button className="edit-button" type="button" aria-expanded={ownerView==="setup"} aria-controls="owner-panel-setup" onClick={()=>toggleTools("setup")}><Settings2 size={16}/> Maintenance</button><button className="edit-button" type="button" aria-expanded={ownerView==="comments"} aria-controls="owner-panel-comments" onClick={()=>toggleTools("comments")}><MessageSquare size={16}/> Comments{feedbackCount>0&&<b>{feedbackCount}</b>}</button>{passportOwnerUrl&&<a className="request-link owner-passport-link" href={passportOwnerUrl} target="_blank" rel="noopener noreferrer"><Ticket size={16} aria-hidden="true"/> Concert Passport</a>}<a className="request-link" href="/requests" target="_blank" rel="noreferrer"><Globe size={17} aria-hidden="true"/> Listener page</a></div></header>
      <main id="owner-workspace">
        <h1 className="sr-only">Owner songbook</h1>
        {queueError&&<p className="feedback" role="alert">{queueError} <button onClick={refreshCatalog}>Try again</button></p>}
        {message&&!editor&&<p className="feedback" role="status">{message}</p>}
        <div className="owner-live-grid">
        <section className="owner-compact-card owner-now-strip"><h2>Now playing</h2><div className="owner-now-track"><p className="owner-playing-title" role="status">{connectionStale?"Playback status unavailable":!queueLoaded?"Checking…":nowPlaying?nowPlaying.title:connectionStatus?.state!=="working"?"Waiting for playback connection":"No matched song playing"}</p>{nowPlaying&&<p className="owner-secondary">{nowPlaying.artist}</p>}{nowPlaying&&<PlaybackProgress status={statuses[nowPlaying.id]}/>}</div><MidiBardSync songs={songs} onChange={refreshCatalog} connectionStatus={connectionStatus} connectionStale={connectionStale}/></section>
        <aside className="owner-live-side" aria-label="Show controls">


          <section className="owner-compact-card owner-show-card"><details className="owner-show-options"><summary>Show controls</summary>
            <div className="compact-set-controls" role="group" aria-label="Music set availability">
              {musicSections.map(name=>{
                const on=holidayState?isOn(holidayState,name):false;
                return <button type="button" className="edit-button" role="switch" aria-checked={on}
                  disabled={!holidayState} key={name} onClick={()=>music.toggle(name)}>{name}: {holidayState?on?"On":"Off":"…"}</button>;
              })}
              <button type="button" className="edit-button" disabled={!holidayState||music.allRegularOn}
                onClick={music.showAllRegular}>All regular music</button>
            </div>
            {holidayState&&<div className="music-preview">
              <span role="status">{music.saving?"Saving…":listenerSongs.length+" of "+songs.length+" songs on listener page"}</span>
              <a href="/requests" target="_blank" rel="noreferrer">Preview ↗</a>
              {!holidayState["Normal music"]&&<small>{music.hasSavedMix
                ?"Turn on Normal music to restore your mix."
                :"No regular genres selected. Turn on Normal music to show all regular genres."} Choose a genre to show just that one. Holidays are separate.</small>}
            </div>}
            {music.error&&<p role="alert">{music.error}</p>}
            {holidayError&&<p role="alert">{holidayError}</p>}
            <div className="queue-show-controls" role="group" aria-label="Show controls">
            <button type="button" className="edit-button" role="switch" aria-label="Limit show to one hour" aria-checked={showBudget?.enabled===true} disabled={!showBudget||queueBusy} onClick={toggleHourLimit}><Clock3 size={14}/>1-hour limit: {showBudget?.enabled?"On":"Off"}</button>
            <button type="button" className="edit-button" role="switch" aria-label="Include requester names in say announcements" aria-checked={includeRequesterNames===true} disabled={includeRequesterNames===null||nameSettingBusy||queueBusy} onClick={toggleRequesterNames}><Mic size={17} aria-hidden="true"/> Names in /s: {nameSettingBusy?"Saving…":includeRequesterNames===null?"Loading…":includeRequesterNames?"On":"Off"}</button>
            <button type="button" className="edit-button" disabled={queueBusy} onClick={()=>setResetShow(true)}><RotateCcw size={17} aria-hidden="true"/> Clear show…</button>
          </div>
          {showBudget&&<SongTimings known={showBudget.knownSongs} total={songs.length} onChange={refreshCatalog}/>}
          {showBudget?.enabled&&<div className="show-time-summary">
            <label className="show-buffer">Bows &amp; cheers
              <select aria-label="Bows &amp; cheers" value={showBudget.bufferMinutes??0} disabled={queueBusy||connectionStale||showBudget.bufferMinutes==null}
                onChange={e=>updateShowBuffer(Number(e.target.value))}>
                {Array.from({length:11},(_,n)=><option key={n} value={n}>{n} min</option>)}
              </select>
            </label>
            <div role="status">
              <p><strong>{formatDuration(showBudget.totalSeconds)} / {formatDuration(showBudget.limitSeconds??3600)}</strong> of music</p>
              <p>{formatDuration(showBudget.playedSeconds)} played + {formatDuration(showBudget.queuedSeconds)} waiting · {formatDuration(showBudget.remainingSeconds)} free</p>
              {!!(showBudget.unknownPlayed||showBudget.unknownQueued)&&<p>Requests paused. {showBudget.unknownPlayed} played and {showBudget.unknownQueued} waiting songs need a length or a MidiBard match.</p>}
              {showBudget.remainingSeconds===0&&<p>{showBudget.totalSeconds>(showBudget.limitSeconds??3600)?"Over the music limit by "+formatDuration(showBudget.totalSeconds-(showBudget.limitSeconds??3600))+".":"Music limit reached."} New requests are blocked. Your queue is saved.</p>}
            </div>
            <small>Uses saved song lengths, including music played before you turned this on.</small>
          </div>}
<details className="owner-compact-disclosure"><summary>Sound alerts · {requestAlert.enabled?"On":"Waiting"}</summary>          <div className="queue-show-controls" role="group" aria-label="Request sound alerts">
            <span className="edit-button" role="status"><Bell size={17} aria-hidden="true"/>{requestAlert.enabled?"Sound: On":"Sound: Waiting for browser"}</span>
            <button type="button" className="edit-button" onClick={requestAlert.test}><Volume2 size={16} aria-hidden="true"/> Test sound</button>
            <label>Alert volume <input type="range" aria-label="Request alert volume" min="0.1" max="1" step="0.05" value={requestAlert.volume} onChange={event=>requestAlert.changeVolume(Number(event.target.value))}/></label>
          </div>
          {requestAlert.error&&<p role="alert">{requestAlert.error}</p>}
</details><OwnerPlayingLocation/></details></section>
          <section className="owner-compact-card owner-statistics"><details><summary className="owner-stat-summary"><strong>Request statistics</strong><span>{queueLoaded?totalRequests:"—"} lifetime · {songs.length} songs</span></summary><h3 className="owner-next-label">Most requested</h3>{popular.length?<ol>{popular.map(({song,count})=><li key={song.id}><button type="button" onClick={()=>{setQuery(song.title);setSet("All");setArtist("All");setFavoritesOnly(false);setShowFilter("all");setLibraryPage(1);openTools("songs");requestAnimationFrame(()=>searchRef.current?.focus());}}>{song.title}<small>{song.artist}</small></button><strong>{count}</strong></li>)}</ol>:<p className="owner-secondary">{queueLoaded?"No requests recorded yet.":"Loading totals…"}</p>}<button className="edit-button" type="button" onClick={()=>{openTools("songs");requestAnimationFrame(()=>searchRef.current?.focus());}}>Browse songs</button></details></section>
        </aside>
        <section id="request-queue" hidden={!queueVisible} className={`request-queue ${queue.length?"has-requests":"empty-requests"}`} aria-labelledby="queue-title">
          <div className="queue-heading"><div><h2 id="queue-title"><Inbox size={23} aria-hidden="true"/> Requests <span>{queue.length}</span></h2><p>{queue.length?(queueUpdated?`Updated ${queueUpdated}`:"Oldest first"):queueLoaded?"No requests waiting":"Loading requests…"}</p></div><div className="queue-actions">
            <button className="edit-button tell-add" type="button" aria-haspopup="dialog"
              disabled={!queueLoaded||!holidayState||!showBudget||requestsOpen===null||includeRequesterNames===null||queueBusy||music.saving}
              onClick={()=>{setAddedTell(null);setTellOpen(true);}}>
              <MessageCirclePlus size={15} aria-hidden="true"/> Add /tell
            </button>
            <div className="owner-request-controls" role="group" aria-label="Request settings">
          <div className={`request-gate ${availability.accepting?"is-open":"is-closed"}`} title="Open or close incoming song requests. Waiting requests stay in your list.">
            <div role="status" aria-live="polite"><strong>{!availability.accepting?<LockKeyhole size={15} aria-hidden="true"/>:<UnlockKeyhole size={15} aria-hidden="true"/>}{availability.label}</strong></div>
            <button className="request-gate-button" aria-label={requestsOpen===false?"Reopen requests":"Close requests"} disabled={requestsOpen===null||requestGateBusy||queueBusy} onClick={toggleRequests}>{requestsOpen===false?<UnlockKeyhole size={14}/>:<LockKeyhole size={14}/>}<span>{requestGateBusy?"Saving…":requestsOpen===false?"Reopen":"Close"}</span></button>
          </div>

          </div><button className="edit-button" onClick={refreshCatalog}><RefreshCw size={16} aria-hidden="true"/> Refresh</button></div></div>
          <p className="sr-only" role="status" aria-live="polite">{queueLoaded?`${queue.length} requests waiting`:"Loading requests"}</p>
          {addedTell&&<p className="tell-confirm" role="status">Added “{addedTell.title}” {addedPosition?`at #${addedPosition} in the queue`:"to the queue"}.</p>}
          {lastPlayed&&<div className="queue-undo" role="status">Cleared “{lastPlayed.song?.title||"Song request"}” as played. <button disabled={queueBusy} onClick={()=>finishRequest(lastPlayed,true)}>Undo</button></div>}
                    {queue.length>0?<><h3 className="owner-next-label">Up next · oldest request</h3><ol className="queue-list first-request" aria-label="Next request">{renderRequest(queue[0],0)}</ol>{remainingRequests.length>0&&<ol className="queue-list remaining-requests" start={2+(actualRequestPage-1)*6}>{remainingRequests.map((entry,index)=>renderRequest(entry,1+(actualRequestPage-1)*6+index))}</ol>}{requestPageCount>1&&<div className="owner-page-controls" aria-label="Request pages"><button className="edit-button" disabled={actualRequestPage===1} onClick={()=>setRequestPage(actualRequestPage-1)}>Previous</button><span>More requests · {actualRequestPage} / {requestPageCount}</span><button className="edit-button" disabled={actualRequestPage===requestPageCount} onClick={()=>setRequestPage(actualRequestPage+1)}>Next</button></div>}</>:null}
        </section>
        </div>
        <section ref={toolsRef} className={`owner-tools-popover tools-${ownerView} ${ownerView==="songs"&&showLibraryResults?"has-library-results":""}`} aria-label="Owner tools" hidden={ownerView==="live"}>
          <div className="owner-tools-title"><strong>{ownerView==="songs"?"Find a song":ownerView==="setup"?"Maintenance":"Comments"}</strong><button className="edit-button" type="button" onClick={()=>{closeTools();document.getElementById("owner-workspace")?.scrollIntoView({block:"start"});}}><X size={15} aria-hidden="true"/> Close</button></div>
        <section id="owner-panel-setup" className="owner-panel owner-settings" aria-label="Show settings" hidden={ownerView!=="setup"}>
          <OwnerAppearance/><OwnerGigAnnouncements/>
          <OwnerRewards/><BackupControls/><details className="owner-maintenance"><summary>Request totals <span>{queueLoaded?totalRequests:"—"} lifetime</span></summary><div><p>Reset lifetime request counts for every song. You’ll review a confirmation before anything changes.</p><button type="button" className="edit-button" disabled={queueBusy||!queueLoaded} onClick={()=>{totalsResetOperation.current=crypto.randomUUID();setTotalsResetError("");setConfirmTotalsReset(true);}}>Reset request totals</button><p className="owner-muted">Your private lifetime request total: <strong>{totalRequests}</strong></p></div></details>
        </section>
        <section id="owner-panel-comments" className="owner-panel" aria-label="Listener comments" hidden={ownerView!=="comments"}><OwnerFeedback onCountChange={setFeedbackCount}/></section>
        <section id="owner-panel-songs" className="owner-panel" aria-label="Song library" hidden={ownerView!=="songs"}>
        <section id="song-library" className="library-section" aria-labelledby="library-title">
          <div className="library-heading"><h2 id="library-title">{songs.length.toLocaleString()} songs</h2><button className="edit-button" onClick={()=>{setMessage("");setEditor({creationId:crypto.randomUUID(),title:"",artist:"",set:"Pop/Soft Rock",note:""});}}>Add song</button></div>
          <div className="search-filter-panel"><div className="search-field"><Search size={20} /><label htmlFor="song-search" className="sr-only">Search songs</label><input ref={searchRef} id="song-search" type="search" placeholder="Search title, artist, or set…" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" />{query ? <button onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label="Clear search"><X size={16} /></button> : <kbd>/</kbd>}</div><details className="owner-library-filters"><summary>Filters &amp; sorting{filtered&&<span>Filters active</span>}</summary><div className="filter-controls"><label><span>Set</span><select aria-label="Filter by set" value={set} onChange={event => setSet(event.target.value)}><option value="All">All sets</option>{setNames.map(name => <option key={name}>{name}</option>)}</select></label><label className="artist-filter"><span>Artist / source</span><select aria-label="Filter by artist or source" value={artist} onChange={event => setArtist(event.target.value)}><option value="All">All artists & sources</option>{artists.map(name => <option key={name}>{name}</option>)}</select></label><label className="show-filter"><span>This show</span><select aria-label="Filter by played status" value={showFilter} onChange={event => setShowFilter(event.target.value)}><option value="all">All songs</option><option value="unplayed">Not played</option><option value="played">Played</option></select></label><label className="sort-filter"><span>Sort by</span><select aria-label="Sort songs" value={`${sort}-${direction}`} onChange={event => { const [field, order] = event.target.value.split("-"); setSort(field as SortField); setDirection(order as "asc" | "desc"); }}><option value="title-asc">Title: A–Z</option><option value="title-desc">Title: Z–A</option><option value="artist-asc">Artist: A–Z</option><option value="artist-desc">Artist: Z–A</option><option value="set-asc">Set: A–Z</option><option value="set-desc">Set: Z–A</option></select></label></div></details></div>
          <div className="result-toolbar"><div className="result-status" role="status" aria-live="polite" aria-atomic="true">{showLibraryResults?<span><strong>{visible.length}</strong> matches</span>:null}{favoritesOnly && <span className="favorite-status"><Star size={12} fill="currentColor" />Favorites</span>}</div><div className="result-actions"><button className={`favorite-filter ${favoritesOnly ? "selected" : ""}`} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}><Star size={14} fill={favoritesOnly ? "currentColor" : "none"} />Favorites</button><button className="clear-filters" onClick={()=>{if(browseAll)reset();else setBrowseAll(true);}}>{browseAll?"Hide catalog":"Browse all"}</button><button className="clear-filters" onClick={reset} disabled={!filtered&&!browseAll}>Clear filters</button></div></div>
          {ownerView==="songs"&&showLibraryResults&&<div className="owner-library-results">
          <div className="song-table-wrap"><table className="song-table" role="table">
            <caption className="sr-only">Songbook song entries. Select a title to focus on a song for performance.</caption>
            <thead role="rowgroup"><tr role="row">
              <th className="number-cell" scope="col" role="columnheader">#</th>
              <th scope="col" role="columnheader" aria-sort={sort === "title" ? direction === "asc" ? "ascending" : "descending" : "none"}><button onClick={() => columnSort("title")}>SONG TITLE{sortIcon("title")}</button></th>
              <th scope="col" role="columnheader" className="artist-heading" aria-sort={sort === "artist" ? direction === "asc" ? "ascending" : "descending" : "none"}><button onClick={() => columnSort("artist")}>ARTIST / SOURCE{sortIcon("artist")}</button></th>
              <th scope="col" role="columnheader" aria-sort={sort === "set" ? direction === "asc" ? "ascending" : "descending" : "none"}><button onClick={() => columnSort("set")}>SET{sortIcon("set")}</button></th>
              <th scope="col" role="columnheader" className="requests-heading">REQUESTS<br /><small>PRIVATE TOTAL</small></th>
              <th scope="col" role="columnheader" className="show-heading">THIS SHOW</th>
              <th scope="col" role="columnheader" className="edit-heading">EDIT</th>
              <th scope="col" role="columnheader" className="favorite-cell"><span className="sr-only">Favorite</span><Star size={14} /></th>
            </tr></thead>
            <tbody role="rowgroup">{pageSongs.map((song, index) => {
              const played = !!statuses[song.id]?.played;
              return <tr key={song.id} role="row" className={[currentId === song.id ? "current-row" : "", queueLoaded && played ? "played-row" : ""].filter(Boolean).join(" ")}>
                <td role="cell" className="number-cell">{currentId === song.id ? <span className="current-dot" /> : String((actualLibraryPage-1)*15+index+1).padStart(2, "0")}</td>
                <td role="cell" className="title-cell"><button className="song-title" onClick={() => setCurrentId(song.id)} aria-label={`Focus ${song.title}`} aria-pressed={currentId === song.id}>{song.title}</button><span className="mobile-artist">{song.artist}</span>{song.durationSeconds&&<small className="owner-song-duration">{formatDuration(song.durationSeconds)}</small>}{song.note && <small className="song-note">{song.note}</small>}<RequestStamp times={requestTimes[song.id] || []} /></td>
                <td role="cell" className="artist-cell">{song.artist}</td>
                <td role="cell" className="set-cell"><SetTag name={song.set} /></td>
                <td role="cell" className="request-total"><span className="mobile-cell-label">Requests · total</span>{requestCounts[song.id] || 0}</td>
                <td role="cell" className="show-cell"><div className="song-play-state">
                  {!queueLoaded ? <span className="show-status unplayed">Loading status…</span> : played ? <><span className="show-status played">✓ Played this show</span>{!!requestTimes[song.id]?.length && <button className="mark-played-button" disabled={queueBusy} aria-label={`Mark ${song.title} played again this show`} onClick={() => choosePlayed({song})}>Mark played again</button>}</> : <><span className="show-status unplayed">Not played</span><button className="mark-played-button" disabled={queueBusy} aria-label={`Mark ${song.title} played this show`} onClick={() => choosePlayed({song})}>Mark played</button></>}
                </div></td>
                <td role="cell" className="edit-cell"><button type="button" className="edit-button" role="switch" aria-label={`Allow requests for ${song.title}`} aria-checked={!disabledSongs.includes(song.id)} disabled={!holidayState||queueBusy} onClick={()=>toggleSong(song)}>{disabledSongs.includes(song.id)?"Song off":holidayState&&!sectionEnabled(song,holidayState)?"Set off · song on":"Song on"}</button><button className="edit-button" aria-label={`Edit ${song.title}`} onClick={() => {setMessage("");setEditor({...song});}}>Edit</button></td>
                <td role="cell" className="favorite-cell"><button className={`star-button ${favorites.includes(song.id) ? "is-starred" : ""}`} aria-label={`${favorites.includes(song.id) ? "Unfavorite" : "Favorite"} ${song.title} (${song.set})`} aria-pressed={favorites.includes(song.id)} onClick={() => toggleFavorite(song)}><Star size={17} fill={favorites.includes(song.id) ? "currentColor" : "none"} /></button></td>
              </tr>;
            })}</tbody>
          </table>
            {visible.length === 0 && <div className="empty-state"><Search size={28} /><h3>{favoritesOnly && !query && artist === "All" && set === "All" && showFilter === "all" ? "Your favorites start here" : "No songs found"}</h3><p>{favoritesOnly && !query && artist === "All" && set === "All" && showFilter === "all" ? "Star a song to keep it close for your next performance." : "Try another title, artist, set, or played status, or clear your filters."}</p><button onClick={()=>{reset();setBrowseAll(true);}}>Browse all songs<ChevronRight size={15} /></button></div>}
          </div>
          <div className="owner-page-controls" aria-label="Song library pages"><button className="edit-button" disabled={actualLibraryPage===1} onClick={()=>setLibraryPage(actualLibraryPage-1)}>Previous</button><span>{visible.length?((actualLibraryPage-1)*15+1):0}–{Math.min(actualLibraryPage*15,visible.length)} of {visible.length} · Page {actualLibraryPage}/{libraryPageCount}</span><button className="edit-button" disabled={actualLibraryPage===libraryPageCount} onClick={()=>setLibraryPage(actualLibraryPage+1)}>Next</button></div>
          </div>}
          <footer className="library-footer"><button className="keyboard-help" onClick={() => helpRef.current?.showModal()}><Keyboard size={14} />Keyboard shortcuts</button></footer>
          {storageWarning && <p className="storage-warning">This browser can’t save favorites or view preferences. They’ll remain available for this session.</p>}
        </section>
        </section>
        </section>
      </main>
    </div>
    {current && <section className="current-bar" aria-label="Current performance song"><div className="current-symbol"><Disc3 size={24} /></div><div className="current-song-info" aria-live="polite"><span className="current-caption">SELECTED SONG</span><h3>{current.title}</h3><p>{current.artist} <span>· {current.durationSeconds?formatDuration(current.durationSeconds):current.set}</span></p></div><div className="current-navigation"><span className="current-position">{currentIndex >= 0 ? `${currentIndex + 1} / ${visible.length}` : "Outside filters"}</span><button aria-label="Previous song" disabled={currentIndex <= 0} onClick={() => setCurrentId(visible[currentIndex - 1].id)}><ChevronLeft size={20} /></button><button aria-label="Next song" disabled={currentIndex < 0 || currentIndex >= visible.length - 1} onClick={() => setCurrentId(visible[currentIndex + 1].id)}><ChevronRight size={20} /></button><span className="current-divider" /><button aria-label="Close song focus" onClick={() => setCurrentId(null)}><X size={19} /></button></div></section>}
    {tellOpen&&holidayState&&showBudget&&<TellRequest songs={songs} sections={holidayState} hidden={disabledSongs}
      queue={queue} requestTimes={requestTimes} statuses={statuses} open={requestsOpen===true} includeNames={includeRequesterNames===true}
      budget={showBudget} onCancel={()=>setTellOpen(false)} onAdded={tellAdded}/>}
    {confirmPlayed&&<Modal label="confirm-played-title" onClose={()=>{if(!queueBusy)setConfirmPlayed(null);}}><h2 id="confirm-played-title">Mark as played?</h2><p><strong>{"entry" in confirmPlayed?confirmPlayed.entry.song?.title||"Song request":confirmPlayed.song.title}</strong></p>{"entry" in confirmPlayed&&confirmPlayed.entry.requesterName&&<p className="queue-requester">Requested by <strong>{confirmPlayed.entry.requesterName}</strong></p>}<p>{"entry" in confirmPlayed?"Confirm this request has been played and remove it from the waiting list.":"Confirm this song has been played. This also clears its waiting requests."}</p><p>Choose Keep waiting if it hasn’t been played yet.</p>{queueError&&<p role="alert">{queueError}</p>}<div className="editor-actions"><button autoFocus disabled={queueBusy} onClick={()=>setConfirmPlayed(null)}>Keep waiting</button><button className="primary-button" disabled={queueBusy} onClick={()=>{"entry" in confirmPlayed?void finishRequest(confirmPlayed.entry):void markSongPlayed(confirmPlayed.song);}}>{queueBusy?"Saving…":"Confirm played"}</button></div></Modal>}
    {confirmTotalsReset&&<Modal label="reset-totals-title" onClose={()=>{if(!queueBusy)setConfirmTotalsReset(false);}}><h2 id="reset-totals-title">Reset request totals?</h2><p>Are you sure you want to reset the request count for <strong>every song</strong> and the overall request total to <strong>zero</strong>?</p><p>Your waiting requests, played labels and one-hour show total will stay as they are.</p>{totalsResetError&&<p role="alert">{totalsResetError}</p>}<div className="editor-actions"><button type="button" autoFocus disabled={queueBusy} onClick={()=>setConfirmTotalsReset(false)}>Cancel</button><button type="button" className="primary-button confirm-totals-button" disabled={queueBusy} onClick={resetAllRequestTotals}>{queueBusy?"Resetting…":"Yes, reset totals"}</button></div></Modal>}
    {resetShow&&<Modal label="reset-show-title" onClose={()=>{if(!queueBusy)setResetShow(false);}}><h2 id="reset-show-title">Start a new show?</h2><p>Clear all Requested and Played labels on the listener page and empty the current request list. Your lifetime request totals stay saved. The one-hour total resets to zero.</p><p>Use this after each finished show or before the next one. Previous show requests will leave the active list. Listener profiles and earned rewards stay saved.</p>{queueError&&<p role="alert">{queueError}</p>}<div className="editor-actions"><button disabled={queueBusy} onClick={()=>setResetShow(false)}>Cancel</button><button className="primary-button" disabled={queueBusy} onClick={startNewShow}>{queueBusy?"Resetting…":"Start new show"}</button></div></Modal>}
    {editor && <Modal label={confirmRemoval?"remove-song-title":"editor-title"} onClose={()=>{if(!saving){if(confirmRemoval){setConfirmRemoval(null);setMessage("");}else setEditor(null);}}}>{confirmRemoval?<><h2 id="remove-song-title">Remove song?</h2><p>Are you sure you want to remove this song?</p><p><strong>{confirmRemoval.title}</strong><br/>{confirmRemoval.artist} · {confirmRemoval.set}</p><p>This removes this entry from your songbook, the listener catalog and the waiting request list. Other copies of the song stay in your list.</p><p>Past request totals, earned rewards and time already played stay saved. You can add the song again later.</p>{message&&<p role="alert">{message}</p>}<div className="editor-actions"><button type="button" autoFocus disabled={saving} onClick={()=>{setConfirmRemoval(null);setMessage("");}}>Cancel</button><button type="button" className="primary-button confirm-remove-button" disabled={saving} onClick={removeSong}>{saving?"Removing…":"Yes, remove song"}</button></div></>:<><h2 id="editor-title">{editor.id?"Edit song":"Add a song"}</h2><p>Songs appear to listeners only while their music section is turned on.</p><form onSubmit={saveSong}><label>Song title<input required maxLength={200} autoFocus value={editor.title||""} onChange={e=>setEditor({...editor,title:e.target.value})}/></label><label>Artist / source<input required maxLength={200} value={editor.artist||""} onChange={e=>setEditor({...editor,artist:e.target.value})}/></label><label>Set<select value={editor.set} onChange={e=>setEditor({...editor,set:e.target.value as Song["set"]})}>{setNames.map(n=><option key={n}>{n}</option>)}</select></label><label>Song length (minutes:seconds)<input inputMode="text" placeholder="3:45" value={durationInput} onChange={e=>setDurationInput(e.target.value)} maxLength={7}/><small>Use your MIDI arrangement’s length. Leave blank if unknown.</small></label><label>Notes <small>(visible to listeners)</small><textarea maxLength={500} value={editor.note||""} onChange={e=>setEditor({...editor,note:e.target.value})}/></label>{message&&<p role="alert">{message}</p>}<div className="editor-actions">{editor.id&&<button type="button" className="editor-remove-button" disabled={saving||queueBusy} onClick={()=>{const song=songs.find(s=>s.id===editor.id);if(song){setMessage("");setConfirmRemoval(song);}}}>Remove song</button>}<button type="button" disabled={saving} onClick={()=>setEditor(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving?"Saving…":"Save song"}</button></div></form></>}</Modal>}<dialog ref={helpRef} className="shortcuts-dialog"><div className="dialog-header"><div className="eyebrow">AT YOUR FINGERTIPS</div><button aria-label="Close keyboard shortcuts" onClick={() => helpRef.current?.close()}><X size={20} /></button></div><h2>Keep the music moving.</h2><p>A few shortcuts for your next performance.</p><dl><div><dt>Search the songbook</dt><dd><kbd>/</kbd></dd></div><div><dt>Clear search</dt><dd><kbd>Esc</kbd></dd></div><div><dt>Previous / next focused song</dt><dd><kbd>←</kbd><kbd>→</kbd></dd></div></dl><small>Favorites and view preferences are saved in this browser.</small></dialog>
  </div>;
}
