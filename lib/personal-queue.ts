import type {Song} from './songs';
import {normalize} from './songs';
export type QueueIdentity={userId:string|null;visitor:string|null};
export type QueueRow={id:string;songId:string;createdAt:number;userId:string|null;visitor:string};
export type QueueTiming={available:boolean;minimum:number;maximum:number};
export type PersonalQueueEntry={id:string;songId:string;title:string;artist:string;position:number;requests:number;minimumWaitSeconds:number|null;maximumWaitSeconds:number|null};
export function personalQueue(rows:QueueRow[],songs:Song[],identity:QueueIdentity,timing:QueueTiming):PersonalQueueEntry[]{
 const byId=new Map(songs.map(song=>[song.id,song])),groups=new Map<string,{duration:number|null;own:QueueRow[]}>();
 for(const row of [...rows].sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id))){
  const song=byId.get(row.songId);if(!song)continue;
  const key=normalize(song.title.trim()+'|'+song.artist.trim());
  const group=groups.get(key)??{duration:song.durationSeconds??null,own:[]};
  group.duration=group.duration&&song.durationSeconds?Math.max(group.duration,song.durationSeconds):null;
  const owned=identity.userId?row.userId===identity.userId:row.userId===null&&!!identity.visitor&&row.visitor===identity.visitor;
  if(owned)group.own.push(row);groups.set(key,group);
 }
 let minimum=timing.minimum,maximum=timing.maximum,known=timing.available,position=0;const result:PersonalQueueEntry[]=[];
 for(const group of groups.values()){
  position++;
  if(group.own.length){const song=byId.get(group.own[0].songId)!;result.push({id:group.own[0].id,songId:song.id,title:song.title,artist:song.artist,position,requests:group.own.length,minimumWaitSeconds:known?Math.max(0,minimum):null,maximumWaitSeconds:known?Math.max(0,maximum):null});}
  if(group.duration){minimum+=group.duration;maximum+=group.duration;}else known=false;
 }
 return result;
}
export function queueWaitLabel(entry:Pick<PersonalQueueEntry,'minimumWaitSeconds'|'maximumWaitSeconds'>){
 const {minimumWaitSeconds:min,maximumWaitSeconds:max}=entry;
 if(min===null||max===null)return 'Wait estimate unavailable';
 if(max===0)return 'Waiting for the next song';
 if(max<60)return 'About a minute or less';
 const low=Math.ceil(min/60),high=Math.ceil(max/60);
 return low===high?`About ${high} min`:low===0?`Within about ${high} min`:`About ${low}–${high} min`;
}
