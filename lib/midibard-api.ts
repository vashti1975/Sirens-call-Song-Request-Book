import {z} from 'zod';

export const apiConnectionSchema=z.object({
 url:z.string().max(500).transform(value=>value.trim()).refine(value=>{
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.pathname==='/'&&/^[a-z0-9-]+\.trycloudflare\.com$/.test(u.hostname);}catch{return false;}
 },'Use the HTTPS Cloudflare tunnel address from MidiBard Remote Control, without a token or page path.'),
 token:z.string().trim().min(1).max(1024).refine(value=>!/[\r\n\0]/.test(value),'Invalid API token.'),
});
export type ApiConnection=z.infer<typeof apiConnectionSchema>;
export const nowPlayingSchema=z.object({playbackId:z.string().uuid(),fileName:z.string().min(1).max(500),positionMs:z.number().nonnegative(),durationMs:z.number().nonnegative(),songName:z.string().nullable().optional(),artist:z.string().nullable().optional()});
export const apiStatusSchema=z.object({latestEventSequence:z.number().int().nonnegative(),playback:z.object({state:z.enum(['idle','ready','playing','paused','completed']),nowPlaying:nowPlayingSchema.nullable()}),controls:z.object({canLoad:z.boolean(),canPlay:z.boolean(),canPause:z.boolean(),canStop:z.boolean(),canPrevious:z.boolean(),canNext:z.boolean(),canStartEnsemble:z.boolean()})});
export type ApiStatus=z.infer<typeof apiStatusSchema>;
export const playlistSongSchema=z.object({songId:z.number().int().positive(),fileName:z.string().max(500),name:z.string().max(1000),artist:z.string().max(1000),durationMs:z.number().finite().nonnegative(),isValid:z.boolean()});
export const apiPlaylistSchema=z.object({id:z.number().int(),name:z.string(),songs:z.array(playlistSongSchema).max(20000)});
export type ApiPlaylist=z.infer<typeof apiPlaylistSchema>;
export const apiPlaylistsSchema=z.object({playlists:z.array(z.object({id:z.number().int(),name:z.string(),songCount:z.number().int().nonnegative(),isCurrent:z.boolean()}))});
export type ApiPlaylists=z.infer<typeof apiPlaylistsSchema>['playlists'];
export class MidiBardApiError extends Error{constructor(message:string,public status=502){super(message);}}

// The hosted songbook uses MidiBard's own Cloudflare tunnel. Credentials are
// sent only in Authorization, never in a URL, redirect, database or log.
export async function callMidiBard(connection:ApiConnection,path:string,body?:object){
 let response:Response;
 try{response=await fetch(new URL(path,connection.url),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+connection.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});}
 catch{throw new MidiBardApiError('Could not reach MidiBard. Keep FFXIV, Remote Control and its Cloudflare tunnel running.');}
 if(!response.ok){
  if(response.status===401)throw new MidiBardApiError('MidiBard did not accept the API token. Copy the Remote Control token again.',401);
  if(response.status===409)throw new MidiBardApiError('MidiBard playback changed or that control is unavailable. Refresh and try again.',409);
  throw new MidiBardApiError('MidiBard could not complete the request. Check Remote Control and the selected playlist.');
 }
 if(response.status===204)return null;
 try{return await response.json();}catch{throw new MidiBardApiError('MidiBard returned an unexpected response. Update MidiBard2 Alpha and try again.');}
}

export type ApiPlaybackMemory={remoteId:string|null;eventId:string|null;state:string;positionMs:number;showId:string;source:string;active:number};
export function apiPlaybackTransition(previous:ApiPlaybackMemory,status:ApiStatus){
 const current=status.playback.nowPlaying,playing=status.playback.state==='playing';
 const rewind=!!current&&previous.positionMs>3000&&current.positionMs<3000&&current.positionMs<previous.positionMs-3000;
 const newStart=playing&&!!current&&(current.playbackId!==previous.remoteId||['idle','completed','ready'].includes(previous.state)||rewind);
 // A null eventId is the baseline taken while connecting during a song.
 return {current,playing,newStart,send:!!current&&(newStart||!!previous.eventId&&current.playbackId===previous.remoteId)};
}
