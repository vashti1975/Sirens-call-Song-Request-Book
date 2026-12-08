import {AsyncLocalStorage} from 'node:async_hooks';
const reads=new AsyncLocalStorage<Map<string,Promise<unknown>>>();
// GET-only, request-local reuse. No shared caches or private data across visitors.
export function withReadCache<T>(work:()=>T):T{return reads.run(new Map(),work);}
export function readOnce<T>(key:string,load:()=>Promise<T>):Promise<T>{const cache=reads.getStore();if(!cache)return load();let value=cache.get(key);if(!value){value=load();cache.set(key,value);}return value as Promise<T>;}
