'use client';
import {useEffect,useState} from 'react';
export default function OwnerRewards(){
 const [enabled,setEnabled]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{fetch('/api/rewards',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>setEnabled((d as {enabled:boolean}).enabled)).catch(()=>setError('Could not load rewards settings.'));},[]);
 async function toggle(){setBusy(true);setError('');try{const r=await fetch('/api/rewards',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:!enabled})});if(!r.ok)throw Error();setEnabled((await r.json() as {enabled:boolean}).enabled);}catch{setError('Could not save rewards settings. Try again.');}finally{setBusy(false);}}
 return <details className="owner-maintenance"><summary>Listener rewards <span>{enabled===null?'Checking…':enabled?'On':'Off'}</span></summary><div><p>Optional profiles, favorites, music notes and collectible stickers. Turning off hides the add-on and stops earning rewards; existing collections stay saved.</p><button className="edit-button" type="button" disabled={busy||enabled===null} onClick={toggle}>{enabled?'Turn off':'Turn on'}</button>{error&&<p role="alert">{error}</p>}</div></details>;
}
