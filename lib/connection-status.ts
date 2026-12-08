export type ConnectionStatus={state:'working'|'reconnecting'|'waiting'|'disconnected';source:'api'|'companion'|null;label:string;detail:string;lastSeen:number|null;diagnostic?:{message:string;occurredAt:number}};
export function connectionStatus(value:{apiSelected:boolean;apiLastSeen:number|null;companionPaired:boolean;companionLastSeen:number|null},now=Date.now()):ConnectionStatus{
 if(value.apiSelected){
  const fresh=value.apiLastSeen!==null&&now-value.apiLastSeen<=12000;
  return {state:fresh?'working':'reconnecting',source:'api',label:fresh?'API connected':'API reconnecting',detail:fresh?'Live updates are arriving from MidiBard.':'Retrying API updates. The paired companion can take over after a sustained interruption.',lastSeen:value.apiLastSeen};
 }
 if(value.companionPaired&&value.companionLastSeen!==null&&now-value.companionLastSeen<=20000)return {state:'working',source:'companion',label:'Companion connected',detail:'Your paired companion is sending updates.',lastSeen:value.companionLastSeen};
 if(value.companionPaired)return {state:'waiting',source:'companion',label:'Waiting for companion',detail:'Keep MidiBard and the companion enabled. Companion v1.3.6 checks in between songs. Older versions may send their next update when a song starts.',lastSeen:value.companionLastSeen};
 return {state:'disconnected',source:null,label:'Playback sync disconnected',detail:'Connect the API or pair your companion in connection settings.',lastSeen:null};
}
