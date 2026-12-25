import {rewardsEnabled} from "../../../lib/rewards-settings";
export const dynamic="force-dynamic";
import RequesterSongbook from "../../requester-songbook";
export default async function EmbeddedRequestsPage(){return <RequesterSongbook embedded rewards={await rewardsEnabled()}/>;}
