import {z} from 'zod';

export const apiConnectionSchema=z.object({
 url:z.string().max(500).transform(value=>value.trim()).refine(value=>{
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.pathname==='/'&&/^[a-z0-9-]+\.trycloudflare\.com$/.test(u.hostname);}catch{return false;}
 },'Use the HTTPS Cloudflare tunnel address from MidiBard Remote Control, without a token or page path.'),
 token:z.string().trim().min(1).max(1024).refine(value=>!/[\r\n\0]/.test(value),'Invalid API token.'),
});
export type ApiConnection=z.infer<typeof apiConnectionSchema>;
// Remote Control contract checked against ZuneBardAlpha 1.15.0.176.
export const apiLoadPlaybackSchema=z.object({playbackId:z.string().uuid(),fileName:z.string().min(1).max(500),durationMs:z.number().finite().nonnegative(),started:z.enum(['solo','ensemble']).nullish()});
export type ApiLoadedPlayback=z.infer<typeof apiLoadPlaybackSchema>;
export const nowPlayingSchema=z.object({playbackId:z.string().uuid(),fileName:z.string().min(1).max(500),positionMs:z.number().nonnegative(),durationMs:z.number().nonnegative(),songName:z.string().nullable().optional(),artist:z.string().nullable().optional()});
export const apiStatusSchema=z.object({latestEventSequence:z.number().int().nonnegative(),playback:z.object({state:z.enum(['idle','ready','playing','paused','completed']),nowPlaying:nowPlayingSchema.nullable()}),controls:z.object({canLoad:z.boolean(),canPlay:z.boolean(),canPause:z.boolean(),canStop:z.boolean(),canPrevious:z.boolean(),canNext:z.boolean(),canStartEnsemble:z.boolean()})});
export type ApiStatus=z.infer<typeof apiStatusSchema>;
const optionalSongText=z.string().max(1000).nullish().transform(value=>value??'');
export const playlistSongSchema=z.object({songId:z.number().int().positive(),fileName:z.string().min(1).max(500),name:optionalSongText,artist:optionalSongText,durationMs:z.number().finite().nonnegative(),isValid:z.boolean()});
export const apiPlaylistSchema=z.object({id:z.number().int(),name:z.string(),songs:z.array(playlistSongSchema).max(20000)});
export type ApiPlaylist=z.infer<typeof apiPlaylistSchema>&{issues?:string[]};
const playlistEnvelopeSchema=z.object({id:z.number().int().positive(),name:z.string().max(1000),songs:z.array(z.unknown()).max(20000)});
const playlistFieldLabels:Record<string,string>={id:'playlist ID',name:'title',songs:'song list',songId:'song ID',fileName:'filename',artist:'artist',durationMs:'song length',isValid:'file validity'};
function playlistIssue(error:z.ZodError){return [...new Set(error.issues.map(issue=>playlistFieldLabels[String(issue.path[0])]||'playlist data'))].join(', ');}
// Missing descriptive text may fall back to the filename. Bad individual rows
// are reported rather than preventing every other song from being imported.
export function readApiPlaylist(value:unknown):ApiPlaylist{
 const envelope=playlistEnvelopeSchema.safeParse(value);
 if(!envelope.success)throw new MidiBardApiError(`MidiBard's playlist could not be read: missing or invalid ${playlistIssue(envelope.error)}. The playback connection can stay open.`);
 const songs:z.infer<typeof playlistSongSchema>[]=[],issues:string[]=[];
 envelope.data.songs.forEach((row,index)=>{const parsed=playlistSongSchema.safeParse(row);if(parsed.success)songs.push(parsed.data);else issues.push(`Song ${index+1}: skipped because MidiBard returned missing or invalid ${playlistIssue(parsed.error)}.`);});
 if(envelope.data.songs.length&&!songs.length)throw new MidiBardApiError(`None of the ${envelope.data.songs.length} playlist entries could be read. ${issues[0]} The playback connection can stay open.`);
 return {...envelope.data,songs,issues};
}
export const apiPlaylistsSchema=z.object({playlists:z.array(z.object({id:z.number().int(),name:z.string(),songCount:z.number().int().nonnegative(),isCurrent:z.boolean()}))});
export type ApiPlaylists=z.infer<typeof apiPlaylistsSchema>['playlists'];
// Select only the saved location. Never return MidiBard's private queue/settings.
export const apiLocationSchema=z.object({settings:z.object({performanceLocation:z.string().trim().max(120).refine(value=>!/[\u0000-\u001f\u007f]/.test(value)).nullish()})});
export class MidiBardApiError extends Error{constructor(message:string,public status=502,public code?:string){super(message);}}

