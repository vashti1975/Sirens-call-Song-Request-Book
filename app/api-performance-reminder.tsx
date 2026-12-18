'use client';
import {useEffect,useState} from 'react';
import type {ConnectionStatus} from '../lib/connection-status';
import {apiConnected,performanceActive,shouldRemindApi} from '../lib/api-performance-reminder';

export default function ApiPerformanceReminder({requestsOpen,locationActive,status,stale,showReset,onSetup}:{requestsOpen:boolean|null;locationActive:boolean|null;status:ConnectionStatus|null;stale:boolean;showReset:number;onSetup:()=>void}){
 const [dismissedFor,setDismissedFor]=useState<number|null>(null);
 const active=performanceActive(requestsOpen,locationActive),connected=apiConnected(status,stale);
 useEffect(()=>{if((requestsOpen===false&&locationActive===false)||connected)setDismissedFor(null);},[requestsOpen,locationActive,connected]);
 const dismissed=dismissedFor===showReset;
 if(!active||connected||!status||stale)return null;
 if(dismissed)return <div className="api-performance-dismissed"><span>Performing without API</span><button className="edit-button" type="button" onClick={()=>setDismissedFor(null)}>Restore API reminder</button></div>;
 if(!shouldRemindApi(requestsOpen,locationActive,status,stale,dismissed))return null;
 return <section className="api-performance-reminder" aria-label="Performance connection reminder"><div role="status"><strong>Before you perform — connect MidiBard2 Alpha API</strong><p>{status.source==='api'?'API updates are reconnecting. Check the connection in Setup.':'Your API is off. Connect it to keep Now Playing up to date.'}</p></div><div className="api-reminder-actions"><button type="button" className="primary-button" onClick={onSetup}>Connect API</button><button type="button" className="edit-button" onClick={()=>setDismissedFor(showReset)}>Perform without API</button></div></section>;
}
