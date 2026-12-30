"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useV2Store } from "@/lib/v2/store";
import { isPlayVisit } from "@/lib/visit-rules";
import {
  isAudioMuted,
  isAudioUnlocked,
  playTimeUpAlarm,
  playTimeUpWarning,
  stopVibrate,
  unlockAudio,
} from "@/lib/audio/sounds";
import { AlertTriangle, BellRing, Volume2, VolumeX, X } from "lucide-react";

const CHECK_INTERVAL_MS = 5000;
const FIVE_MIN_MS = 5 * 60 * 1000;
const ONE_MIN_MS = 60 * 1000;
const OT_REPEAT_MS = 60 * 1000;

export function PlaytimeAlarmMonitor({
  onOpenTimeUp,
}: {
  onOpenTimeUp: () => void;
}) {
  const visits = useV2Store((s) => s.visits);
  const [now, setNow] = useState(() => Date.now());
  const [audioReady, setAudioReady] = useState(() => isAudioUnlocked());
  const [silencedCodes, setSilencedCodes] = useState<Record<string, number>>({});

  const warned5mRef = useRef<Set<string>>(new Set());
  const warned1mRef = useRef<Set<string>>(new Set());
  const alarmLastRef = useRef<Map<string, number>>(new Map());

  // Unlock Web Audio on first user interaction (required on iOS Safari & Android Chrome)
  useEffect(() => {
    const onGesture = () => {
      const ok = unlockAudio();
      if (ok) setAudioReady(true);
    };
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, []);

  // Tick every 5 seconds regardless of active tab
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  const activePlayVisits = useMemo(() => {
    return visits.filter(
      (v) =>
        v.status === "open" &&
        isPlayVisit(v) &&
        !v.leftAt &&
        !String(v.phone || "").startsWith("F")
    );
  }, [visits]);

  // Monitor playtime thresholds & trigger phone vibration + alarm
  useEffect(() => {
    const openCodes = new Set<string>();

    for (const visit of activePlayVisits) {
      openCodes.add(visit.code);
      const msLeft = new Date(visit.paidUntil).getTime() - now;
      const silencedUntil = silencedCodes[visit.code] ?? 0;
      const isSilenced = now < silencedUntil;

      // Reset flags if visit was extended beyond 6 minutes
      if (msLeft > FIVE_MIN_MS + ONE_MIN_MS) {
        warned5mRef.current.delete(visit.code);
        warned1mRef.current.delete(visit.code);
        alarmLastRef.current.delete(visit.code);
        continue;
      }

      // Stage 1a: About to finish (<= 5 minutes remaining)
      if (msLeft > ONE_MIN_MS && msLeft <= FIVE_MIN_MS) {
        if (!warned5mRef.current.has(visit.code)) {
          warned5mRef.current.add(visit.code);
          if (!isSilenced) {
            playTimeUpWarning();
          }
        }
      }

      // Stage 1b: Final warning (<= 1 minute remaining)
      if (msLeft > 0 && msLeft <= ONE_MIN_MS) {
        warned5mRef.current.add(visit.code);
        if (!warned1mRef.current.has(visit.code)) {
          warned1mRef.current.add(visit.code);
          if (!isSilenced) {
            playTimeUpWarning();
          }
        }
      }

      // Stage 2: Time's up / Overdue (<= 0)
      if (msLeft <= 0) {
        const last = alarmLastRef.current.get(visit.code) ?? 0;
        if (now - last >= OT_REPEAT_MS) {
          alarmLastRef.current.set(visit.code, now);
          if (!isSilenced) {
            playTimeUpAlarm();
          }
        }
      }
    }

    // Cleanup closed / held visits
    for (const code of [...warned5mRef.current]) {
      if (!openCodes.has(code)) warned5mRef.current.delete(code);
    }
    for (const code of [...warned1mRef.current]) {
      if (!openCodes.has(code)) warned1mRef.current.delete(code);
    }
    for (const code of [...alarmLastRef.current.keys()]) {
      if (!openCodes.has(code)) alarmLastRef.current.delete(code);
    }
  }, [activePlayVisits, now, silencedCodes]);

  // Find most urgent un-silenced alert for the floating banner
  const urgentAlerts = useMemo(() => {
    return activePlayVisits
      .map((v) => ({
        visit: v,
        msLeft: new Date(v.paidUntil).getTime() - now,
      }))
      .filter(({ visit, msLeft }) => {
        if (msLeft > FIVE_MIN_MS) return false;
        const silencedUntil = silencedCodes[visit.code] ?? 0;
        return now >= silencedUntil;
      })
      .sort((a, b) => a.msLeft - b.msLeft);
  }, [activePlayVisits, now, silencedCodes]);

  if (urgentAlerts.length === 0) return null;

  const top = urgentAlerts[0];
  const isOvertime = top.msLeft <= 0;
  const minsLeft = Math.max(0, Math.ceil(top.msLeft / 60000));
  const minsOver = Math.max(1, Math.abs(Math.floor(top.msLeft / 60000)));
  const muted = isAudioMuted();

  const handleSilenceAll = () => {
    stopVibrate();
    const until = Date.now() + 5 * 60 * 1000;
    const next: Record<string, number> = { ...silencedCodes };
    for (const a of urgentAlerts) {
      next[a.visit.code] = until;
    }
    setSilencedCodes(next);
  };

  const handleEnableSound = () => {
    const ok = unlockAudio();
    setAudioReady(ok);
    if (isOvertime) {
      playTimeUpAlarm();
    } else {
      playTimeUpWarning();
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-4 left-3 right-3 md:left-auto md:right-4 z-50 md:max-w-md animate-in slide-in-from-bottom duration-200">
      <div
        className={`rounded-2xl border shadow-2xl p-3 backdrop-blur-md flex items-center gap-3 ${
          isOvertime
            ? "bg-rose-950/95 border-rose-500/60 text-white"
            : "bg-amber-950/95 border-amber-500/60 text-amber-50"
        }`}
      >
        <div
          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
            isOvertime ? "bg-rose-500/30 text-rose-200 animate-pulse" : "bg-amber-500/30 text-amber-200"
          }`}
        >
          {isOvertime ? <AlertTriangle className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
        </div>

        <div className="min-w-0 flex-1" onClick={onOpenTimeUp}>
          <p className="text-xs font-extrabold tracking-tight truncate cursor-pointer">
            {isOvertime
              ? `TIME UP · ${top.visit.code} (${minsOver}m over)`
              : `FINISHING SOON · ${top.visit.code} (${minsLeft}m left)`}
          </p>
          <p className="text-[11px] opacity-85 truncate">
            {top.visit.guardianName || top.visit.phone} · {top.visit.childCount} kid
            {top.visit.childCount === 1 ? "" : "s"}
            {urgentAlerts.length > 1 ? ` (+${urgentAlerts.length - 1} more)` : ""}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!audioReady && !muted && (
            <button
              type="button"
              onClick={handleEnableSound}
              title="Enable alarm sound"
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTimeUp}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
              isOvertime
                ? "bg-rose-500 hover:bg-rose-400 text-white"
                : "bg-amber-500 hover:bg-amber-400 text-slate-950"
            }`}
          >
            View
          </button>
          <button
            type="button"
            onClick={handleSilenceAll}
            title="Silence alarm for 5m"
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <X className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
