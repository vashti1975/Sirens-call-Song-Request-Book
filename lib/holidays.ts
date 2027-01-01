import { env } from "cloudflare:workers";
import type { Song } from "./songs";
import { holidays, musicSections, sectionEnabled, type MusicSection, type HolidaySettings } from "./holiday-types";
export { holidays, musicSections, type MusicSection, type HolidaySettings } from "./holiday-types";
// Read the switches in the same transaction as an edit so the reply
// describes the state that actually committed, including a new solo set.
const settingsQuery=()=>env.DB!.prepare("SELECT id,show_id AS value FROM show_state WHERE id LIKE 'holiday-%'")
export const regularSections=musicSections.filter(h=>h!=='Normal music'&&!holidays.includes(h as typeof holidays[number]))
const genres=JSON.stringify(regularSections)
function fromRows(results:{id:string;value:string}[]):HolidaySettings {
 const rows=new Map(results.map(r=>[r.id,r.value]))
 const settings=Object.fromEntries(musicSections.map(h=>{
  const value=rows.get('holiday-'+h)
  return [h,holidays.includes(h as typeof holidays[number])?value==='on':value!=='off']
 })) as HolidaySettings
 // An old empty selection stays hidden until the owner chooses to turn it on.
 if(!regularSections.some(name=>settings[name]))settings['Normal music']=false
 return settings
}
export async function holidaySettings(): Promise<HolidaySettings> {
 return fromRows((await settingsQuery().all<{id:string;value:string}>()).results)
}
// Read the mix inside the same transaction as the toggle. Missing rows are on.
const emptyMix=`NOT EXISTS (
 SELECT 1 FROM json_each(?) AS genre
 LEFT JOIN show_state AS saved ON saved.id='holiday-' || genre.value
 WHERE COALESCE(saved.show_id,'on')<>'off'
)`
export async function setHolidayEnabled(holiday:MusicSection,enabled:boolean,onlyRegular=false,allRegular=false) {
 const put=(name:MusicSection,on:boolean)=>env.DB!.prepare(
  "INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id"
 ).bind('holiday-'+name,on?'on':'off')
 const changes=[]
 if(enabled&&regularSections.includes(holiday)){
  // An older tab may not know that the mix was paused. Check the stored
  // switch before reopening it, in the same transaction as the selection.
  // Include genres with no saved row: they would otherwise default to on.
  changes.push(env.DB!.prepare(`
   INSERT INTO show_state(id,show_id)
   SELECT 'holiday-' || value,'off' FROM json_each(?)
   WHERE value<>? AND (?=1 OR EXISTS (
    SELECT 1 FROM show_state WHERE id='holiday-Normal music' AND show_id='off'
   ))
   ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id
  `).bind(genres,holiday,onlyRegular?1:0))
  changes.push(put('Normal music',true))
 }
 if(enabled&&holiday==='Normal music'){
  changes.push(env.DB!.prepare(`
   INSERT INTO show_state(id,show_id)
   SELECT 'holiday-' || value,'on' FROM json_each(?)
   WHERE (?=1 OR ${emptyMix})
   ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id
  `).bind(genres,allRegular?1:0,genres))
 }
 changes.push(put(holiday,enabled))
 if(!enabled&&regularSections.includes(holiday)){
  changes.push(env.DB!.prepare(`
   INSERT INTO show_state(id,show_id)
   SELECT 'holiday-Normal music','off' WHERE ${emptyMix}
   ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id
  `).bind(genres))
 }
 const results=await env.DB!.batch([...changes,settingsQuery()])
 return fromRows(results[changes.length].results as {id:string;value:string}[])
}
export async function disabledSongs():Promise<string[]> {
 const {results}=await env.DB!.prepare("SELECT substr(id,19) AS songId FROM show_state WHERE id LIKE 'song-availability-%' AND show_id='off'").all<{songId:string}>();
 return results.map(r=>r.songId);
}
export async function setSongEnabled(id:string,enabled:boolean) {
 await env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind('song-availability-'+id,enabled?'on':'off').run();
}
export function holidayVisible(song:Song,settings:HolidaySettings,disabled:ReadonlySet<string>=new Set()) {
 return sectionEnabled(song,settings)&&!disabled.has(song.id);
}
// Check current set assignment, the master switch, per-set switch, and per-song
// switch in the accepting INSERT so stale pages cannot bypass availability.
const assignedSet="COALESCE((SELECT song_set FROM song_edits WHERE id=?),?)";
export const holidayRequestCondition = "COALESCE((SELECT show_id FROM show_state WHERE id='holiday-'||CASE WHEN "+assignedSet+" IN ('Halloween','Christmas') THEN "+assignedSet+" ELSE 'Normal music' END),CASE WHEN "+assignedSet+" IN ('Halloween','Christmas') THEN 'off' ELSE 'on' END)='on' AND COALESCE((SELECT show_id FROM show_state WHERE id='holiday-'||"+assignedSet+"),'on')='on' AND COALESCE((SELECT show_id FROM show_state WHERE id='song-availability-'||?),'on')='on'";
