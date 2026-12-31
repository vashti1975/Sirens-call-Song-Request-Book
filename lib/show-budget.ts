import {env} from 'cloudflare:workers';
import {currentShow,songKey} from './show';
import type {Song} from './songs';
import {catalog} from './catalog';
import {fileKey} from './midibard';
const defaultBufferMinutes=5;
export const maxBufferMinutes=10;
export type ShowBudget={enabled:boolean;bufferMinutes:number;limitSeconds:number;playedSeconds:number;queuedSeconds:number;totalSeconds:number;remainingSeconds:number;unknownPlayed:number;unknownQueued:number;knownSongs:number;pendingKeys:string[];pendingSeconds:Record<string,number>};
export type RequestFit='ok'|'length-needed'|'full';
export const budgetRevisionCondition="COALESCE((SELECT revision FROM request_budget_revision WHERE id='current'),0)=?";
export async function currentBudgetRevision(){return (await env.DB!.prepare("SELECT revision FROM request_budget_revision WHERE id='current'").first<{revision:number}>())?.revision??0;}
function hourSettings(results:{id:string;value:string}[]){
 const saved=Number(results.find(r=>r.id==='show-buffer-minutes')?.value);
 const bufferMinutes=Number.isInteger(saved)&&saved>=0&&saved<=maxBufferMinutes?saved:defaultBufferMinutes;
 return {enabled:results.some(r=>r.id==='hour-limit'&&r.value==='on'),bufferMinutes,limitSeconds:(60-bufferMinutes)*60};
}
export async function setShowBuffer(minutes:number){
 // The established revision triggers cover hour-limit but predate this preference.
 // A concurrent submission must retry against the new limit before it can commit.
 await env.DB!.batch([
  env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES ('show-buffer-minutes',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(String(minutes)),
  env.DB!.prepare("INSERT INTO request_budget_revision(id,revision) VALUES ('current',1) ON CONFLICT(id) DO UPDATE SET revision=revision+1"),
 ]);
}
export async function setHourLimit(enabled:boolean){await env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES ('hour-limit',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(enabled?'on':'off').run();}
export async function showBudget(songs:Song[],selectedShowId?:string,historySongs?:Song[]):Promise<ShowBudget>{
 return (await showPlan(songs,selectedShowId,historySongs)).budget;
}

// Use the same ordered, unfulfilled requests for Playing Next and the time limit.
// Keep the private list out of both the public budget and the owner's budget.
export async function showPlan(songs:Song[],selectedShowId?:string,historySongs?:Song[]){
 const waitingIds=new Set<string>();
 const showId=selectedShowId??await currentShow();
 const available=new Set(songs.map(s=>s.id));
 const byId=new Map((historySongs??await catalog({includeRemoved:true})).map(s=>[s.id,s]));
 // Read the plays, pending requests and limit in one snapshot. An event
 // arriving halfway through separate reads could disappear from both totals.
 const db=env.DB!
 type Snapshot=
  | {kind:'ignore'|'setting';id:string;value:string}
  | {kind:'midi';songId:string|null;value:string;createdAt:number}
  | {kind:'manual'|'legacy'|'waiting';id:string;songId:string;createdAt:number}
 const {results}=await db.prepare(`
  -- Keep each compound SELECT below the D1 term limit while reading
  -- settings, plays and queue within the same statement.
  WITH options(kind,id,songId,createdAt,value) AS (
  SELECT 'ignore',file_key,NULL,NULL,NULL
    FROM midibard_ignored_files
  UNION ALL SELECT 'setting',id,NULL,NULL,show_id FROM show_state WHERE id IN ('hour-limit','show-buffer-minutes')
  ), plays(kind,id,songId,createdAt,value) AS (
  SELECT 'midi',NULL,song_id,created_at,file_name FROM midibard_events WHERE show_id=?
  UNION ALL SELECT 'manual',NULL,song_id,created_at,NULL FROM show_manual_plays WHERE show_id=?
  UNION ALL SELECT 'legacy',NULL,song_id,0,NULL FROM show_plays WHERE show_id=?
  ), requests(kind,id,songId,createdAt,value) AS (
  SELECT 'legacy',NULL,song_id,MAX(played_at),NULL FROM listener_requests WHERE show_id=? AND played_at IS NOT NULL GROUP BY song_id
  UNION ALL SELECT 'waiting',id,song_id,created_at,NULL FROM listener_requests WHERE show_id=? AND played_at IS NULL
  )
  SELECT * FROM options UNION ALL SELECT * FROM plays UNION ALL SELECT * FROM requests
  ORDER BY createdAt, id
 `).bind(showId,showId,showId,showId,showId).all<Snapshot>()
 const ignoredKeys=new Set<string>()
 const settingsRows:{id:string;value:string}[]=[]
 const midi:{songId:string|null;file:string;createdAt:number}[]=[]
 type Play={songId:string;createdAt:number}
 const manual:Play[]=[],legacy:Play[]=[],waiting:(Play&{id:string})[]=[]
 for(const row of results){
  switch(row.kind){
   case 'setting': settingsRows.push(row);break
   case 'ignore': ignoredKeys.add(row.id);break
   case 'midi': midi.push({...row,file:row.value});break
   case 'manual': manual.push(row);break
   case 'legacy': legacy.push(row);break
   case 'waiting': waiting.push(row);break
  }
 }
 const waitingRequests=new Map<string,string>()
 let playedSeconds=0,queuedSeconds=0,unknownPlayed=0,unknownQueued=0;
 const counted=new Set<string>(),pending=new Map<string,Song|undefined>(),lastPlayed=new Map<string,number>();
 function countPlayed(id:string|null){const song=id?byId.get(id):undefined;if(song)counted.add(songKey(song));if(song?.durationSeconds)playedSeconds+=song.durationSeconds;else unknownPlayed++;}
 for(const row of [...midi.filter(r=>r.songId||!ignoredKeys.has(fileKey(r.file))),...manual]){countPlayed(row.songId);const song=row.songId?byId.get(row.songId):undefined;if(song)lastPlayed.set(songKey(song),Math.max(lastPlayed.get(songKey(song))??0,row.createdAt));}
 // A later click on a duplicate request is a completion, not a new performance.
 // Only use legacy completion times for arrangements without recorded plays.
 const recorded=new Set(lastPlayed.keys());
 for(const row of legacy){
  const song=byId.get(row.songId),key=song?songKey(song):row.songId;
  if(recorded.has(key))continue;
  if(row.createdAt)lastPlayed.set(key,Math.max(lastPlayed.get(key)??0,row.createdAt));
  if(counted.has(key))continue;
  countPlayed(row.songId);
  counted.add(key);
 }
 // Several listeners requesting the same arrangement reserve one performance.
 for(const row of waiting){
  if(!available.has(row.songId))continue;
  const song=byId.get(row.songId),key=song?songKey(song):row.songId;
  if((lastPlayed.get(key)??-1)>=row.createdAt)continue;
  waitingIds.add(row.songId);
  waitingRequests.set(row.id,row.songId);
  // One performance covers duplicate listings. Reserve the longest requested
  // version, and keep unknown lengths unknown regardless of request order.
  const prior=pending.get(key);
  if(!pending.has(key)||(prior?.durationSeconds&&(!song?.durationSeconds||song.durationSeconds>prior.durationSeconds)))pending.set(key,song);
 }
 for(const song of pending.values()){if(song?.durationSeconds)queuedSeconds+=song.durationSeconds;else unknownQueued++;}
 const totalSeconds=playedSeconds+queuedSeconds;
 const settings=hourSettings(settingsRows);
 const budget:ShowBudget={...settings,playedSeconds,queuedSeconds,totalSeconds,remainingSeconds:Math.max(0,settings.limitSeconds-totalSeconds),unknownPlayed,unknownQueued,knownSongs:songs.filter(s=>!!s.durationSeconds).length,pendingKeys:[...pending.keys()],
  pendingSeconds:Object.fromEntries([...pending].map(([key,s])=>[key,s?.durationSeconds??0]))};
 return {budget,waitingIds,waitingRequests,pending,lastPlayed};
}
function extraTime(song:Song,budget:ShowBudget){
 return Math.max(0,(song.durationSeconds??0)-(budget.pendingSeconds[songKey(song)]??0));
}
export function requestFit(song:Song,budget:ShowBudget):RequestFit{
 if(!budget.enabled)return 'ok';
 if(budget.unknownPlayed||budget.unknownQueued||!song.durationSeconds)return 'length-needed';
 if(budget.remainingSeconds<=0)return 'full';
 return extraTime(song,budget)<=budget.remainingSeconds?'ok':'full';
}
export function publicBudget(songs:Song[],budget:ShowBudget){
 // Expose only the time a visible choice adds to the queue, never the owner’s
 // reservation keys or identities of the listeners who requested the song.
 return {
  enabled:budget.enabled,
  remainingSeconds:budget.remainingSeconds,
  checkingLengths:!!(budget.unknownPlayed||budget.unknownQueued),
  fit:Object.fromEntries(songs.map(s=>[s.id,requestFit(s,budget)])),
  ...(budget.enabled?{additionalSeconds:Object.fromEntries(songs.filter(s=>s.durationSeconds).map(s=>[s.id,extraTime(s,budget)]))}:{}),
 };
}
export type PublicBudget=ReturnType<typeof publicBudget>;
