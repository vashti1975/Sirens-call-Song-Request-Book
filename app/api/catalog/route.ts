import { catalog } from "../../../lib/catalog";
import { currentShow, showStatuses, playingNextSongId } from "../../../lib/show";
import { areRequestsOpen } from "../../../lib/request-settings";
import {showBudget,publicBudget} from "../../../lib/show-budget";
import { currentPlayingLocation } from "../../../lib/playing-location-store";
import { holidaySettings, holidayVisible } from "../../../lib/holidays";
export const dynamic = "force-dynamic";
export async function GET() {
 const holidays=await holidaySettings(),allSongs=await catalog(),songs=allSongs.filter(s=>holidayVisible(s,holidays)),showId=await currentShow();
 const statuses=await showStatuses(songs,showId);
 return Response.json({holidays,songs,statuses,playingLocation:await currentPlayingLocation(),playingNextSongId:await playingNextSongId(songs,statuses,showId),requestsOpen:await areRequestsOpen(),showLimit:publicBudget(songs,await showBudget(allSongs,showId))}, {headers:{"Cache-Control":"no-store"}});
}
