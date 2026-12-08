'use client';
import type {ConnectionStatus} from '../lib/connection-status';
export default function OwnerConnectionStatus({status,stale=false,onSetup}:{status:ConnectionStatus|null;stale?:boolean;onSetup:()=>void}){
 const label=stale?'Checking playback connection':status?.label||'Checking playback connection';
 return <section className={`owner-connection-report is-${stale?'reconnecting':status?.state||'waiting'}`} aria-label="Playback connection status"><div><strong role="status">{label}</strong><p>{stale?'The last check could not finish. Retrying automatically.':status?.detail||'Checking whether API or companion updates are arriving.'}</p>{status?.lastSeen&&<small>Last {status.source==='api'?'API update':'companion contact'}: <time suppressHydrationWarning dateTime={new Date(status.lastSeen).toISOString()}>{new Date(status.lastSeen).toLocaleTimeString()}</time></small>}</div><button type="button" className="edit-button" onClick={onSetup}>Connection settings</button></section>;
}
