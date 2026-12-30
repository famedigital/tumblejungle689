"use client";

// Non-blocking Web Audio synthesized soundscape + Haptic Vibration for Tumble Jungle
let audioCtx: AudioContext | null = null;
let unlocked = false;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => undefined);
  }
  if (audioCtx && audioCtx.state === "running") {
    unlocked = true;
  }
  return audioCtx;
}

/** Call inside a user gesture (tap/click/keydown) to unlock Web Audio on iOS & Android */
export function unlockAudio(): boolean {
  const ctx = getContext();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    // Play 1-sample silent buffer to satisfy iOS Safari / Chrome autoplay policy
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    unlocked = ctx.state === "running" || unlocked;
    return true;
  } catch {
    return false;
  }
}

export function isAudioUnlocked(): boolean {
  if (audioCtx && audioCtx.state === "running") return true;
  return unlocked;
}

/** Trigger phone haptic vibration (Android Chrome / supported mobile browsers) */
export function triggerVibrate(pattern: number | number[]): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return false;
  }
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

export function stopVibrate() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(0);
    } catch {
      /* ignore */
    }
  }
}

export function isAudioMuted(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("tj_audio_muted") === "true";
}

export function setAudioMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem("tj_audio_muted", muted ? "true" : "false");
}

/** Upbeat major triad chord welcome chime when a child checks in */
export function playCheckInChime() {
  if (isAudioMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);

    gain.gain.setValueAtTime(0, ctx.currentTime + idx * 0.08);
    gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + idx * 0.08 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.08 + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime + idx * 0.08);
    osc.stop(ctx.currentTime + idx * 0.08 + 0.36);
  });
}

/** Attention chime + phone vibration when a jumper's playtime is about to finish (≤5 min left) */
export function playTimeUpWarning() {
  triggerVibrate([250, 120, 250, 120, 400]);
  if (isAudioMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const tones = [
    { freq: 880, at: 0, dur: 0.18 },
    { freq: 1046.5, at: 0.2, dur: 0.18 },
    { freq: 880, at: 0.4, dur: 0.28 },
  ];
  tones.forEach(({ freq, at, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime + at);

    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(0.24, ctx.currentTime + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.02);
  });
}

/** Louder repeating alarm + strong vibration when playtime is up / overdue — staff must Hold or clear */
export function playTimeUpAlarm() {
  triggerVibrate([400, 150, 400, 150, 400, 250, 600]);
  if (isAudioMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const pulses = [
    { freq: 880, at: 0 },
    { freq: 1175, at: 0.18 },
    { freq: 880, at: 0.36 },
    { freq: 1175, at: 0.54 },
    { freq: 880, at: 0.78 },
    { freq: 1175, at: 0.96 },
  ];
  pulses.forEach(({ freq, at }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, ctx.currentTime + at);
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(0.26, ctx.currentTime + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + 0.24);
  });
}

/** Cash register payment coin ding on settlement */
export function playPaymentDing() {
  if (isAudioMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1318.51, ctx.currentTime); // E6

  gain.gain.setValueAtTime(0.2, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.61);
}

/** Kitchen order bell ding when KOT is fired */
export function playKotBell() {
  if (isAudioMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(987.77, ctx.currentTime); // B5

  gain.gain.setValueAtTime(0.22, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.71);
}
