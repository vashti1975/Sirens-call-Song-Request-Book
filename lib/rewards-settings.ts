import {env} from 'cloudflare:workers';
export const rewardsEnabledCondition="EXISTS(SELECT 1 FROM show_state WHERE id='listener-rewards' AND show_id='on')";
export async function rewardsEnabled():Promise<boolean>{
 return !!await env.DB!.prepare("SELECT id FROM show_state WHERE id='listener-rewards' AND show_id='on'").first();
}
export async function setRewardsEnabled(enabled:boolean){
 await env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES('listener-rewards',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(enabled?'on':'off').run();
}
