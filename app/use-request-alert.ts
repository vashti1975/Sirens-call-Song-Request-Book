"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useRequestAlert() {
  const context = useRef<AudioContext | null>(null);
  const pending = useRef(false);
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
    pending.current = false;
    try {
      const start = audio.currentTime + 0.02;
      [659.25, 830.61, 987.77].forEach((frequency, index) => {
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        const at = start + index * 0.18;
        tone.type = "sine";
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volumeRef.current * 0.35, at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
        tone.connect(gain); gain.connect(audio.destination);
        tone.start(at); tone.stop(at + 0.52);
        tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      });
    } catch {
      pending.current = true;
      setError("Could not play the request sound. Click Test sound to retry.");
    }
  }, []);

  const arm = useCallback(() => {
    try {
      if (!context.current || context.current.state === "closed") {
        const audio = new AudioContext();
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
    const incoming = previous !== null && ids.some(id => !previous.has(id));
    // Baseline the first successful load; retain IDs so queue edits never replay alerts.
    if (!previous) seen.current = new Set(ids);
    else ids.forEach(id => previous.add(id));
    if (incoming) {
      pending.current = true;
      arm();
    }
  }

  function test() { pending.current = true; arm(); }
  function changeVolume(value: number) { volumeRef.current = value; setVolume(value); }

  useEffect(() => {
    // Always armed, including after reload; browsers may still require one gesture.
    arm();
    const unlock = () => { if (context.current?.state !== "running" || pending.current) arm(); };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("pointerup", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("focus", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("pointerup", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("focus", unlock);
      const audio = context.current;
      context.current = null;
      if (audio) { audio.onstatechange = null; void audio.close().catch(() => {}); }
    };
  }, [arm]);

  return { enabled, volume, error, test, observe, changeVolume };
}
