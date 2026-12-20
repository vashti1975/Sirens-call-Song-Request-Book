'use client';
import {useState} from 'react';
export default function CopyStatusCommand(){
 const command='/tramaticsync status';
 const [status,setStatus]=useState<'idle'|'copied'|'failed'>('idle');
 return <div className="status-command"><code>{command}</code><button type="button" className="edit-button" onClick={async()=>{try{await navigator.clipboard.writeText(command);setStatus('copied');}catch{setStatus('failed');}}}>{status==='copied'?'Copied ✓':'Copy status command'}</button>{status==='failed'&&<small role="alert">Select and copy the command manually.</small>}<span className="sr-only" role="status">{status==='copied'?'Status command copied. Paste it in game chat.':''}</span></div>;
}
