'use client';
import {useEffect,useRef,useState} from 'react';
import type {ApiConnection,ApiStatus,ApiPlaylist,ApiPlaylists,ApiLoadedPlayback} from '../lib/midibard-api';
import {formatDuration} from '../lib/durations';
import {readApiDraft,saveApiDraft,clearApiDraft} from '../lib/midibard-session';
import './midibard-api.css';

class ApiRequestError extends Error{constructor(message:string,public code?:string){super(message);}}

export default function MidiBardApi({onChange,dashboard=false,settingsVisible=true,compactPlayer=false,onOpenSetup,onToggleSettings,quickAccess=false,serverApiSelected=false}:{onChange:()=>void;dashboard?:boolean;settingsVisible?:boolean;compactPlayer?:boolean;onOpenSetup?:()=>void;onToggleSettings?:()=>void;quickAccess?:boolean;serverApiSelected?:boolean}){
 const [url,setUrl]=useState(''),[token,setToken]=useState(''),[connection,setConnection]=useState<ApiConnection|null>(null);
 const [lengthsOnly,setLengthsOnly]=useState(false);
 const [status,setStatus]=useState<ApiStatus|null>(null),[playlists,setPlaylists]=useState<ApiPlaylists>([]),[playlist,setPlaylist]=useState<ApiPlaylist|null>(null);
 const [playlistId,setPlaylistId]=useState(''),[selectedSong,setSelectedSong]=useState(''),[filter,setFilter]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[issues,setIssues]=useState<string[]>([]),[apiActive,setApiActive]=useState(false);
 const [storageError,setStorageError]=useState(''),[connectionError,setConnectionError]=useState('');
 const active=useRef<ApiConnection|null>(null),onUpdate=useRef(onChange),lock=useRef(false),pollTask=useRef<Promise<void>|null>(null);
 useEffect(()=>{const saved=readApiDraft();if(saved){setUrl(saved.url);setToken(saved.token);}},[]);
 function updateDraft(nextUrl:string,nextToken:string){setUrl(nextUrl);setToken(nextToken);setStorageError(saveApiDraft({url:nextUrl,token:nextToken})?'':'This browser could not remember these details. Keep this page open or copy them before refreshing.');}
 function forgetDraft(){const cleared=clearApiDraft();setUrl('');setToken('');setStorageError(cleared?'':'This browser could not clear the saved details. Close this tab to end its session.');}
 useEffect(()=>{onUpdate.current=onChange;},[onChange]);
 useEffect(()=>{let cancelled=false;void fetch('/api/midibard/native',{cache:'no-store'}).then(async response=>{if(response.ok){const value=await response.json() as {active:boolean};if(!cancelled)setApiActive(value.active);}}).catch(()=>{});return()=>{cancelled=true;};},[]);
 async function call<T>(action:string,extra:object={},using=active.current):Promise<T>{
  const response=await fetch('/api/midibard/native',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,connection:using,...extra}),cache:'no-store'});
  const data=await response.json();if(!response.ok){const error=data as {error?:string;code?:string};throw new ApiRequestError(error.error||'Could not complete the MidiBard request.',error.code);}return data as T;
 }
 useEffect(()=>{
  if(!connection)return;
  let cancelled=false;
  function poll(){
   if(lock.current||pollTask.current)return;
   pollTask.current=(async()=>{try{const next=await call<ApiStatus>('status',{},connection);if(!cancelled){setStatus(next);setConnectionError('');onUpdate.current();}}catch(e){if(!cancelled){setStatus(null);if(e instanceof ApiRequestError&&e.code==='API_INACTIVE'){active.current=null;setConnection(null);setApiActive(false);setConnectionError('');setMessage(e.message);onUpdate.current();}else setConnectionError((e instanceof Error?e.message:'MidiBard connection failed.')+' Retrying automatically. If API updates remain unavailable, your paired companion can take over.');}}finally{pollTask.current=null;}})();
  }
  const timer=setInterval(()=>{void poll();},5000);return()=>{cancelled=true;clearInterval(timer);};
 },[connection]);
 async function run(work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await pollTask.current;await work();}catch(e){setError(e instanceof Error?e.message:'Could not complete the request.');}finally{lock.current=false;setBusy(false);}}
 async function connect(){await run(async()=>{
  const next={url:url.trim(),token:token.trim()};
  const result=await call<ApiStatus>('connect',{},next);active.current=next;setConnection(next);setLengthsOnly(false);setStatus(result);setConnectionError('');updateDraft(next.url,next.token);setApiActive(true);
  setMessage('Connected. Start a new song to update Playing now. Keep this owner tab open during your show.');
  setPlaylists((await call<{playlists:ApiPlaylists}>('playlists',{},next)).playlists);
  setPlaylist(null);setPlaylistId('');setSelectedSong('');onUpdate.current();
 });}
 async function browseLengths(){await run(async()=>{
  const next={url:url.trim(),token:token.trim()};
  const result=await call<{playlists:ApiPlaylists}>('playlists',{},next);
  active.current=next;setLengthsOnly(true);setPlaylists(result.playlists);
  setPlaylist(null);setPlaylistId('');setSelectedSong('');updateDraft(next.url,next.token);
  setMessage('Read-only playlist access. Live playback and chat stay with your paired companion. Choose your octet playlist to load lengths.');
 });}
 function closeLengths(){active.current=null;setLengthsOnly(false);setPlaylist(null);setPlaylists([]);setIssues([]);setMessage('Playlist tools closed. Companion playback is unchanged.');}
 async function choosePlaylist(value:string){setPlaylistId(value);setSelectedSong('');setIssues([]);setMessage('');setPlaylist(null);if(value)await run(async()=>{const next=await call<ApiPlaylist>('playlist',{playlistId:Number(value)});setPlaylist(next);setIssues(next.issues||[]);setMessage(`${next.songs.length} songs loaded from ${next.name}. Click Load song lengths to import their lengths.`);});}
 async function disconnect(){await run(async()=>{await call('disconnect');active.current=null;setConnection(null);setStatus(null);setConnectionError('');setPlaylists([]);setPlaylist(null);setIssues([]);setApiActive(false);setMessage('API updates stopped. Your paired companion can update playback. API details, song lengths and filename matches are kept.');onUpdate.current();});}
 async function importLengths(){if(!playlist)return;await run(async()=>{const result=await call<{matched:number;issues:string[]}>('import-lengths',{playlistId:playlist.id});setMessage(`${result.matched} song lengths loaded from ${playlist.name}.`);setIssues(result.issues);onUpdate.current();});}
 async function control(action:string){await run(async()=>{await call(action,{playbackId:status?.playback.nowPlaying?.playbackId});setStatus(await call<ApiStatus>('status'));onUpdate.current();});}
 const SettingsPanel=quickAccess?'section':'details';
 const now=status?.playback.nowPlaying,controls=status?.controls;
 const options=(playlist?.songs||[]).filter(song=>!filter||`${song.name} ${song.artist} ${song.fileName}`.toLowerCase().includes(filter.toLowerCase()));
 const selected=playlist?.songs.find(song=>String(song.songId)===selectedSong);
 const playbackControls=<div className="queue-actions owner-playback-controls" aria-label="MidiBard playback controls">{([['previous','Previous',controls?.canPrevious],['play','Play / resume',controls?.canPlay],['pause','Pause',controls?.canPause],['stop','Stop',controls?.canStop],['next','Next',controls?.canNext],['ready-check','Start ensemble',controls?.canStartEnsemble]] as const).map(([action,label,enabled])=><button className="edit-button" key={action} disabled={busy||!enabled} onClick={()=>void control(action)}>{label}</button>)}</div>;
 return <>
 {quickAccess&&<div className="connection-api-actions"><strong className="connection-mode-label">MidiBard 2 Alpha · API</strong><button type="button" className="primary-button" disabled={busy} onClick={()=>url.trim()&&token.trim()?void connect():onOpenSetup?.()}>{busy?'Working…':(connection||serverApiSelected||apiActive)?'Reconnect API':'Connect API'}</button>{(connection||serverApiSelected||apiActive)&&<button type="button" className="edit-button" disabled={busy} onClick={()=>void disconnect()}>Stop API updates</button>}{onToggleSettings&&<button type="button" className="edit-button" aria-expanded={settingsVisible} aria-controls="owner-connection-settings" onClick={onToggleSettings}>{settingsVisible?'Close API settings':'API settings'}</button>}{quickAccess&&(error||connectionError||message)&&<small role={error||connectionError?'alert':'status'}>{error||connectionError||message}</small>}</div>}
 {dashboard&&!quickAccess&&<section className={`owner-playback ${compactPlayer?'is-compact':''}`} aria-labelledby="owner-playback-title" hidden={!settingsVisible}>
  <div className="owner-playback-heading"><div><span className="owner-eyebrow">MIDIBARD2 ALPHA</span><h2 id="owner-playback-title">{now&&status?.playback.state==='playing'?'Playing now':now&&status?.playback.state==='paused'?'Playback paused':'Your performance'}</h2></div><span className={`owner-connection-state ${connection&&status?'is-connected':''}`}>{connection?status?'API connected':'Connection interrupted':'API disconnected'}</span></div>
  <div className="owner-playback-body"><div className="owner-track" role="status"><strong>{now?.songName||now?.fileName||(connection?'Ready for your next song':'Connect MidiBard to sync your show')}</strong>{now?<p>{now.artist&&<span>{now.artist} · </span>}{formatDuration(now.positionMs/1000)} / {formatDuration(now.durationMs/1000)}</p>:<p>{connection?'Start a song in game, or use the playback controls.':'Open Setup to connect and manage song lengths.'}</p>}</div>{connection?playbackControls:<button className="primary-button" onClick={onOpenSetup}>Open connection setup</button>}</div>
  {connectionError&&<p role="alert" className="owner-inline-error">{connectionError}</p>}{error&&!settingsVisible&&<p role="alert" className="owner-inline-error">{error}</p>}
  <p className="owner-player-note">Keep this owner tab open during your show. Listener requests wait for your choice.</p>
 </section>}
 <SettingsPanel id={dashboard?'owner-connection-settings':undefined} className="midibard-sync native-midibard" open={quickAccess?undefined:true} hidden={dashboard&&!settingsVisible}>
  {quickAccess?<h3>Alpha API &amp; song lengths</h3>:<summary>{dashboard?'Connection & song lengths':'♫ MidiBard2 Alpha'} <span>{connection?status?'API connected':'Checking API connection':'Connect with MidiBard’s API'}</span></summary>}
  <div className="midibard-content">
   {!quickAccess&&<p>Updated for <strong>MidiBard2 Alpha 1.15.0.176</strong> and companion <strong>v1.3.6</strong>. Load song lengths, browse playlists and control playback using MidiBard’s own API. <strong>Listener requests wait for your choice.</strong> Connecting and importing lengths do not start music; only your play controls do.</p>}
   {quickAccess&&<div className="api-connect-fields"><label>MidiBard tunnel address<input type="url" placeholder="https://your-tunnel.trycloudflare.com" autoComplete="off" value={url} onChange={e=>updateDraft(e.target.value,token)}/></label><label>Remote Control token<input type="password" autoComplete="off" value={token} onChange={e=>updateDraft(url,e.target.value)}/></label></div>}
   {!connection&&!lengthsOnly?<>
    <ol><li>In MidiBard2 Alpha, open <strong>Settings → Remote Control</strong>. Enable the server and its Cloudflare tunnel. Keep <strong>Accept song requests</strong> and <strong>Auto-play requests</strong> off in MidiBard when using this songbook’s request page.</li><li>Paste the tunnel’s HTTPS address and your <strong>Remote Control token</strong> below. Use the address without a page path or token.</li></ol>
    {!quickAccess&&<div className="api-connect-fields"><label>MidiBard tunnel address<input type="url" placeholder="https://your-tunnel.trycloudflare.com" autoComplete="off" value={url} onChange={e=>updateDraft(e.target.value,token)}/></label><label>Remote Control token<input type="password" autoComplete="off" value={token} onChange={e=>updateDraft(url,e.target.value)}/></label></div>}
    <p><small>These details stay in this browser tab’s session when you refresh or stop API updates. Click Connect API to reconnect, or Forget details to clear them. Keep the token private. If MidiBard restarts, its tunnel address may change.</small></p>
    {!quickAccess&&<button className="primary-button" disabled={busy||!url.trim()||!token.trim()} onClick={()=>void connect()}>{busy?'Connecting…':'Connect API'}</button>}
    <button className="edit-button" disabled={busy||apiActive||!url.trim()||!token.trim()} onClick={()=>void browseLengths()}>Import lengths only</button>
    <p><small>Recommended during companion-only performances: import lengths without switching live playback or chat to API mode.</small></p>
    <button className="edit-button" disabled={busy||!url&&!token} onClick={()=>forgetDraft()}>Forget details</button>
    {!quickAccess&&apiActive&&<p>API mode is selected. Reconnect to resume live updates, or <button className="edit-button" disabled={busy} onClick={()=>void disconnect()}>Stop API updates</button> to return to the companion.</p>}
   </>:<>
    {!dashboard&&!lengthsOnly&&<><p role="status">{now?<><strong>{now.songName||now.fileName}</strong>{now.artist&&<> — {now.artist}</>} · {status?.playback.state} · {formatDuration(now.positionMs/1000)} / {formatDuration(now.durationMs/1000)}</>:'Ready for a song in MidiBard.'}</p>{playbackControls}</>}
    <div className="api-playlist-fields"><label>Playlist<select value={playlistId} disabled={busy} onChange={e=>void choosePlaylist(e.target.value)}><option value="">Choose playlist…</option>{playlists.map(p=><option key={p.id} value={p.id}>{p.name} ({p.songCount})</option>)}</select></label><button className="primary-button" disabled={busy||!playlist} onClick={()=>void importLengths()}>{busy?'Working…':'Load song lengths'}</button>{playlistId&&!playlist&&<button className="edit-button" disabled={busy} onClick={()=>void choosePlaylist(playlistId)}>Retry playlist</button>}</div>
    <p><small>Lengths are matched to your existing songbook. Missing or ambiguous matches appear below. When arrangements differ, the longest length is kept for the one-hour request limit.</small></p>
    {!quickAccess&&playlist&&!lengthsOnly&&<div className="api-playlist-fields"><label>Search playlist<input type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Song or artist"/></label><label>Song<select value={selectedSong} onChange={e=>setSelectedSong(e.target.value)} disabled={busy}><option value="">Choose song…</option>{options.map(song=><option key={song.songId} value={song.songId}>{song.name||song.fileName}{song.artist?' — '+song.artist:''} · {song.durationMs>0?formatDuration(song.durationMs/1000):'length unavailable'}</option>)}</select></label><button className="edit-button" disabled={busy||!selected?.isValid||!controls?.canLoad} onClick={()=>void run(async()=>{const loaded=await call<ApiLoadedPlayback>('load-song',{playlistId:playlist.id,songId:Number(selectedSong)});setStatus(await call<ApiStatus>('status'));setMessage(loaded.started==='ensemble'?'Song loaded. Ensemble ready check started; waiting for the band.':loaded.started==='solo'?'Selected song started.':'Song loaded. Use Play / resume when ready.');onUpdate.current();})}>Play selected song</button></div>}
    {!lengthsOnly&&<><details className="sync-section"><summary>Chat announcements &amp; performance help</summary><p>For <strong>/say announcements</strong>, keep your paired <strong>Siren’s call Song Request Book</strong> plugin enabled on your lead bard. In API mode it only delivers chat; playback and song lengths use MidiBard’s API.</p>
    <p>Requested songs announce <strong>By Request</strong> with the title and artist. Use <strong>Names in /s</strong> in Show settings to include requester names. Use <code>/tramaticsync announcements on</code> or <code>/songbooksync announcements on</code> for your installed plugin. Turn MidiBard’s own Post Song announcement off if enabled, so each song is announced once.</p></details>
    {!quickAccess&&<button className="edit-button" disabled={busy} onClick={()=>void disconnect()}>Disconnect API</button>}
    <p><small>Brief interruptions retry automatically. After 30 seconds without API updates, your paired companion can take over playback updates. Use Connect API to switch back. Reconnect normal also returns playback to the companion.</small></p></>}
    {lengthsOnly&&<button className="edit-button" disabled={busy} onClick={closeLengths}>Close playlist tools</button>}
   </>}
   {storageError&&<p role="alert">{storageError}</p>}{!quickAccess&&message&&<p role="status">{message}</p>}{!quickAccess&&error&&<p role="alert">{error}</p>}{!quickAccess&&connectionError&&<p role="alert">{connectionError}</p>}
   {!!issues.length&&<details className="sync-section"><summary>Review song lengths ({issues.length})</summary><ul className="api-issues">{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>}
  </div>
 </SettingsPanel></>;
}
