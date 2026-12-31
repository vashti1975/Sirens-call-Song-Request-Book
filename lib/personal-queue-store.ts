import {env} from 'cloudflare:workers';
import {catalog} from './catalog';
import {listenerUserId} from './listener';
import {currentShow} from './show';
import {showPlan} from './show-budget';
import {optionalRead} from './optional-read';
import {livePlayback,playbackState} from './playback';
import {readConnectionState} from './connection-state';
import {personalQueue,type QueueRow,type QueueTiming} from './personal-queue';
async function apiClock(){
 return env.DB!.prepare("SELECT p.state,p.event_id AS eventId,p.show_id AS showId,p.position_ms AS positionMs,h.last_seen AS lastSeen FROM midibard_api_playback p LEFT JOIN midibard_api_health h ON h.id=p.id WHERE p.id='owner'").first<{state:string;eventId:string|null;showId:string;positionMs:number;lastSeen:number|null}>()
}
export async function readPersonalQueue(request:Request){
 const userId=await listenerUserId(),visitor=request.headers.get('cookie')?.match(/(?:^|; )songbook_listener=([0-9a-f-]{36})(?:;|$)/)?.[1]??null;
 if(!userId&&!visitor)return {entries:[]};
 const showId=await currentShow();
 const {results:rows}=await env.DB!.prepare('SELECT id,song_id AS songId,created_at AS createdAt,user_id AS userId,visitor FROM listener_requests WHERE show_id=? AND played_at IS NULL ORDER BY created_at,id').bind(showId).all<QueueRow>()
 if(!rows.some(r=>userId?r.userId===userId:!r.userId&&r.visitor===visitor))return {entries:[]}
 const songs=await catalog()
 const [plan,connection,playback]=await Promise.all([
  showPlan(songs,showId),
  optionalRead(readConnectionState(),null),
  optionalRead(playbackState(),undefined),
 ])
 const now=Date.now();let timing:QueueTiming={available:false,minimum:0,maximum:0};
 if(connection?.state==='working'&&playback!==undefined){
  const isApi=connection.source==='api';
  const api=isApi?await optionalRead(apiClock(),null):null;
  if(livePlayback(playback,showId,now)){
   const duration=songs.find(song=>song.id===playback?.songId)?.durationSeconds;
   if(duration){
    if(isApi&&api?.eventId===playback?.eventId&&api?.showId===showId&&api.state==='playing'&&api.lastSeen){
     const remaining=Math.max(0,duration-api.positionMs/1000-(now-api.lastSeen)/1000);timing={available:true,minimum:remaining,maximum:remaining};
    }else if(!isApi)timing={available:true,minimum:0,maximum:duration};
   }
  }else if(isApi?api?.showId===showId&&['idle','ready','completed'].includes(api.state):!playback||playback.showId!==showId||!playback.playing){
   timing={available:true,minimum:0,maximum:0};
  }
 }
 return {entries:personalQueue(rows.filter(r=>plan.waitingRequests.has(r.id)),songs,{userId,visitor},timing)};
}
