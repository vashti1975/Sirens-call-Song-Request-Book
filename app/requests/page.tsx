import {passportOrigin} from "../../lib/passport-config";
import {rewardsEnabled} from "../../lib/rewards-settings";
export const dynamic="force-dynamic";
import RequesterSongbook from "../requester-songbook";
export default async function RequestsPage(){return <RequesterSongbook rewards={await rewardsEnabled()} passportUrl={passportOrigin()}/>;}