// The hosted songbook uses MidiBard's own Cloudflare tunnel. Credentials are
// sent only in Authorization, never in a URL, redirect, database or log.
export async function callMidiBard(connection:ApiConnection,path:string,body?:object){
 let response:Response;
 try{response=await fetch(new URL(path,connection.url),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+connection.token,'Cache-Control':'no-cache, no-store',Pragma:'no-cache',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(10000)});}
 catch(error){
  const raw=error instanceof Error?error.message:'Unknown connection failure';
  const name=error instanceof Error?error.name:'Error';
  const reason=name==='AbortError'||name==='TimeoutError'?'timeout':/invalid redirect value|not implemented|unsupported|RequestInitializerDict/i.test(raw)?'runtime':/redirect/i.test(raw)?'redirect':'network';
  // Preserve the transport failure without logging the token, URL or headers.
  const detail=raw.split(connection.token).join('[redacted]').replace(/Bearer\s+[^\s"'<>]+/gi,'Bearer [redacted]').replace(/https?:\/\/[^\s"'<>]+/gi,'[remote address]').replace(/[A-Za-z0-9_+=\/-]{24,}/g,'[redacted]').slice(0,240);
  console.error('MidiBard API connection failed',{reason,name:name.replace(/[^A-Za-z]/g,'').slice(0,40),detail});
  const message=reason==='timeout'?'MidiBard did not respond within 10 seconds. Check that the game and its tunnel are running, then try again.':reason==='redirect'?'The MidiBard address redirected the API request. Copy the current Controller tunnel address again.':reason==='runtime'?'The songbook hosting service rejected the connection request. This needs a website correction; your MidiBard settings are kept.':'Could not reach MidiBard. Keep FFXIV, Remote Control and its Cloudflare tunnel running.';
  throw new MidiBardApiError(message);
 }
 // The deployed Worker supports manual redirects. Inspect the response without
 // following Location, so an API token is never forwarded to another address.
 if(response.status>=300&&response.status<400)throw new MidiBardApiError('The MidiBard address returned a redirect. Copy the current Controller tunnel address again.');
 if(!response.ok){
  if(response.status===401)throw new MidiBardApiError('MidiBard did not accept the API token. Copy the Remote Control token again.',401);
  if(response.status===409)throw new MidiBardApiError('MidiBard playback changed or that control is unavailable. Refresh and try again.',409);
  if([502,503,504,521,522,523,524,530].includes(response.status))throw new MidiBardApiError('MidiBard’s tunnel is unavailable. If plugins are disabled after a game update, wait for Dalamud and MidiBard to return, then check the current Remote Control tunnel address.');
  throw new MidiBardApiError('MidiBard could not complete the request. Check Remote Control and the selected playlist.');
 }
 if(response.status===204)return null;
 try{return await response.json();}catch{const target=new URL(path,connection.url).pathname==='/api/v1/playlist'?'playlist':'API';throw new MidiBardApiError(`MidiBard returned unreadable ${target} data${response.headers.get('Content-Type')?.includes('text/html')?' (a web page instead of song data)':''}. Retry the request; you do not need to play each song.`);}
}

export type ApiPlaybackMemory={fileName?:string|null;remoteId:string|null;eventId:string|null;state:string;positionMs:number;showId:string;source:string;active:number};
export function apiPlaybackTransition(previous:ApiPlaybackMemory,status:ApiStatus,fileChanged=false){
 const current=status.playback.nowPlaying,playing=status.playback.state==='playing';
 const rewind=!!current&&previous.positionMs>3000&&current.positionMs<3000&&current.positionMs<previous.positionMs-3000;
 const newStart=playing&&!!current&&(fileChanged||current.playbackId!==previous.remoteId||['idle','completed','ready'].includes(previous.state)||rewind);
 // A null eventId is the baseline taken while connecting during a song.
 return {current,playing,newStart,send:!!current&&(newStart||!!previous.eventId&&current.playbackId===previous.remoteId)};
}
