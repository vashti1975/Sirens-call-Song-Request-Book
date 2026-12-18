import type {ConnectionStatus} from './connection-status';

export function performanceActive(requestsOpen:boolean|null,locationActive:boolean|null){
 return requestsOpen===true||locationActive===true;
}
export function apiConnected(status:ConnectionStatus|null,stale:boolean){
 return !stale&&status?.source==='api'&&status.state==='working';
}
export function shouldRemindApi(requestsOpen:boolean|null,locationActive:boolean|null,status:ConnectionStatus|null,stale:boolean,companionOnly:boolean){
 return performanceActive(requestsOpen,locationActive)&&!!status&&!stale&&!apiConnected(status,stale)&&!companionOnly;
}
