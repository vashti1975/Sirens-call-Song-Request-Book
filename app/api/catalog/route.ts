import {catalogRevision} from "../../../lib/catalog-revision";
import { catalog } from "../../../lib/catalog";
import { currentShow, showStatuses, playingNextSongId } from "../../../lib/show";
import { areRequestsOpen } from "../../../lib/request-settings";
import {showBudget,publicBudget} from "../../../lib/show-budget";
import { currentPlayingLocation } from "../../../lib/playing-location-store";
import { holidaySettings, holidayVisible } from "../../../lib/holidays";
export const dynamic = "force-dynamic";
export async function GET(request?:Request) {
 const [holidays,allSongs,showId]=await Promise.all([holidaySettings(),catalog({includeRemoved:true}),currentShow()]);
 const activeSongs=await catalog(),songs=activeSongs.filter(song=>holidayVisible(song,holidays));
 const statuses=await showStatuses(songs,showId);
 const revision=await catalogRevision(songs);
 const compact=request&&new URL(request.url).searchParams.get('mode')==='live',unchanged=compact&&new URL(request!.url).searchParams.get('revision')===revision;
 return Response.json({catalogRevision:revision,holidays,...(!unchanged?{songs}:{}),statuses,playingLocation:await currentPlayingLocation(),playingNextSongId:await playingNextSongId(songs,statuses,showId),requestsOpen:await areRequestsOpen(),showLimit:publicBudget(songs,await showBudget(activeSongs,showId,allSongs))}, {headers:{"Cache-Control":"no-store"}});
}
