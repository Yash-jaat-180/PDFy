"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, Copy, Mic, Square, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { askQuestion } from "@/lib/api";
import { speak, stopSpeaking, useSpeech } from "@/hooks/useSpeech";
import VoiceWave, { type VoiceMode } from "./VoiceWave";

type Message = {
  id: number;
  role: "user" | "assistant";
  text: string;
  pages?: number[];
  error?: boolean;
  fresh?: boolean; // animate the reveal once
};

const SUGGESTIONS = ["Summarize this document", "What are the key points?", "List any important dates or numbers"];

/* ---------- Gemini-like sparkle avatar ---------- */
function Sparkle({ spinning = false, size = 30 }: { spinning?: boolean; size?: number }) {
  return (
    <motion.div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      animate={spinning ? { rotate: 360 } : { rotate: 0 }}
      transition={spinning ? { duration: 2.2, repeat: Infinity, ease: "linear" } : { duration: 0.4 }}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id="spark-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4f8cff" />
            <stop offset=".55" stopColor="#a855f7" />
            <stop offset="1" stopColor="#ec4899" />
          </linearGradient>
        </defs>
        <path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5Z" fill="url(#spark-g)" />
      </svg>
    </motion.div>
  );
}

/* ---------- word-by-word reveal for fresh answers ---------- */
function Reveal({ text, animate, onDone }: { text: string; animate: boolean; onDone?: () => void }) {
  const words = text.split(/(\s+)/);
  const [count, setCount] = useState(animate ? 0 : words.length);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  const finished = count >= words.length;

  useEffect(() => {
    if (!animate || finished) return;
    const id = setInterval(() => setCount((c) => c + 2), 22);
    return () => clearInterval(id);
  }, [animate, finished]);

  useEffect(() => {
    if (animate && finished) doneRef.current?.();
  }, [animate, finished]);

  return (
    <div className="md">
      <ReactMarkdown>{words.slice(0, count).join("")}</ReactMarkdown>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className="rounded-md p-1.5 text-faint transition hover:bg-surface-2 hover:text-white"
      title="Copy answer"
    >
      {done ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
    </button>
  );
}

export default function ChatPanel({
  store,
  ready,
  docName,
  onJumpToPage,
}: {
  store?: string;
  ready: boolean;
  docName: string;
  onJumpToPage: (page: number) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [spokenReplies, setSpokenReplies] = useState(true);
  const idRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const spokenRef = useRef(spokenReplies);
  useEffect(() => {
    spokenRef.current = spokenReplies;
  }, [spokenReplies]);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
  }, []);

  const speakMessage = useCallback((m: Message) => {
    setSpeakingId(m.id);
    speak(m.text, () => setSpeakingId((cur) => (cur === m.id ? null : cur)));
  }, []);

  const send = useCallback(
    async (raw: string, viaVoice = false) => {
      const text = raw.trim();
      if (!text || !store || thinking) return;
      stopSpeaking();
      setSpeakingId(null);
      setInput("");
      setMessages((m) => [...m, { id: ++idRef.current, role: "user", text }]);
      setThinking(true);
      scrollToBottom();

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await askQuestion(text, store, ctrl.signal);
        const msg: Message = { id: ++idRef.current, role: "assistant", text: res.answer, pages: res.pages, fresh: true };
        setMessages((m) => [...m, msg]);
        if (viaVoice && spokenRef.current) speakMessage(msg);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setMessages((m) => [
          ...m,
          { id: ++idRef.current, role: "assistant", text: (e as Error).message || "Something went wrong.", error: true },
        ]);
      } finally {
        if (!ctrl.signal.aborted) setThinking(false);
        scrollToBottom();
      }
    },
    [store, thinking, scrollToBottom, speakMessage],
  );

  const speech = useSpeech({
    onTranscript: (t) => setInput(t),
    onFinal: (t) => send(t, true),
  });

  useEffect(() => () => {
    abortRef.current?.abort();
    stopSpeaking();
  }, []);

  // auto-grow textarea
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [input]);

  const mode: VoiceMode = speech.listening ? "listening" : thinking ? "thinking" : speakingId !== null ? "speaking" : "idle";
  const statusText = !ready
    ? "Waiting for your document…"
    : { listening: "Listening…", thinking: "Thinking…", speaking: "Speaking…", idle: "Ready to help" }[mode];

  const toggleMic = () => {
    if (speech.listening) speech.stop();
    else {
      stopSpeaking();
      setSpeakingId(null);
      setInput("");
      speech.start();
    }
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-line bg-[#0b0a14]/80 backdrop-blur-xl">
      {/* header */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Sparkle spinning={thinking} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">PDFy Assistant</div>
          <AnimatePresence mode="wait">
            <motion.div
              key={statusText}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              className={`text-xs ${mode !== "idle" ? "text-violet" : "text-faint"}`}
              aria-live="polite"
            >
              {statusText}
            </motion.div>
          </AnimatePresence>
        </div>
        <button
          onClick={() => {
            setSpokenReplies((v) => !v);
            stopSpeaking();
            setSpeakingId(null);
          }}
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
            spokenReplies ? "border-violet/40 bg-violet/10 text-white" : "border-line text-muted hover:text-white"
          }`}
          title="Read answers to spoken questions out loud"
          aria-pressed={spokenReplies}
        >
          {spokenReplies ? <Volume2 size={13} /> : <VolumeX size={13} />}
          <span className="hidden sm:inline">Voice replies</span>
        </button>
      </div>

      {/* messages */}
      <div ref={scrollRef} className="thin-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex h-full flex-col items-center justify-center text-center"
          >
            <div className="relative mb-5 h-20 w-full max-w-xs">
              <VoiceWave mode={ready ? "idle" : "thinking"} />
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              {ready ? (
                <>
                  Ask me about <span className="text-gradient">your PDF</span>
                </>
              ) : (
                "Getting your document ready…"
              )}
            </h2>
            <p className="mt-2 max-w-sm text-sm text-muted">
              {ready
                ? `Type a question or tap the mic and just ask. I'll answer from “${docName}”.`
                : "This usually takes a few seconds. You can read the preview meanwhile."}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s, i) => (
                <motion.button
                  key={s}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.07 }}
                  whileHover={ready ? { y: -2 } : undefined}
                  disabled={!ready}
                  onClick={() => send(s)}
                  className="rounded-full border border-line bg-surface px-3.5 py-2 text-xs text-muted transition enabled:hover:border-violet/50 enabled:hover:text-white disabled:opacity-40"
                >
                  {s}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) =>
            m.role === "user" ? (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="flex justify-end"
              >
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-blue/90 to-violet/90 px-4 py-2.5 text-sm text-white shadow-lg shadow-violet/10">
                  {m.text}
                </div>
              </motion.div>
            ) : (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
                <Sparkle size={24} />
                <div className="min-w-0 flex-1">
                  <div className={`text-sm leading-relaxed ${m.error ? "text-bad" : "text-text"}`}>
                    {m.error ? (
                      m.text
                    ) : (
                      <Reveal
                        text={m.text}
                        animate={!!m.fresh}
                        onDone={() => {
                          setMessages((all) => all.map((x) => (x.id === m.id ? { ...x, fresh: false } : x)));
                          scrollToBottom();
                        }}
                      />
                    )}
                  </div>
                  {!m.error && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {m.pages?.map((p) => (
                        <button
                          key={p}
                          onClick={() => onJumpToPage(p)}
                          className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] text-muted transition hover:border-cyan/50 hover:text-cyan"
                          title={`Show page ${p} in the preview`}
                        >
                          p. {p}
                        </button>
                      ))}
                      <CopyButton text={m.text} />
                      <button
                        onClick={() => (speakingId === m.id ? (stopSpeaking(), setSpeakingId(null)) : speakMessage(m))}
                        className="rounded-md p-1.5 text-faint transition hover:bg-surface-2 hover:text-white"
                        title={speakingId === m.id ? "Stop reading" : "Read aloud"}
                      >
                        {speakingId === m.id ? <Square size={13} className="text-violet" /> : <Volume2 size={14} />}
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ),
          )}
        </AnimatePresence>

        {thinking && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
            <Sparkle size={24} spinning />
            <div className="flex-1 space-y-2 pt-1.5" aria-label="Thinking">
              <div className="shimmer h-2.5 w-[85%] rounded-full" />
              <div className="shimmer h-2.5 w-[65%] rounded-full" />
              <div className="shimmer h-2.5 w-[40%] rounded-full" />
            </div>
          </motion.div>
        )}
      </div>

      {/* voice overlay */}
      <AnimatePresence>
        {(speech.listening || speakingId !== null) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="overflow-hidden border-t border-line"
          >
            <div className="relative px-4 pt-3 pb-1">
              <div className="h-16">
                <VoiceWave mode={mode} levelRef={speech.levelRef} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-3 text-xs">
                <span className="min-w-0 truncate text-muted">
                  {speech.listening ? input || "Go ahead, I'm listening…" : "Reading the answer aloud…"}
                </span>
                <button
                  onClick={() => (speech.listening ? speech.cancel() : (stopSpeaking(), setSpeakingId(null)))}
                  className="flex shrink-0 items-center gap-1 rounded-full border border-line px-2 py-0.5 text-muted transition hover:text-white"
                >
                  <X size={12} /> {speech.listening ? "Cancel" : "Stop"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* composer */}
      <div className="border-t border-line p-3">
        {speech.error && (
          <div className="mb-2 rounded-lg bg-bad/10 px-3 py-1.5 text-xs text-bad" role="alert">
            {speech.error}
          </div>
        )}
        <div className="glow-ring rounded-2xl" data-active={speech.listening || thinking}>
          <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-[#100f1a] p-2">
            <textarea
              ref={textRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              disabled={!ready}
              placeholder={ready ? (speech.listening ? "Listening…" : "Ask anything about this PDF…") : "Processing document…"}
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-white placeholder:text-faint focus:outline-none disabled:cursor-not-allowed"
              aria-label="Your question"
            />

            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={toggleMic}
              disabled={!ready || !speech.supported || thinking}
              title={
                !speech.supported
                  ? "Voice input isn't supported in this browser (try Chrome, Edge or Safari)"
                  : speech.listening
                    ? "Stop and send"
                    : "Ask with your voice"
              }
              aria-pressed={speech.listening}
              className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition disabled:opacity-35 ${
                speech.listening ? "bg-gradient-to-br from-pink to-violet text-white" : "bg-surface-2 text-muted hover:text-white"
              }`}
            >
              {speech.listening && (
                <motion.span
                  className="absolute inset-0 rounded-xl bg-pink/50"
                  animate={{ scale: [1, 1.5], opacity: [0.6, 0] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
              )}
              {speech.listening ? <Square size={14} fill="currentColor" /> : <Mic size={18} />}
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => send(input)}
              disabled={!ready || !input.trim() || thinking || speech.listening}
              title="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-black transition disabled:bg-surface-2 disabled:text-faint"
            >
              <ArrowUp size={18} />
            </motion.button>
          </div>
        </div>
        <div className="mt-2 text-center text-[11px] text-faint">Answers come from your PDF and may not be perfect.</div>
      </div>
    </section>
  );
}
