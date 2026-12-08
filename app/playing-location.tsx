"use client";
import { useEffect, useState } from "react";
import { Copy, MapPin } from "lucide-react";
import { locationPin, locationText, performanceLabel, type PlayingLocation } from "../lib/playing-location";

export default function PlayingAt({value,managed=false}:{value?:PlayingLocation|null;managed?:boolean}={}) {
  const [location, setLocation] = useState<PlayingLocation | null>(null);
  const [message, setMessage] = useState("");
  useEffect(()=>{if(managed)setLocation(value??null);},[managed,value]);
  useEffect(() => {
    if(managed)return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const response = await fetch("/api/location/current", {cache: "no-store"});
        if (!response.ok) return;
        const data = await response.json() as {location: PlayingLocation | null};
        if (active) setLocation(data.location);
      } catch { /* Keep the last shared location during a temporary connection failure. */ }
      finally { pending = false; }
    }
    function resume() { if (document.visibilityState === "visible") void refresh(); }
    void refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", resume); document.removeEventListener("visibilitychange", resume); };
  }, [managed]);
  useEffect(() => { setMessage(""); }, [location?.name, location?.world, location?.dataCenter, location?.address, location?.zone, location?.x, location?.y]);
  if (!location) return null;
  async function copyLocation() {
    try { await navigator.clipboard.writeText(locationText(location!)); setMessage("Location copied"); }
    catch { setMessage("Couldn’t copy. Select the location text to copy it."); }
  }
  return <section id="performance-location" className="playing-at" role="status" aria-live="polite" aria-label="Current performance location" tabIndex={-1}>
    <div className="playing-at-heading"><MapPin size={20} aria-hidden="true"/><strong>Performing at this location now</strong></div>
    <div className="playing-at-details">
      <span className="performance-type">{performanceLabel(location)}</span>
      <p className="playing-at-name">{location.name}</p>
      {(location.world || location.dataCenter) && <p className="location-detail location-world"><span className="sr-only">Data center and world: </span>{[location.dataCenter, location.world].filter(Boolean).join(" / ")}</p>}
      {location.address && <p className="location-detail location-address">{location.address}</p>}
      {location.kind !== "text" && (location.zone !== location.name || location.x !== null) && <p className="location-detail location-pin">{locationPin(location)}</p>}
    </div>
    <button type="button" onClick={copyLocation} aria-label="Copy performance location"><Copy size={17} aria-hidden="true"/>Copy location</button>
    {message && <span className="location-copy-message" role="status">{message}</span>}
  </section>;
}
