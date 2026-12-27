"use client";
import Modal from "./modal";
import PlayingAt from "./playing-location";
import SongbookBrand from "./songbook-brand";
import {useAppearance} from "./appearance-provider";
import { Heart, ExternalLink, Search, X } from "lucide-react";
import { useEffect, useMemo, useState, useRef } from "react";
import { compare, findSongs, setNames, type Song, type SortField } from "../lib/songs";
import {startPolling,fetchWithTimeout} from "../lib/adaptive-poll";
import {createRequestRefresh} from "../lib/request-refresh";
import PerformanceMode from "./performance-mode";
import {usePerformanceMode} from "./performance-mode";
import ListenerProfile from "./listener-profile";
import PersonalQueue from "./personal-queue";
import SpecialRewards from "./special-rewards";
import ListenerPageStickers from "./listener-page-stickers";
import ListenerMusicBackground from "./listener-music-background";
import ListenerFeedbackForm from "./listener-feedback-form";
import {matchesRockGenre,type RockGenre} from "../lib/listener-genres";
import PlaybackProgress from "./playback-progress";
import {formatDuration} from "../lib/durations";
import type {PublicBudget} from "../lib/show-budget";
import {holidays,type Holiday,type HolidaySettings} from "../lib/holiday-types";
import { type ListenerProfileData, requestAward } from "../lib/listener-rewards";
export default function RequesterSongbook({embedded:embeddedProp=false,rewards=false,passportUrl=null}:{embedded?:boolean;rewards?:boolean;passportUrl?:string|null}) {
 const {appearance}=useAppearance();
 const pageRef=useRef<HTMLElement>(null);
 const [stickerRequest,setStickerRequest]=useState<{id:string|null;serial:number}|null>(null);
 const placeSticker=(id:string|null)=>setStickerRequest(previous=>({id,serial:(previous?.serial||0)+1}));
 const [tab,setTab]=useState<"songs"|"profile">("songs");
 useEffect(()=>{
  const syncTab=()=>setTab(rewards&&window.location.hash==="#my-profile"?"profile":"songs");
  syncTab();window.addEventListener("hashchange",syncTab);
  return()=>window.removeEventListener("hashchange",syncTab);
 },[]);
 function openTab(next:"songs"|"profile"){
  setTab(next);window.location.hash=next==="profile"?"my-profile":"songs";
  window.scrollTo({top:0,behavior:"auto"});
 }
 const [embedded,setEmbedded]=useState(embeddedProp);
 useEffect(()=>{setEmbedded(embeddedProp||new URLSearchParams(window.location.search).get("embed")==="1"||window.self!==window.top);},[embeddedProp]);
 const [profile,setProfile]=useState<ListenerProfileData|null>(null),[profileBusy,setProfileBusy]=useState(false),[onlyFavorites,setOnlyFavorites]=useState(false),[rewardNotice,setRewardNotice]=useState("");
 const profileRef=useRef<ListenerProfileData|null>(null),profileSequence=useRef(0),profileWriting=useRef(false);
 function applyProfile(data:ListenerProfileData,announce=false){if(data.historyIncluded===false&&profileRef.current)data={...data,songCounts:profileRef.current.songCounts};const previous=profileRef.current;if(previous?.enabled&&data.enabled){if(announce&&data.totalRequests>previous.totalRequests){const milestone=data.totalRequests===1?1:Math.floor(data.totalRequests/5)*5;if(milestone>previous.totalRequests&&!previous.awards.some(a=>a.milestone===milestone))setRewardNotice(`New chibi sticker: “${requestAward(milestone).title}”! Place it on your profile in My rewards.`);}if(data.noteCount>previous.noteCount)setRewardNotice(`Your song was played! You earned ${data.noteCount-previous.noteCount} music ${data.noteCount-previous.noteCount===1?"note":"notes"}.`);}profileRef.current=data;setProfile(data);}
 async function loadProfile(announce=false,details=false){if(!rewards)return true;if(profileWriting.current)return true;const seq=++profileSequence.current;try{const r=await fetchWithTimeout('/api/listener?summary='+(details?'0':'1'),{cache:'no-store'});if(!r.ok)throw new Error('Your profile couldn’t load. Please refresh to try again.');const d=await r.json() as ListenerProfileData;if(seq===profileSequence.current)applyProfile(d,announce);return true;}catch(e){if(seq===profileSequence.current)setError(e instanceof Error?e.message:'Unable to load profile');return false;}}
 async function profileAction(action:Record<string,unknown>){if(profileWriting.current)return false;profileWriting.current=true;profileSequence.current++;setProfileBusy(true);try{const r=await fetch("/api/listener",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action)});const d=await r.json() as ListenerProfileData&{error?:string};if(!r.ok)throw new Error(d.error||"Couldn’t save your profile.");applyProfile(d);return true;}catch(e){setError(e instanceof Error?e.message:"Unable to save profile");return false;}finally{profileWriting.current=false;setProfileBusy(false);}}
 const {lite,setLite}=usePerformanceMode();
 const catalogRevision=useRef(''),listenerRefresh=useRef(createRequestRefresh()).current;
 const [statuses,setStatuses]=useState<Record<string,{requested:boolean;played:boolean;playing?:boolean;positionSeconds?:number;durationSeconds?:number}>>({});
 const [songs,setSongs]=useState<Song[]>([]);
 const [holidayAvailability,setHolidayAvailability]=useState<HolidaySettings|null>(null);
 const [playingLocation,setPlayingLocation]=useState<import('../lib/playing-location').PlayingLocation|null>(null);
 const [nextSongId,setNextSongId]=useState<string|null>(null);
 const [requestsOpen,setRequestsOpen]=useState<boolean|null>(null);
 const [showLimit,setShowLimit]=useState<PublicBudget|null>(null);
 const [query,setQuery]=useState("");const [set,setSet]=useState("All");const [genre,setGenre]=useState<RockGenre|null>(null);
 const [artist,setArtist]=useState("All"),[showFilter,setShowFilter]=useState("all");
 const [sort,setSort]=useState<SortField>("title"),[direction,setDirection]=useState<"asc"|"desc">("asc");
 const searchRef=useRef<HTMLInputElement>(null);
 const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 const [selected,setSelected]=useState<Song|null>(null);const [busy,setBusy]=useState(false);const [success,setSuccess]=useState("");
 const [requestId,setRequestId]=useState("");
 const [requesterName,setRequesterName]=useState("");
 async function load(quiet=false){if(!quiet)setLoading(true);let ok=true;await listenerRefresh.run(async signal=>{const r=await fetchWithTimeout('/api/catalog?mode=live&revision='+catalogRevision.current,{cache:'no-store',signal});if(!r.ok)throw new Error('The song list couldn’t load. Please try again.');return r.json() as Promise<{catalogRevision:string;playingLocation:import('../lib/playing-location').PlayingLocation|null;holidays:HolidaySettings;songs?:Song[];statuses:Record<string,{requested:boolean;played:boolean;playing?:boolean;positionSeconds?:number;durationSeconds?:number}>;playingNextSongId:string|null;requestsOpen:boolean;showLimit:PublicBudget}>;},data=>{catalogRevision.current=data.catalogRevision;setPlayingLocation(data.playingLocation);setHolidayAvailability(data.holidays);setShowLimit(data.showLimit);setRequestsOpen(data.requestsOpen);if(data.songs){setSongs(data.songs);setSet(current=>current!=='All'&&!data.songs!.some(song=>song.set===current)?'All':current);}setStatuses(data.statuses);setNextSongId(data.playingNextSongId??null);setError('');},error=>{ok=false;setError(error instanceof Error?error.message:'Unable to load songs');});setLoading(false);return ok;}
 useEffect(()=>{const stop=startPolling(()=>load(true));const stopProfile=startPolling(()=>loadProfile(),{interval:30000,hiddenInterval:120000});return()=>{stop();stopProfile();listenerRefresh.invalidate();profileSequence.current++;};},[]);
 useEffect(()=>{
  function onKey(event:KeyboardEvent){
   if(selected||event.metaKey||event.ctrlKey||event.altKey)return;
   const target=event.target as HTMLElement;
   const typing=["INPUT","TEXTAREA","SELECT"].includes(target.tagName)||target.isContentEditable;
   if(event.key==='/'&&!typing){event.preventDefault();searchRef.current?.focus();}
   if(event.key==='Escape'&&target===searchRef.current){setQuery("");searchRef.current?.blur();}
  }
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
 },[selected]);
 const nowPlaying=songs.find(song=>statuses[song.id]?.playing);
 const playingNext=songs.find(song=>song.id===nextSongId);
 const canRequest=(song:Song)=>requestsOpen===true&&songs.some(s=>s.id===song.id)&&(!showLimit?.enabled||showLimit.fit[song.id]==='ok');
 const requestLabel=(song:Song)=>requestsOpen===null?'Checking…':!requestsOpen?'Requests closed':!showLimit?.enabled||showLimit.fit[song.id]==='ok'?'Request':showLimit.fit[song.id]==='length-needed'?'Length needed':'Show full';
 const artists=useMemo(()=>[...new Set(songs.map(song=>song.artist))].sort(compare),[songs]);
 const visible=useMemo(()=>findSongs({query,set,artist,sort,direction},songs).filter(s=>matchesRockGenre(s,genre)&&(!onlyFavorites||!profile?.enabled||profile.favorites.includes(s.id))&&(showFilter==='all'||(showFilter==='played'?!!statuses[s.id]?.played:!statuses[s.id]?.played))),[songs,query,set,genre,artist,sort,direction,showFilter,statuses,onlyFavorites,profile?.enabled,profile?.favorites]);
 const filtered=!!query||!!genre||set!=="All"||artist!=="All"||showFilter!=="all"||onlyFavorites;
 function clearFilters(){setQuery("");setGenre(null);setSet("All");setArtist("All");setShowFilter("all");setOnlyFavorites(false);}
 const availableHolidays=holidays.filter(holiday=>holidayAvailability?.[holiday]&&songs.some(song=>song.set===holiday));
 function browseHoliday(holiday:Holiday){clearFilters();setGenre(null);setSet(holiday);document.getElementById("listener-catalog")?.scrollIntoView({block:"start"});}
 async function submit(){if(!selected||busy||!canRequest(selected))return;setBusy(true);setError("");try{const r=await fetch("/api/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({songId:selected.id,id:requestId,requesterName:requesterName.trim(),embedded})});const d=await r.json() as {error?:string;code?:string};if(d.code==="REQUESTS_CLOSED")setRequestsOpen(false);if(!r.ok)throw new Error(d.error||"Couldn’t send request. Try again.");setSuccess(`Your request for “${selected.title}” has been sent to Songbook!`);setSelected(null);await Promise.all([load(true),loadProfile(true)]);}catch(e){setError(e instanceof Error?e.message:"Unable to send request");}finally{setBusy(false);}}
 return <main ref={pageRef} className={`listener-page${embedded?" listener-embed":""}`} data-theme={profile?.profile?.theme||"band"} data-performance={lite?"lite":"full"}><div className="listener-logo-header"><SongbookBrand/></div>
 <nav className="listener-main-tabs" aria-label="Listener songbook">
  <button type="button" aria-current={tab==="songs"?"page":undefined} onClick={()=>openTab("songs")}>♫ Song requests</button>
  {rewards&&<button type="button" aria-current={rewards&&tab==="profile"?"page":undefined} onClick={()=>openTab("profile")}><Heart size={17} aria-hidden="true"/> My profile</button>}
 </nav>
 {rewards&&tab==="profile"?<section className="listener-profile-view" aria-label="My profile">
  <h1>My profile</h1><p>Favorites, request history and your collectible stickers.</p>
  {passportUrl?<p><a className="profile-secondary" href={passportUrl} target="_blank" rel="noopener noreferrer">Open Concert Passport <ExternalLink size={14}/></a> · Keep your concert memories and stickers together.</p>:<p>Collect and arrange stickers in your Sticker Book below. The separate Concert Passport is not connected to this Songbook yet.</p>}
  <div id="listener-rewards">{embedded&&!profile?.enabled?<aside className="embed-profile-link"><a href="/requests#my-profile" target="_blank" rel="noopener noreferrer">Open your private profile <ExternalLink size={14}/></a></aside>:<ListenerProfile onOpen={()=>void loadProfile(false,true)} data={profile} busy={profileBusy} onAction={profileAction} onPlaceSticker={placeSticker}/>}
  <SpecialRewards data={profile} busy={profileBusy} onAction={profileAction} onPlaceSticker={placeSticker}/></div>
  <button className="profile-secondary" onClick={()=>openTab("songs")}>Back to song requests</button>
 </section>:<>
 <header className="listener-request-heading" data-sticker-anchor="header">
  <div className="ornament">LISTENER SONGBOOK</div>
  <h1>Request a song</h1>
  <p>Find a favorite and send it to the performer. No login needed.</p>
  <div className="search-field listener-top-search"><Search size={20} aria-hidden="true"/><label htmlFor="listener-song-search" className="sr-only">Search songs</label><input ref={searchRef} id="listener-song-search" type="search" placeholder="Search songs or artists…" value={query} onChange={event=>setQuery(event.target.value)} autoComplete="off"/>{query?<button type="button" aria-label="Clear search" onClick={()=>{setQuery("");searchRef.current?.focus();}}><X size={16}/></button>:<kbd>/</kbd>}</div>
  <div className={`request-availability ${requestsOpen===true?"is-open":""}`} role="status">{requestsOpen===null?"Checking request availability…":requestsOpen?"● Requests open · No login needed":"Requests closed · Browse anytime"}</div>
 </header>
 <PlayingAt managed value={playingLocation}/>
 <div className="listener-live-strip" aria-label="Live show status">
  {nowPlaying&&<section className="now-playing-banner" role="status"><span className="playing-indicator" aria-hidden="true">♫</span><div><strong>Playing now</strong><p>{nowPlaying.title} — {nowPlaying.artist}</p><PlaybackProgress status={statuses[nowPlaying.id]}/></div></section>}
  {playingNext&&<section className="now-playing-banner playing-next-banner"><span className="playing-indicator" aria-hidden="true">♪</span><div><strong>Up next</strong><p>{playingNext.title} — {playingNext.artist}</p><small>Queue order may change during the show.</small></div></section>}
 </div>
 {showLimit?.enabled&&<p className="hour-limit-notice" role="status">One-hour show · {showLimit.checkingLengths?"Requests pause while Songbook confirms song lengths.":showLimit.remainingSeconds===0?"The show is full. Enjoy the performance!":`${formatDuration(showLimit.remainingSeconds)} available for requests. Songs must fit the remaining time.`}</p>}
 {availableHolidays.length>0&&<section className="listener-holiday-notice" aria-label="Holiday music availability"><div className="holiday-notice-symbols" aria-hidden="true">{availableHolidays.map(holiday=><span key={holiday}>{holiday==='Christmas'?'🎄':'🎃'}</span>)}</div><div className="holiday-notice-message" role="status" aria-live="polite"><strong>{availableHolidays.length===1?`${availableHolidays[0]} music is available!`:'Halloween and Christmas music are available!'}</strong><p>{requestsOpen===false?'Requests are currently closed, but you can browse the holiday songs.':'Explore the holiday songs available for this performance.'}</p></div><div className="holiday-notice-actions">{availableHolidays.map(holiday=><button type="button" key={holiday} onClick={()=>browseHoliday(holiday)}>Browse {holiday} <span>({songs.filter(song=>song.set===holiday).length})</span></button>)}</div></section>}
 <PersonalQueue refreshKey={success}/>
 {rewardNotice&&<div className="reward-notice" role="status"><span>✦ {rewardNotice}</span><button aria-label="Dismiss reward notification" onClick={()=>setRewardNotice("")}>×</button></div>}
 <section className="listener-catalog" id="listener-catalog" data-sticker-anchor="catalog" aria-label="Request a song">
 {songs.some(s=>["Halloween","Christmas"].includes(s.set))&&<nav className="listener-holidays" aria-label="Holiday songs"><strong>Holiday songs</strong>{["Halloween","Christmas"].filter(h=>songs.some(s=>s.set===h)).map(holiday=><button type="button" key={holiday} aria-pressed={set===holiday} onClick={()=>{clearFilters();setSet(holiday);}}>{holiday} ({songs.filter(s=>s.set===holiday).length})</button>)}</nav>}
 <div className="search-filter-panel listener-search-panel">
  <nav className="quick-genres" aria-label="Quick song categories">
   {["All","Rock","Metal","Anime","Final Fantasy","Disney","Game","Movies","Pop/Soft Rock","Country"].filter(name=>name==="All"||songs.some(song=>name==="Rock"||name==="Metal"?matchesRockGenre(song,name):song.set===name)).map(name=><button key={name} type="button" aria-pressed={name==="Rock"||name==="Metal"?genre===name:set===name&&!genre} onClick={()=>{setGenre(name==="Rock"||name==="Metal"?name:null);setSet(name==="Rock"||name==="Metal"?"Rock/Metal":name);setArtist("All");setShowFilter("all");setOnlyFavorites(false);}}>{name==="All"?"All songs":name}</button>)}
  </nav>
  <details className="extra-song-filters"><summary>More filters &amp; sorting</summary>
  <div className="filter-controls">
   <label><span>Set</span><select aria-label="Filter by set" value={set} onChange={event=>{setGenre(null);setSet(event.target.value);}}><option value="All">All sets</option>{setNames.filter(name=>songs.some(song=>song.set===name)).map(name=><option key={name}>{name}</option>)}</select></label>
   <label className="artist-filter"><span>Artist / source</span><select aria-label="Filter by artist or source" value={artist} onChange={event=>setArtist(event.target.value)}><option value="All">All artists &amp; sources</option>{artists.map(name=><option key={name}>{name}</option>)}</select></label>
   <label className="show-filter"><span>This show</span><select aria-label="Filter by played status" value={showFilter} onChange={event=>setShowFilter(event.target.value)}><option value="all">All songs</option><option value="unplayed">Not played</option><option value="played">Played</option></select></label>
   <label className="sort-filter"><span>Sort by</span><select aria-label="Sort songs" value={`${sort}-${direction}`} onChange={event=>{const [field,order]=event.target.value.split('-');setSort(field as SortField);setDirection(order as "asc"|"desc");}}><option value="title-asc">Title: A–Z</option><option value="title-desc">Title: Z–A</option><option value="artist-asc">Artist: A–Z</option><option value="artist-desc">Artist: Z–A</option><option value="set-asc">Set: A–Z</option><option value="set-desc">Set: Z–A</option></select></label>
  </div></details>
 </div>
 {success&&<div className="success-message" role="status">✓ {success}<button aria-label="Dismiss confirmation" onClick={()=>setSuccess("")}>×</button></div>}{error&&<div className="feedback" role="alert">{error}{!selected&&<button onClick={()=>load()}>Try again</button>}</div>}
 {profile?.enabled&&<button className="listener-favorites-filter" aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(!onlyFavorites)}><Heart size={16} fill={onlyFavorites?"currentColor":"none"}/>{onlyFavorites?"My favorites":"Show my favorites"}<span>{profile.favorites.length}</span></button>}
 <div className="listener-results-toolbar"><div className="listener-result-count" role="status" aria-live="polite">{loading?"Loading the repertoire…":`${visible.length} ${visible.length===1?"song":"songs"} to discover`}</div>{filtered&&<button type="button" className="clear-filters" onClick={clearFilters}>Clear filters</button>}</div>
 <div className="listener-songs">{visible.map(s=><article key={s.id} className={statuses[s.id]?.played?"played-song":""}><div><span className="listener-set">{s.set}</span><h2>{s.title}</h2><p>{s.artist}{s.durationSeconds&&<> · {formatDuration(s.durationSeconds)}</>}</p><div className="song-show-status">{statuses[s.id]?.playing&&<span className="show-status playing">♫ Playing now</span>}{statuses[s.id]?.requested&&<span className="show-status requested">Requested this show</span>}{statuses[s.id]?.played&&!statuses[s.id]?.playing&&<span className="show-status played">✓ Played this show</span>}</div>{s.note&&<small>{s.note}</small>}</div><div className="listener-song-actions">{profile?.enabled&&<button className="favorite-song-button" disabled={profileBusy} aria-pressed={profile.favorites.includes(s.id)} aria-label={`${profile.favorites.includes(s.id)?"Remove":"Save"} ${s.title} ${profile.favorites.includes(s.id)?"from":"to"} favorites`} onClick={()=>profileAction({action:"favorite",songId:s.id,favorite:!profile.favorites.includes(s.id)})}><Heart size={20} fill={profile.favorites.includes(s.id)?"currentColor":"none"}/></button>}<button className="request-button" disabled={!canRequest(s)} aria-label={`${requestLabel(s)}: ${s.title}`} onClick={()=>{setSelected(s);setRequesterName("");setRequestId(crypto.randomUUID());setError("");setSuccess("");}}>{canRequest(s)?<>Request <span>＋</span></>:requestLabel(s)}</button></div></article>)}</div>{!loading&&!visible.length&&!error&&<div className="empty-state"><h2>No songs found</h2><p>{onlyFavorites?"Save a few songs with the heart button, or browse all songs.":"Try another title, artist, set or played status."}</p><button onClick={clearFilters}>Show all songs</button></div>}</section>
 </>}
 <div data-sticker-anchor="feedback"><ListenerFeedbackForm embedded={embedded}/></div>
 <footer className="listener-footer" data-sticker-anchor="footer"><PerformanceMode lite={lite} onChange={setLite}/>Good friends. Great music. <span>LISTENER SONGBOOK</span>{!lite&&appearance.animatedBackground&&<ListenerMusicBackground/>}</footer>
 {selected&&<Modal label="request-title" onClose={()=>{if(!busy){setSelected(null);setError("");}}}><div className="ornament">✦ YOUR SONG REQUEST ✦</div><h2 id="request-title">{selected.title}</h2><p>{selected.artist} · {selected.set}</p><p>{requestsOpen===false?"Requests have been closed by the performer. Please check back later.":statuses[selected.id]?.played?"This song has already been played this show. You can still request it again.":statuses[selected.id]?.requested?"This song has already been requested this show. You can still add your request.":"Send this song request to the performer?"}</p><label htmlFor="requester-name">Optional (add ingame name)<input id="requester-name" name="requesterName" type="text" maxLength={80} value={requesterName} disabled={busy} onChange={e=>setRequesterName(e.target.value)} placeholder="Your character’s name" autoComplete="off" aria-describedby="requester-name-help" /></label><p id="requester-name-help" className="requester-name-help">Not required to make a request. Your name is shown to the performer and may be announced in game when your song plays.</p>{error&&<p role="alert">{error}</p>}<div className="editor-actions"><button disabled={busy} onClick={()=>{setSelected(null);setError("");}}>Cancel</button><button className="primary-button" autoFocus disabled={busy||!canRequest(selected)} onClick={submit}>{busy?"Sending…":requestsOpen===false?"Requests closed":"Send request"}</button></div></Modal>}
 <ListenerPageStickers data={profile} pageRef={pageRef} request={stickerRequest} busy={profileBusy} onAction={profileAction}/>
 </main>;
}
