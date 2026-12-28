import type {PlayingLocation} from './playing-location';
import {locationText} from './playing-location';
export type PopupStart={id:string;armedAt:number;location:string};
const marker='popup-announcement-session';
export const popupArmWindow=60*60_000;
export function isPopup(location:PlayingLocation|null){return !!location&&(location.performanceType??(location.kind==='venue'?'venue':'popup'))==='popup'}
export async function armPopup(db:D1Database,location:PlayingLocation|null,now=Date.now()){
 if(!isPopup(location)){await db.prepare('DELETE FROM show_state WHERE id=?').bind(marker).run();return}
 // Re-saving a location, including across tabs, reuses the current performance.
 const value=JSON.stringify({id:crypto.randomUUID(),armedAt:now});
 await db.prepare("INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id WHERE COALESCE(json_extract(show_state.show_id,'$.armedAt'),0)<=?").bind(marker,value,now-popupArmWindow).run();
}
export async function readPopup(db:D1Database,location:PlayingLocation|null,playing:boolean,now=Date.now()):Promise<PopupStart|null>{
 if(!playing||!location||!isPopup(location))return null;
 const row=await db.prepare('SELECT show_id FROM show_state WHERE id=?').bind(marker).first<{show_id:string}>();
 if(!row)return null;
 try{const p=JSON.parse(row.show_id);
 if(!/^[a-f0-9-]{36}$/.test(p.id)||!Number.isSafeInteger(p.armedAt)||p.armedAt>now||now-p.armedAt>=popupArmWindow)return null;
 const label=locationText(location).trim().slice(0,600);
 return label?{id:p.id,armedAt:p.armedAt,location:label}:null;
 }catch{return null}
}
