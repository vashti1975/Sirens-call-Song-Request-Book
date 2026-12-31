export type PollOptions={interval?:number;hiddenInterval?:number;background?:boolean;maxDelay?:number};
// One outstanding refresh, bounded outage backoff, and immediate return on focus.
export function startPolling(load:()=>Promise<boolean|void>,options:PollOptions={}){
 const interval=options.interval??5000,maxDelay=options.maxDelay??60000;
 let stopped=false,running=false,again=false,failures=0,timer:ReturnType<typeof setTimeout>|undefined;
 const hidden=()=>typeof document!=='undefined'&&document.visibilityState==='hidden';
 function schedule(){if(stopped)return;const delay=Math.min(maxDelay,interval*2**Math.min(failures,5));timer=setTimeout(()=>void run(),hidden()&&!options.background?Math.max(delay,options.hiddenInterval??60000):delay);}
 async function run(){if(stopped)return;if(running){again=true;return;}clearTimeout(timer);running=true;try{const ok=await load();failures=ok===false?failures+1:0;}catch{failures++;}finally{running=false;if(stopped)return;if(again){again=false;void run();}else schedule();}}
 const resume=()=>{if(!hidden())void run();};
 const online=()=>{if(options.background||!hidden())void run();};
 window.addEventListener('online',online);
 window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
 void run();return()=>{stopped=true;clearTimeout(timer);window.removeEventListener('online',online);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
}
export async function fetchWithTimeout(input:RequestInfo|URL,init:RequestInit={}){
 const timeout=AbortSignal.timeout(15000);return fetch(input,{...init,signal:init.signal?AbortSignal.any([init.signal,timeout]):timeout});
}
