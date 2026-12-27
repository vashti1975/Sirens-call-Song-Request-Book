"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useRequestAlert() {
  const context = useRef<AudioContext | null>(null);
  const pending = useRef(0);
  const volumeRef = useRef(0.65);
  const seen = useRef<Set<string> | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [error, setError] = useState("");

  const syncAudio = useCallback((audio: AudioContext) => {
    if (context.current !== audio) return;
    const ready = audio.state === "running";
    setEnabled(ready);
    if (!ready) return;
    setError("");
    if (!pending.current) return;
    const count = pending.current;
    pending.current = 0;
    try {
      const start = audio.currentTime + 0.02;
      Array.from({length: Math.min(count, 4)}, (_, requestIndex) => requestIndex).forEach(requestIndex => [659.25, 830.61, 987.77].forEach((frequency, index) => {
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        const at = start + requestIndex * 0.95 + index * 0.18;
        tone.type = "sine";
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volumeRef.current * 0.35, at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
        tone.connect(gain); gain.connect(audio.destination);
        tone.start(at); tone.stop(at + 0.52);
        tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      }));
      // Keep bursts bounded, but do not lose the next distinct arrival.
    } catch {
      pending.current += count;
      setError("Could not play the request sound. Click Test sound to retry.");
    }
  }, []);

  const arm = useCallback(() => {
    try {
      if (!context.current || context.current.state === "closed") {
        const Audio = window.AudioContext || (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext || AudioContext;
        const audio = new Audio();
        context.current = audio;
        audio.onstatechange = () => syncAudio(audio);
      }
      const audio = context.current;
      syncAudio(audio);
      if (audio.state !== "running") {
        // Autoplay policies can leave resume pending until a real user gesture.
        // Attempt again on the first ordinary click/key without needing a sound toggle.
        void audio.resume().then(() => syncAudio(audio)).catch(() => {
          if (context.current === audio) setEnabled(false);
        });
      }
    } catch {
      setEnabled(false);
      setError("Sound could not start. Click Test sound to retry.");
    }
  }, [syncAudio]);

  function observe(ids: string[]) {
    const previous = seen.current;
    const incoming = previous === null ? 0 : new Set(ids.filter(id => !previous.has(id))).size;
    // Baseline the first successful load; retain IDs so queue edits never replay alerts.
    if (!previous) seen.current = new Set(ids);
    else ids.forEach(id => previous.add(id));
    if (incoming) {
      pending.current = Math.min(4, pending.current + incoming);
      arm();
    }
  }

  function test() { pending.current = Math.max(1,pending.current); arm(); }
  function changeVolume(value: number) { volumeRef.current = value; setVolume(value); }

  useEffect(() => {
    // Always armed, including after reload; browsers may still require one gesture.
    arm();
    const unlock = () => { if (context.current?.state !== "running" || pending.current) arm(); };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("pointerup", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("focus", unlock);
    window.addEventListener("pageshow", unlock);
    window.document?.addEventListener("visibilitychange", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("pointerup", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("focus", unlock);
      window.removeEventListener("pageshow", unlock);
      window.document?.removeEventListener("visibilitychange", unlock);
      const audio = context.current;
      context.current = null;
      if (audio) { audio.onstatechange = null; void audio.close().catch(() => {}); }
    };
  }, [arm]);

  return { enabled, volume, error, test, observe, changeVolume };
}
