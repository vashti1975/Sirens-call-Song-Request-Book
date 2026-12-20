"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, Shuffle } from "lucide-react";
import { cityLocations, locationText, parseMapPin, textPlayingLocation, type LocationSettings, type PlayingLocation } from "../lib/playing-location";
import { readApiDraft } from "../lib/midibard-session";

type Draft = Omit<PlayingLocation, "x" | "y"> & {x: string; y: string};
const emptyDraft: Draft = {kind: "city", name: cityLocations[0].name, zone: cityLocations[0].zone, dataCenter: "", world: "", address: "", x: "", y: ""};
const toDraft = (location: PlayingLocation): Draft => ({...location, performanceType: location.performanceType ?? (location.kind === "venue" ? "venue" : "popup"), x: location.x?.toString() ?? "", y: location.y?.toString() ?? ""});

export default function OwnerPlayingLocation({onActiveChange}:{onActiveChange?:(active:boolean)=>void}={}) {
  const [settings, setSettings] = useState<LocationSettings | null>(null);
  const [draft, setDraft] = useState<Draft>(() => toDraft(textPlayingLocation("")));
  const [venueId, setVenueId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const operation = useRef(false);
  const loaded = useRef(false);
  const locationActive=settings===null?null:!!settings.current;
  useEffect(()=>{if(locationActive!==null)onActiveChange?.(locationActive);},[locationActive,onActiveChange]);
  async function load() {
    try {
      const response = await fetch("/api/location", {cache: "no-store"});
      if (!response.ok) throw new Error("Couldn’t load your location settings. Try again.");
      const data = await response.json() as LocationSettings;
      loaded.current=true; setSettings(data); setError("");
      if (data.current) {
        setDraft(toDraft(data.current));
        setVenueId(data.venues.find(venue => JSON.stringify(venue.location) === JSON.stringify(data.current))?.id ?? "");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn’t load location settings."); }
  }
  useEffect(() => {
    void load();
    let pending=false;
    async function refresh(){
      if(document.hidden||operation.current||pending)return;
      pending=true;
      if(!loaded.current){try{await load();}finally{pending=false;}return;}
      try{
        const r=await fetch("/api/location/current",{cache:"no-store"});
        if(r.ok){const {location}=await r.json() as {location:PlayingLocation|null};if(!operation.current)setSettings(prev=>prev?{...prev,current:location}:prev)}
      }catch{}finally{pending=false;}
    }
    const timer=setInterval(refresh,15000);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  }, []);
  function update(key: keyof Draft, value: string) { setDraft(previous => ({...previous, [key]: value})); setNotice(""); }
  function chooseCity(index: number) {
    const city = cityLocations[index];
    setDraft(previous => ({...previous, kind: "city", performanceType: "popup", name: city.name, zone: city.zone, address: "", x: "", y: ""}));
    setVenueId(""); setPin(""); setError(""); setNotice("");
  }
  function readPin(): Draft | null {
    if (!pin.trim()) return draft;
    const parsed = parseMapPin(pin);
    if (!parsed) { setError("Paste the expanded zone and coordinates from the chat log, such as Limsa Lominsa Lower Decks (9.5, 11.0), or enter the zone, X and Y below. <flag> alone has no coordinates."); return null; }
    const city = cityLocations.find(city => city.zone === parsed.zone);
    return {...draft, zone: parsed.zone, x: String(parsed.x), y: String(parsed.y), ...(draft.kind === "city" ? {name: city?.name ?? parsed.zone} : {})};
  }
  function usePin() {
    const next = readPin();
    if (next) { setDraft(next); setPin(""); setError(""); setNotice("Pin added to the draft. Choose Save & show location to share it."); }
  }
  async function useMidiBardLocation() {
    if (operation.current) return;
    const connection = readApiDraft();
    if (!connection?.url || !connection.token) { setError("Enter your MidiBard tunnel address and token in Setup first. You can also choose Simple text and type your location."); return; }
    operation.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/midibard/native", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({action: "location", connection}), cache: "no-store"});
      const data = await response.json() as {location?: string | null; error?: string};
      if (!response.ok) throw new Error(data.error || "Couldn’t read MidiBard’s location.");
      if (!data.location) throw new Error("No location is saved in MidiBard yet. In its Remote Control settings, use the pin beside Performance location, then try again. You can also type it here.");
      setDraft({...toDraft(textPlayingLocation(data.location)), performanceType: draft.performanceType ?? "popup"}); setVenueId(""); setPin("");
      setNotice("MidiBard location added. Review it, then choose Save & show location. It stays as posted until you change or hide it.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn’t read MidiBard’s location."); }
    finally { operation.current = false; setBusy(false); }
  }
  async function write(action: "show" | "hide" | "save-venue" | "delete-venue" | "set-auto") {
    if (operation.current || !settings) return;
    let body: Record<string, unknown> = {action};
    if(action==="set-auto")body.enabled=!settings.autoLocation;
    if (action === "show" || action === "save-venue") {
      const next = readPin(); if (!next) return;
      if (!next.name.trim() || (next.kind !== "text" && !next.zone.trim()) || (next.kind === "venue" && !next.address.trim())) { setError("Enter your location text, or a name and zone plus the address for a venue."); return; }
      if ((next.x.trim() === "") !== (next.y.trim() === "")) { setError("Enter both X and Y, or leave both blank."); return; }
      const location: PlayingLocation = next.kind === "text" ? {...textPlayingLocation(next.name), performanceType: next.performanceType ?? "popup"} : {...next, address: next.kind === "city" ? "" : next.address, x: next.x.trim() === "" ? null : Number(next.x), y: next.y.trim() === "" ? null : Number(next.y)};
      body = {...body, location, ...(action === "save-venue" ? {id: venueId || crypto.randomUUID()} : {})};
      setDraft(next);
    }
    if (action === "delete-venue") body.id = venueId;
    operation.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/location", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
      const data = await response.json() as LocationSettings & {error?: string};
      if (!response.ok) throw new Error(data.error || "Couldn’t save the location. Please try again.");
      setSettings(data);
      if (action === "save-venue") setVenueId(body.id as string);
      if (action === "delete-venue") setVenueId("");
      if (action === "show" || action === "save-venue") setPin("");
      setNotice(action==="set-auto"?(data.autoLocation?"Automatic location enabled while playing with requests open.":"Automatic location disabled."):action === "show" ? "Location saved. Listeners see it within 5 seconds; your Carrd updates within 15 seconds." : action === "hide" ? "Location hidden. It also clears from your Carrd within 15 seconds." : action === "save-venue" ? "Venue saved and shown. Listeners see it within 5 seconds; your Carrd updates within 15 seconds." : "Saved venue removed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn’t save the location."); }
    finally { operation.current = false; setBusy(false); }
  }
  return <details className="owner-location">
    <summary><MapPin size={16} aria-hidden="true"/><strong>Playing at</strong><span>{settings ? settings.current ? locationText(settings.current) : settings.autoLocation?"Auto · waiting for playback":"Hidden · choose a location" : error ? "Couldn’t load settings" : "Loading…"}</span><ChevronDown size={14} aria-hidden="true"/></summary>
    {!settings ? <div className="location-editor"><p role={error ? "alert" : "status"}>{error || "Loading locations…"}</p>{error && <button type="button" onClick={load}>Try again</button>}</div> : <form className="location-editor" onSubmit={event => {event.preventDefault(); void write("show");}}>
      <fieldset disabled={busy}>
        <label><input type="checkbox" checked={!!settings.autoLocation} onChange={()=>void write("set-auto")}/> Automatically share in-game performance location</label>
        <p className="location-help">Works with the updated companion, with or without the Alpha API. Only while a matched song is playing and requests are open. Manual locations take priority. Turn this off for casual playing.</p>
        <div className="location-midibard"><button type="button" onClick={() => void useMidiBardLocation()}>Use MidiBard location</button><p className="location-help">Use the pin beside Performance location in MidiBard’s Remote Control settings, then bring that saved text here. Review it before showing listeners. You can also type a simple location below.</p></div>
        <label className="performance-label-editor">Performance label<select value={draft.performanceType ?? (draft.kind === "venue" ? "venue" : "popup")} onChange={event => update("performanceType", event.target.value)}><option value="popup">Pop-up performance</option><option value="venue">At a venue</option></select></label>
        <div className="location-presets"><label>Location type<select value={draft.kind} onChange={event => {setDraft(event.target.value === "text" ? toDraft(textPlayingLocation("")) : {...emptyDraft, kind: event.target.value as Draft["kind"], performanceType: event.target.value === "venue" ? "venue" : "popup", name: event.target.value === "venue" ? "" : emptyDraft.name, zone: event.target.value === "venue" ? "" : emptyDraft.zone}); setVenueId(""); setPin(""); setError(""); setNotice("");}}><option value="text">Simple text / MidiBard</option><option value="city">City / open-world spot</option><option value="venue">Venue</option></select></label>
        {draft.kind === "city" ? <><label>City<select value={cityLocations.findIndex(city => city.name === draft.name)} onChange={event => chooseCity(Number(event.target.value))}>{!cityLocations.some(city => city.name === draft.name) && <option value={-1}>{draft.name || "Custom location"}</option>}{cityLocations.map((city, index) => <option key={city.name} value={index}>{city.name}</option>)}</select></label><button type="button" onClick={() => {const choices = cityLocations.map((_, index) => index).filter(index => cityLocations[index].name !== draft.name); chooseCity(choices[Math.floor(Math.random() * choices.length)]);}}><Shuffle size={13}/>Random city</button></> : draft.kind === "venue" && <label>Saved venue<select value={venueId} onChange={event => {const venue = settings.venues.find(venue => venue.id === event.target.value); setVenueId(event.target.value); setDraft(venue ? toDraft(venue.location) : {...emptyDraft, kind: "venue", performanceType: "venue", name: "", zone: ""}); setPin(""); setError(""); setNotice("");}}><option value="">New venue…</option>{settings.venues.map(venue => <option key={venue.id} value={venue.id}>{venue.location.name} · {venue.location.world}</option>)}</select></label>}</div>
        {draft.kind === "text" ? <label className="location-text-entry">Performance location<input required maxLength={120} value={draft.name} onChange={event => update("name", event.target.value)} placeholder="Your world · Limsa Lominsa Lower Decks (9.5, 11.0)"/></label> : <><div className="location-fields">
          <label>{draft.kind === "venue" ? "Venue name" : "Location name"}<input maxLength={100} required value={draft.name} onChange={event => update("name", event.target.value)}/></label>
          <label>Data center<input maxLength={60} value={draft.dataCenter} onChange={event => update("dataCenter", event.target.value)} placeholder="Data center"/></label>
          <label>World<input maxLength={60} value={draft.world} onChange={event => update("world", event.target.value)} placeholder="World"/></label>
          {draft.kind === "venue" && <label className="location-wide">Venue address<input required maxLength={240} value={draft.address} onChange={event => update("address", event.target.value)} placeholder="Mist · Ward 12 · Plot 34 / Apartment 5"/></label>}
          <label className="location-zone">Zone / district<input maxLength={120} required value={draft.zone} onChange={event => update("zone", event.target.value)} placeholder="Limsa Lominsa Lower Decks or Mist"/></label>
          <label>X<input type="number" min={0} max={100} step="any" inputMode="decimal" value={draft.x} onChange={event => update("x", event.target.value)} placeholder="9.5"/></label>
          <label>Y<input type="number" min={0} max={100} step="any" inputMode="decimal" value={draft.y} onChange={event => update("y", event.target.value)} placeholder="11.0"/></label>
        </div>
        <div className="location-pin-input"><label>Paste FFXIV map pin (optional)<input value={pin} maxLength={400} onChange={event => {setPin(event.target.value); setNotice("");}} placeholder="Limsa Lominsa Lower Decks ( 9.5, 11.0 )"/></label><button type="button" disabled={!pin.trim()} onClick={usePin}>Use pin</button></div>
        <p className="location-help">In FFXIV, Ctrl + right-click the map, send &lt;flag&gt; in chat, then copy the expanded zone and coordinates here. You can also type them above. The songbook shares pin text; it cannot open the in-game map. <a href="https://na.finalfantasyxiv.com/uiguide/communication/communication-chat/chat_flag.html" target="_blank" rel="noreferrer">Map-pin help ↗</a></p></>}
        <p className="location-help">Save & show location posts “Performing at this location now” on your listener page and Carrd. Choose Hide location when you finish performing. Starting a new show keeps the location until you change or hide it.</p>
        <div className="location-actions"><button type="submit" className="location-publish">{busy ? "Saving…" : "Save & show location"}</button>{draft.kind === "venue" && <button type="button" onClick={() => void write("save-venue")}>{venueId ? "Update venue & show" : "Save venue & show"}</button>}{settings.current && <button type="button" onClick={() => void write("hide")}>Hide location</button>}{draft.kind === "venue" && venueId && <button type="button" onClick={() => void write("delete-venue")}>Remove saved venue</button>}</div>
      </fieldset>
      {error && <p className="location-error" role="alert">{error}</p>}{notice && <p className="location-notice" role="status">{notice}</p>}
    </form>}
  </details>;
}
