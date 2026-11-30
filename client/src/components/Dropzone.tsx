"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, Mic, MessageSquareText, ScanText, UploadCloud } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

export const MAX_MB = 25;

const features = [
  { icon: ScanText, title: "Instant preview", text: "Read the PDF side by side while you chat." },
  { icon: MessageSquareText, title: "Grounded answers", text: "Replies come from your document, with page refs." },
  { icon: Mic, title: "Just talk", text: "Ask out loud — live transcription, spoken replies." },
];

export default function Dropzone({ onFile, error }: { onFile: (f: File) => void; error?: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const depth = useRef(0);

  const pick = (file?: File | null) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      setLocalError("That doesn't look like a PDF. Please choose a .pdf file.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setLocalError(`That file is over ${MAX_MB} MB. Please choose a smaller PDF.`);
      return;
    }
    setLocalError(null);
    onFile(file);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const shownError = localError ?? error;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-10 sm:py-16">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="mb-8 text-center sm:mb-10"
      >
        <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-violet shadow-[0_0_10px_var(--violet)]" />
          Powered by Gemini + RAG
        </div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
          Chat with any <span className="text-gradient">PDF</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base text-muted sm:text-lg">
          Drop in a document, preview it, and ask anything — by typing or just talking.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
        className="glow-ring w-full rounded-[28px]"
        data-active={dragging}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload a PDF: drop a file here or press Enter to browse"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault();
            depth.current += 1;
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => {
            depth.current -= 1;
            if (depth.current <= 0) setDragging(false);
          }}
          onDrop={onDrop}
          className={`drop-border group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[28px] px-6 py-14 text-center transition-colors duration-300 outline-none focus-visible:ring-2 focus-visible:ring-violet sm:py-20 ${
            dragging ? "bg-[#100c1f]" : "bg-[#0b0a14]/90 hover:bg-[#0e0c1a]"
          }`}
        >
          {/* floating doc icons */}
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            {[
              { l: "12%", t: "22%", d: 0, r: -12 },
              { l: "82%", t: "28%", d: 1.2, r: 10 },
              { l: "20%", t: "72%", d: 2.1, r: 8 },
              { l: "76%", t: "70%", d: 0.6, r: -6 },
            ].map((p, i) => (
              <motion.div
                key={i}
                className="absolute text-white/10"
                style={{ left: p.l, top: p.t, rotate: p.r }}
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 5, delay: p.d, repeat: Infinity, ease: "easeInOut" }}
              >
                <FileText size={34} strokeWidth={1.4} />
              </motion.div>
            ))}
          </div>

          <motion.div
            animate={dragging ? { y: -8, scale: 1.12 } : { y: [0, -6, 0], scale: 1 }}
            transition={dragging ? { type: "spring", stiffness: 300 } : { duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="relative mb-6"
          >
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-blue via-violet to-pink opacity-60 blur-2xl" />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-blue via-violet to-pink shadow-2xl">
              <UploadCloud size={36} className="text-white" />
            </div>
          </motion.div>

          <AnimatePresence mode="wait">
            <motion.div
              key={dragging ? "drop" : "idle"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <div className="text-xl font-medium sm:text-2xl">{dragging ? "Release to upload" : "Drag & drop your PDF here"}</div>
              <div className="mt-2 text-sm text-muted">
                or <span className="font-medium text-white underline decoration-violet/60 underline-offset-4">click to browse</span>{" "}
                · PDF up to {MAX_MB} MB
              </div>
            </motion.div>
          </AnimatePresence>

          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </motion.div>

      <AnimatePresence>
        {shownError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 rounded-xl border border-bad/30 bg-bad/10 px-4 py-2.5 text-sm text-bad"
            role="alert"
          >
            {shownError}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-10 grid w-full gap-3 sm:grid-cols-3">
        {features.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 + i * 0.08, duration: 0.5 }}
            className="rounded-2xl border border-line bg-surface p-4 backdrop-blur"
          >
            <f.icon size={18} className="mb-2 text-violet" />
            <div className="text-sm font-medium">{f.title}</div>
            <div className="mt-1 text-xs leading-relaxed text-muted">{f.text}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
