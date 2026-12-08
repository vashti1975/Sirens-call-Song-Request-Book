"use client";
import { useEffect, useRef, useState } from "react";

export function useRequestAlert() {
  const context = useRef<AudioContext | null>(null);
  const enabledRef = useRef(false);
  const volumeRef = useRef(0.65);
  const seen = useRef<Set<string> | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [error, setError] = useState("");

  async function play() {
    const audio = context.current;
    if (!audio) return;
    try {
      await audio.resume();
      if (audio.state !== "running") throw new Error("Audio is paused");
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
      setError("");
    } catch {
      enabledRef.current = false; setEnabled(false);
      setError("Click Enable sound again to allow request alerts.");
    }
  }

  async function toggle() {
    if (enabledRef.current) { enabledRef.current = false; setEnabled(false); return; }
    try {
      context.current ??= new AudioContext();
      enabledRef.current = true; setEnabled(true);
      await play();
    } catch { setError("This browser could not enable sound. Please try again."); enabledRef.current = false; setEnabled(false); }
  }

  function observe(ids: string[]) {
    const previous = seen.current;
    const incoming = previous !== null && ids.some(id => !previous.has(id));
    // Baseline the first successful load; retain IDs so queue edits never replay alerts.
    if (!previous) seen.current = new Set(ids);
    else ids.forEach(id => previous.add(id));
    if (incoming && enabledRef.current) void play();
  }

  function changeVolume(value: number) { volumeRef.current = value; setVolume(value); }
  useEffect(() => () => { enabledRef.current = false; void context.current?.close(); context.current = null; }, []);
  return { enabled, volume, error, toggle, test: play, observe, changeVolume };
}
