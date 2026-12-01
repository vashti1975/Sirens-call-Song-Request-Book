import type {ApiPlaylist} from './midibard-api';
import type {Song} from './songs';
import {fileKey,matchSong} from './midibard';
import {songKey} from './show';

export function planApiLengths(playlist:ApiPlaylist,songs:Song[],aliases:Map<string,string>,blocked:Set<string>){
 const lengths=new Map<string,number>(),issues:string[]=[...(playlist.issues||[])];
 for(const entry of playlist.songs){
  const label=entry.name||entry.fileName,key=fileKey(entry.fileName);
  if(blocked.has(key)){issues.push(`${label}: ignored or waiting for a manual match.`);continue;}
  if(!entry.isValid||entry.durationMs<=0||entry.durationMs>86400000){issues.push(`${label}: no valid song length in MidiBard.`);continue;}
  const saved=aliases.get(key),byFile=matchSong(entry.fileName,songs,saved);
  const byMetadata=entry.name?matchSong(entry.artist?entry.name+' - '+entry.artist:entry.name,songs):undefined;
  if(!saved&&byFile&&byMetadata&&songKey(byFile)!==songKey(byMetadata)){issues.push(`${label}: filename and song details disagree; choose a saved match first.`);continue;}
  const song=byFile||byMetadata;
  if(!song){issues.push(`${label}: no clear songbook match.`);continue;}
  const group=songKey(song),seconds=Math.ceil(entry.durationMs/1000),old=lengths.get(group);
  if(old&&old!==seconds)issues.push(`${label}: different arrangement lengths; the longest was kept.`);
  lengths.set(group,Math.max(old||0,seconds));
 }
 const existing=new Map<string,number>();
 for(const song of songs)if(song.durationSeconds)existing.set(songKey(song),Math.max(existing.get(songKey(song))||0,song.durationSeconds));
 for(const [key,seconds] of lengths){const old=existing.get(key);if(old&&old!==seconds){issues.push(`${songs.find(s=>songKey(s)===key)?.title}: existing length differs; the longest was kept.`);lengths.set(key,Math.max(old,seconds));}}
 const updates=songs.filter(song=>lengths.has(songKey(song))).map(song=>({songId:song.id,seconds:lengths.get(songKey(song))!}));
 return {updates,matched:lengths.size,issues};
}
