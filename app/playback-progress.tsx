import {formatDuration} from '../lib/durations';
export default function PlaybackProgress({status}:{status?:{positionSeconds?:number;durationSeconds?:number}}){
 const elapsed=status?.positionSeconds,total=status?.durationSeconds;
 if(elapsed==null||total==null||total<=0)return null;
 return <div className="playback-progress"><progress aria-label="Song playback progress" value={elapsed} max={total}/><small>{formatDuration(Math.floor(elapsed))} / {formatDuration(total)}</small></div>;
}
