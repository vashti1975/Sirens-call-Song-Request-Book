import { env } from "cloudflare:workers";
import type { Song } from "./songs";
import { holidays, musicSections, type MusicSection, type HolidaySettings } from "./holiday-types";
export { holidays, musicSections, type MusicSection, type HolidaySettings } from "./holiday-types";
export async function holidaySettings(): Promise<HolidaySettings> {
 const {results}=await env.DB!.prepare("SELECT id,show_id AS value FROM show_state WHERE id IN ('holiday-Halloween','holiday-Christmas','holiday-Normal music')").all<{id:string;value:string}>();
 return Object.fromEntries(musicSections.map(h=>{const value=results.find(r=>r.id==='holiday-'+h)?.value;return [h,h==='Normal music'?value!=='off':value==='on'];})) as HolidaySettings;
}
export async function setHolidayEnabled(holiday:MusicSection,enabled:boolean) {
 await env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind('holiday-'+holiday,enabled?'on':'off').run();
}
export function holidayVisible(song:Song,settings:HolidaySettings) {
 return settings[holidays.includes(song.set as typeof holidays[number])?song.set as typeof holidays[number]:"Normal music"];
}
// Check saved song assignment and visibility in the accepting INSERT as well.
export const holidayRequestCondition = "COALESCE((SELECT show_id FROM show_state WHERE id='holiday-'||CASE WHEN COALESCE((SELECT song_set FROM song_edits WHERE id=?),?) IN ('Halloween','Christmas') THEN COALESCE((SELECT song_set FROM song_edits WHERE id=?),?) ELSE 'Normal music' END),CASE WHEN COALESCE((SELECT song_set FROM song_edits WHERE id=?),?) IN ('Halloween','Christmas') THEN 'off' ELSE 'on' END)='on'";
