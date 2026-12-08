'use client';
import {useEffect,useState} from 'react';
const key='songbook-performance-mode-v1';
export function usePerformanceMode(){
 const [lite,setLite]=useState(false);
 useEffect(()=>{try{const saved=localStorage.getItem(key);setLite(saved?saved==='lite':!!(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData||matchMedia('(prefers-reduced-motion: reduce)').matches);}catch{}},[]);
 return {lite,setLite:(value:boolean)=>{setLite(value);try{localStorage.setItem(key,value?'lite':'full');}catch{}}};
}
export default function PerformanceMode({lite,onChange}:{lite:boolean;onChange:(value:boolean)=>void}){return <div className="performance-mode"><label><input type="checkbox" checked={lite} onChange={event=>onChange(event.target.checked)}/> Performance mode</label><small>Less animation and visual effects. Your stickers and layouts stay saved.</small></div>;}
