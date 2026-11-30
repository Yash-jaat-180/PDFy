"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Minimal typings for the Web Speech API (not in TS's DOM lib everywhere). */
type SpeechRecognitionResultLike = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognitionEventLike = { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> };
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Options = {
  /** Called with the live (interim + final) transcript while speaking. */
  onTranscript: (text: string) => void;
  /** Called once when the user stops talking, with the final transcript. */
  onFinal: (text: string) => void;
};

/**
 * Speech-to-text via the browser's SpeechRecognition, plus a live mic level
 * (0..1) in `levelRef` so the voice animation can react to the user's voice.
 */
export function useSpeech({ onTranscript, onFinal }: Options) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const levelRef = useRef(0);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");
  const cancelledRef = useRef(false);
  const audioRef = useRef<{ ctx: AudioContext; stream: MediaStream; raf: number } | null>(null);
  const cbRef = useRef({ onTranscript, onFinal });
  useEffect(() => {
    cbRef.current = { onTranscript, onFinal };
  });

  useEffect(() => {
    // Feature detection has to wait for the browser; SSR always renders "unsupported".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getRecognitionCtor() !== null);
  }, []);

  const stopAudio = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    cancelAnimationFrame(a.raf);
    a.stream.getTracks().forEach((t) => t.stop());
    a.ctx.close().catch(() => {});
    audioRef.current = null;
    levelRef.current = 0;
  }, []);

  const startAudio = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sum / data.length) * 4);
        levelRef.current = levelRef.current * 0.7 + rms * 0.3; // smooth
        if (audioRef.current) audioRef.current.raf = requestAnimationFrame(tick);
      };
      audioRef.current = { ctx, stream, raf: requestAnimationFrame(tick) };
    } catch {
      // Level meter is cosmetic; recognition still works without it.
    }
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recRef.current) return;
    setError(null);
    transcriptRef.current = "";
    cancelledRef.current = false;

    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = false; // ends on its own after a pause, like Siri
    rec.interimResults = true;

    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      transcriptRef.current = text;
      cbRef.current.onTranscript(text);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Microphone access was blocked. Allow it in your browser's site settings."
          : `Voice input error: ${e.error}`,
      );
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      stopAudio();
      const finalText = transcriptRef.current.trim();
      if (!cancelledRef.current && finalText) cbRef.current.onFinal(finalText);
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
      startAudio();
    } catch {
      recRef.current = null;
    }
  }, [startAudio, stopAudio]);

  /** Stop listening and submit what was heard. */
  const stop = useCallback(() => recRef.current?.stop(), []);

  /** Stop listening and discard the transcript. */
  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recRef.current?.abort();
  }, []);

  useEffect(() => () => {
    cancelledRef.current = true;
    recRef.current?.abort();
    stopAudio();
  }, [stopAudio]);

  return { supported, listening, error, levelRef, start, stop, cancel };
}

/* ---------------- Text-to-speech ---------------- */

export function speak(text: string, onEnd?: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*_`#>\[\]]/g, "");
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = navigator.language || "en-US";
  u.rate = 1.03;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}
