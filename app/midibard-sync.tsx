'use client';
import {useEffect,useRef,useState} from 'react';
import {startPolling,fetchWithTimeout} from '../lib/adaptive-poll';
import {createRequestRefresh} from '../lib/request-refresh';
import {Radio,RadioTower,WifiOff,AlertCircle,Music2,RefreshCw,Settings2} from 'lucide-react';
import './sync-controls.css';
import MidiBardApi from './midibard-api';
import CopyStatusCommand from './copy-status-command';
import type {ConnectionStatus} from '../lib/connection-status';
import type {Song} from '../lib/songs';
const installerFeed='https://tramatic-songbook.affectionategecko4.chatgpt.site/pluginmaster.json';
type State={connection:null|{paired:number;lastSeen:number|null;lastFile:string|null;lastMatch:string|null;lastIgnored:boolean;refresh:null|{requestedAt:number;confirmedAt:number|null}};unmatched:{id:string;file:string}[];matches:{fileKey:string;songId:string;file:string}[];ignored:{fileKey:string;file:string}[];matchedSongCount:number};
export default function MidiBardSync({songs,onChange,ownerView,onOpenSetup,onAttentionChange,connectionStatus,connectionStale=false}:{songs:Song[];onChange:()=>void;ownerView?:string;onOpenSetup?:()=>void;onAttentionChange?:(count:number)=>void;connectionStatus?:ConnectionStatus|null;connectionStale?:boolean}){
 const [hubOpen,setHubOpen]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const [apiExpanded,setApiExpanded]=useState(false);
 const quick=connectionStatus!==undefined;
 const [choices,setChoices]=useState<Record<string,string>>({});
 const [state,setState]=useState<State|null>(null),[token,setToken]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
 useEffect(()=>{onAttentionChange?.(state?.unmatched.length||0);},[state?.unmatched.length,onAttentionChange]);
 const [refreshController]=useState(createRequestRefresh);
 const acting=useRef(false);
 const [pollError,setPollError]=useState('');
 const [lastChecked,setLastChecked]=useState(0);
 async function refresh(force=false){
  if(acting.current&&!force)return true;
  let ok=true;
  await refreshController.run(async signal=>{
   const r=await fetchWithTimeout('/api/midibard/manage',{cache:'no-store',signal});
   if(!r.ok)throw Error('Could not load MidiBard connection.');
   return r.json() as Promise<State>;
  },value=>{setState(value);setLastChecked(Date.now());setPollError('');},cause=>{ok=false;setPollError(String(cause));});
  return ok;
 }
 useEffect(()=>{const stop=startPolling(()=>refresh());return()=>{stop();refreshController.invalidate();};},[refreshController]);
 async function action(body:object){if(acting.current)return;acting.current=true;refreshController.invalidate();setBusy(true);setError('');try{const r=await fetch('/api/midibard/manage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json() as {error?:string;token?:string};if(!r.ok)throw Error(data.error||'Connection update failed');if(data.token){setToken(data.token);setCopied(false);}if('action' in body&&body.action==='disconnect')setToken('');await refresh(true);onChange();}catch(e){setError(String(e));}finally{acting.current=false;setBusy(false);}}
 const connectionRefresh=state?.connection?.refresh;
 const refreshPending=!!connectionRefresh&&connectionRefresh.confirmedAt===null;
 const refreshButton=state?.connection?.paired?<button type="button" className="edit-button" disabled={busy} onClick={()=>void action({action:'refresh'})} ><RefreshCw size={16} aria-hidden="true"/>{busy?'Reconnecting…':'Reconnect normal'}</button>:<button type="button" className="edit-button" disabled={!state||busy} onClick={()=>setExpanded(true)}>Pair normal MidiBard</button>;
 const label=connectionStale?'Checking playback connection':connectionStatus?.label||'Checking playback connection';
 const MatchPanel=quick?'section':'details';
 const matchForm=!!state?.unmatched.length?<section aria-labelledby="sync-match-title">
    <h4 id="sync-match-title">Match detected songs ({state.unmatched.length})</h4>
    <p>Choose the correct song, or ignore solos you don’t want included. Both choices are remembered for future shows.</p>
    {state.unmatched.map(e=><div className="sync-match" key={e.id}>
     <label htmlFor={'match-'+e.id}>{e.file}</label>
     <select id={'match-'+e.id} disabled={busy} value={choices[e.id]||''} onChange={event=>setChoices(previous=>({...previous,[e.id]:event.target.value}))}>
      <option value="" disabled>Choose song…</option>
      {songs.map(s=><option key={s.id} value={s.id}>{s.title} — {s.artist} ({s.set})</option>)}
     </select>
     <div className="sync-match-actions">
      <button className="edit-button" disabled={busy||!choices[e.id]} onClick={()=>action({action:'match',id:e.id,songId:choices[e.id]})}>Save match</button>
      <button className="edit-button" disabled={busy} onClick={()=>action({action:'ignore',id:e.id})}>Ignore this song</button>
     </div>
    </div>)}
   </section>:null;
 return <section className={quick?'owner-connection-hub':'sync-wrapper'} aria-label={quick?'MidiBard connection':undefined}>
 {quick&&<button type="button" className="connection-hub-toggle" aria-expanded={hubOpen} aria-controls="owner-connection-controls" onClick={()=>setHubOpen(v=>!v)}><span className="connection-hub-status"><span className="connection-mode-label"><Radio size={19} aria-hidden="true"/> MidiBard connections</span><span className={'connection-indicator '+(!connectionStale&&connectionStatus?.state==='working'?'ready':!connectionStale&&connectionStatus?.state==='disconnected'?'offline':'waiting')} aria-hidden="true">{!connectionStale&&connectionStatus?.state==='working'?<RadioTower size={17}/>:!connectionStale&&connectionStatus?.state==='disconnected'?<WifiOff size={17}/>:<AlertCircle size={17}/>}</span><strong role="status" className={connectionStatus?.state==='working'&&!connectionStale?'is-working':''}>{connectionStatus?.source==='api'?'Live sync: ':''}{label}</strong>{connectionStatus?.lastSeen&&<small> · {new Date(connectionStatus.lastSeen).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'})}</small>}</span><span aria-hidden="true" className="connection-hub-chevron"/></button>}
 <div id={quick?'owner-connection-controls':undefined} hidden={quick&&!hubOpen}>
 {quick&&<div className="connection-hub-header"><div className="connection-mode-label">Normal MidiBard 2 · no API</div><div className="connection-hub-actions">{refreshButton}<button type="button" className="edit-button" aria-expanded={expanded} aria-controls="owner-companion-settings" onClick={()=>setExpanded(value=>!value)} ><Settings2 size={16} aria-hidden="true"/>{expanded?'Close normal settings':'Normal connection settings'}</button></div></div>}
 {quick&&<CopyStatusCommand/>}
 {quick&&(error||pollError)&&<p className="connection-hub-message" role="alert">{error||pollError}</p>}
 {quick&&refreshPending&&<p className="connection-hub-message" role="status">Waiting for the companion. Keep MidiBard and the companion enabled; your key stays saved.</p>}

 <MatchPanel id={quick?'owner-companion-settings':undefined} className="midibard-sync companion-matches" hidden={quick?!expanded:!!ownerView&&ownerView!=='setup'}>
  {quick?<h3>Normal connection &amp; song matches {state&&<small>{state.matchedSongCount} of {songs.length} matched</small>}</h3>:<summary>Saved matches &amp; companion settings <span>{refreshPending?'Waiting for refresh':state?.connection?.lastSeen?'Connection received':state?.connection?.paired?'Waiting for companion':'Set up automatic played labels'}{state&&<> · {state.matchedSongCount} of {songs.length} songs matched · {state.matches?.length||0} saved filenames{state.unmatched.length>0&&<> · {state.unmatched.length} to match</>}</>}</span></summary>}
  <div className="midibard-content" role="region" aria-label="MidiBard Sync controls" tabIndex={0}>
   {quick&&connectionStatus?.detail&&<p>{connectionStatus.detail}</p>}{quick&&connectionStatus?.diagnostic&&<p className="connection-diagnostic">Last connection issue: {connectionStatus.diagnostic.message}</p>}
   <p><strong>Dalamud installer</strong> — Install <strong>Siren's call Song Request Book</strong> through <code>/xlplugins</code> using the repository URL in Install companion &amp; help. The companion sends automatic /s announcements and live Playing now labels. Install it on your lead bard only.</p>
   {state?.connection?.lastSeen&&<p className="sync-last-contact">Last contact: {new Date(state.connection.lastSeen).toLocaleString()}.{state.connection.lastFile&&<><br/>Last detected: <strong>{state.connection.lastFile}</strong> — {state.connection.lastIgnored?'ignored':state.connection.lastMatch?`matched to ${state.connection.lastMatch}`:'needs matching'}.</>}</p>}
       <div className="queue-actions">
     {state?.connection?.paired?(!quick&&<button className="primary-button" disabled={busy} onClick={()=>action({action:'refresh'})}>Refresh connection</button>):<button className="primary-button" disabled={busy||!state} onClick={()=>action({action:'pair'})}>Generate connection key</button>}
    </div>
    {connectionRefresh&&<p role="status" aria-live="polite">{refreshPending?lastChecked-connectionRefresh.requestedAt>20000?'Waiting for the companion. Keep MidiBard 2 and the companion enabled, then start a new song. Your key stays the same.':'Refresh requested. Waiting for the companion’s next playback update… Your key stays the same.':`Connection refreshed at ${new Date(connectionRefresh.confirmedAt!).toLocaleTimeString()}. Your existing key is still in use.`}</p>}
    {!!state?.connection?.paired&&<details className="sync-section">
     <summary>Connection key options</summary>
     <p>Replace the key only if it was lost, revoked, or shared. Copying a replacement into the game is required. Routine refreshes use the key already saved on your PC.</p>
     <div className="queue-actions">
      <button className="edit-button" disabled={busy} onClick={()=>action({action:'pair'})}>Replace connection key</button>
      <button className="edit-button" disabled={busy} onClick={()=>action({action:'disconnect'})}>Disconnect</button>
     </div>
    </details>}
    {token&&<div className="sync-command"><p>Keep this key private. Replacing it disconnects the previous key.</p><code>/tramaticsync {token}</code><button className="edit-button" onClick={async()=>{try{await navigator.clipboard.writeText('/tramaticsync '+token);setCopied(true);}catch{setError('Select and copy the command manually.');}}}>{copied?'Copied':'Copy command'}</button></div>}

   {!quick&&matchForm}

   {!!state?.ignored?.length&&<details className="sync-section">
    <summary>Ignored songs <span>({state.ignored.length})</span></summary>
    <p>These filenames stay ignored across shows. They won’t mark requests played, show as Playing now, trigger announcements, or count toward the one-hour total. Allow matching to choose a song again.</p>
    {state.ignored.map(e=><div className="sync-match sync-saved-match" key={e.fileKey}>
     <span>{e.file}</span>
     <button className="edit-button" disabled={busy} onClick={()=>action({action:'restore-ignored',fileKey:e.fileKey})}>Allow matching</button>
    </div>)}
   </details>}
   {!!state?.matches?.length&&<details className="sync-section">
    <summary>Saved filename matches <span>({state.matches.length})</span></summary>
    <p>Automatic and manually confirmed filename matches are saved here. A song can have more than one filename. Reset a match to choose a different song. Existing played labels stay saved.</p>
    {state.matches.map(m=><div className="sync-match sync-saved-match" key={m.fileKey}>
     <span>{m.file} → <strong>{songs.find(s=>s.id===m.songId)?.title||m.songId}</strong></span>
     <button className="edit-button" disabled={busy} onClick={()=>action({action:'reset-match',fileKey:m.fileKey})}>Reset match</button>
    </div>)}
   </details>}

   <details className="sync-section">
    <summary>Install companion &amp; help</summary>
    <p>The companion checks MidiBard 2 when a song starts and saves its filename match automatically. Previously detected filenames that can be recognized are also added to your saved matches. Songs without a detected filename remain in your songbook and can match when you play them. Genre prefixes, music notes, punctuation and Octet Tramatiz labels are ignored. A clear, unique song title can match even when the artist or source is worded differently. The listener page shows Playing now while the game is playing; pause or stop clears it. Say chat announces each new song with title and artist, plus By Request and any supplied requester names. Pausing and resuming does not repeat the announcement. Use /tramaticsync announcements off to turn chat announcements off.</p>
    <p>Companion v1.3.6 keeps your connection current between songs with a read-only heartbeat. It supports standard MidiBard 2, older Alpha builds, and Zune’s MidiBard2 Alpha 1.15.0.176. Update the companion in /xlplugins for the new Alpha playback session. Keep your chosen MidiBard version and the companion enabled on your lead bard’s PC. Only install the companion on one bard.</p>
    <div className="sync-command"><p>Add this URL in <code>/xlsettings</code> → <strong>Experimental</strong> → <strong>Custom Plugin Repositories</strong>, enable it, and save:</p><code>{installerFeed}</code><button className="edit-button" onClick={async()=>{try{await navigator.clipboard.writeText(installerFeed);setError('');}catch{setError('Select and copy the repository URL manually.');}}}>Copy repository URL</button></div>
    <ol>
     <li>Open <code>/xlplugins</code>, find <strong>Siren's call Song Request Book</strong>, and install it.</li>
     <li>When switching from Dev Tools, disable the development copy and remove its <strong>Dev Plugin Locations</strong> entry before enabling the installed copy. Keep your saved configuration. Siren's call Song Request Book retains its existing key and command when the configuration is present.</li>
     <li>Keep MidiBard 2 or MidiBard 2 Alpha enabled. Only run one companion on your lead bard. After updating, start a new song and check <code>/tramaticsync status</code> for the detected playback source. Your saved key stays the same.</li>
     <li>For first-time pairing, generate a connection key below and paste the command into game chat. Use Reconnect normal for an existing connection.</li>
    </ol>
    <p>For connection trouble, use <strong>Reconnect normal</strong> to return playback updates to your paired companion, including when API mode is interrupted. Your existing key, saved matches, ignored songs, and requests stay saved. This works with your current companion; no download is needed.</p>
    <p><small>Last contact shows the last successful contact, not a live connection check. Use <code>/tramaticsync status</code> in game to check the companion.</small></p>
   </details>
   {(error||pollError)&&<p role="alert">{error||pollError}</p>}
   <p><small>Start new show / reset clears the show’s played labels. The connection, filename matches, and ignored songs stay saved.</small></p>
  </div>
 </MatchPanel>
 <MidiBardApi onChange={onChange} dashboard={quick||!!ownerView} settingsVisible={quick?apiExpanded:!ownerView||ownerView==='setup'} compactPlayer={false} onOpenSetup={quick?()=>setApiExpanded(true):onOpenSetup} onToggleSettings={quick?()=>setApiExpanded(v=>!v):undefined} quickAccess={quick} serverApiSelected={connectionStatus?.source==='api'}/>
 </div>
 {quick&&!!state?.unmatched.length&&<details className="match-attention" aria-label="Songs waiting for a match">
  <summary><Music2 size={19} aria-hidden="true"/><strong role="status">{state.unmatched.length===1?'1 song needs matching':state.unmatched.length+' songs need matching'}</strong><span className="match-attention-file" title={state.unmatched[0].file}>{state.unmatched[0].file}{state.unmatched.length>1?' +'+(state.unmatched.length-1)+' more':''}</span><span className="match-attention-action">Match or ignore</span></summary>
  <div className="match-attention-content">{matchForm}</div>
 </details>}
 </section>;
}
