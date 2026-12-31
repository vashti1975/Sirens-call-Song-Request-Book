// Bound display-only lookups. Decisions about requests, playback and writes
// still require authoritative state, never a timeout default.
export async function optionalRead<T,U>(read:Promise<T>,fallback:U,ms=2000):Promise<T|U>{
 let timer:ReturnType<typeof setTimeout>|undefined
 try{
  return await Promise.race([read,new Promise<U>(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})])
 }catch{return fallback}finally{clearTimeout(timer)}
}
