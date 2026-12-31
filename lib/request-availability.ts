import type {PublicBudget,ShowBudget} from "./show-budget";

// The manual switch stays open across automatic pauses. Show the effective
// state on both pages without changing that switch when the limit is reached.
export function requestAvailability(open:boolean|null,budget:PublicBudget|ShowBudget|null,stale:boolean,visibleCount?:number,ownerHasFit?:boolean) {
  if(stale)return {accepting:false,label:"Reconnecting…"};
  if(open===null)return {accepting:false,label:"Checking…"};
  if(!open)return {accepting:false,label:"Requests closed"};
  if(budget?.enabled){
    const unknown="checkingLengths" in budget?budget.checkingLengths:budget.unknownPlayed||budget.unknownQueued;
    if(unknown)return {accepting:false,label:"Requests paused"};
    if(budget.remainingSeconds===0)return {accepting:false,label:"Show full"};
  }
  if(visibleCount===0)return {accepting:false,label:"No songs available"};
  if(budget?.enabled&&("fit" in budget?!Object.values(budget.fit).includes("ok"):ownerHasFit===false)){
    return {accepting:false,label:"No songs fit"};
  }
  return {accepting:true,label:"Requests open"};
}
