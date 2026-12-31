import {catalogRevision} from "../../../lib/catalog-revision";
import { catalog } from "../../../lib/catalog";
import { currentShow, showStatuses } from "../../../lib/show";
import { areRequestsOpen } from "../../../lib/request-settings";
import {showPlan,publicBudget} from "../../../lib/show-budget";
import { currentPlayingLocation } from "../../../lib/playing-location-store";
import { holidaySettings, holidayVisible, disabledSongs } from "../../../lib/holidays";
export const dynamic = "force-dynamic";
export async function GET(request?:Request) {
 const [holidays,allSongs,showId]=await Promise.all([holidaySettings(),catalog({includeRemoved:true}),currentShow()]);
 const disabled=new Set(await disabledSongs());
 const activeSongs=await catalog(),songs=activeSongs.filter(song=>holidayVisible(song,holidays,disabled));
 const statuses=await showStatuses(songs,showId);
 const {budget,waitingIds}=await showPlan(activeSongs,showId,allSongs);
 const visible=new Set(songs.map(song=>song.id));
 const playingNextSongId=Array.from(waitingIds).find(id=>visible.has(id)&&!statuses[id]?.playing)??null;
 const revision=await catalogRevision(songs);
 const compact=request&&new URL(request.url).searchParams.get('mode')==='live',unchanged=compact&&new URL(request!.url).searchParams.get('revision')===revision;
 return Response.json({catalogRevision:revision,holidays,...(!unchanged?{songs}:{}),statuses,playingLocation:await currentPlayingLocation(),playingNextSongId,requestsOpen:await areRequestsOpen(),showLimit:publicBudget(songs,budget)}, {headers:{"Cache-Control":"no-store"}});
}
