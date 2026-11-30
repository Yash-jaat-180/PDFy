"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Loader2, RotateCcw } from "lucide-react";

export type DocPhase = "uploading" | "processing" | "ready" | "error";

export type DocState = {
  file: File;
  url: string; // blob URL for the local preview
  phase: DocPhase;
  progress: number;
  id?: string;
  store?: string;
  pages?: number;
  error?: string;
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const steps: { key: DocPhase; label: string }[] = [
  { key: "uploading", label: "Upload" },
  { key: "processing", label: "Read & index" },
  { key: "ready", label: "Ready" },
];

export default function PdfPreview({
  doc,
  page,
  onRetry,
}: {
  doc: DocState;
  page: number | null;
  onRetry: () => void;
}) {
  const activeIdx = doc.phase === "error" ? -1 : steps.findIndex((s) => s.key === doc.phase);
  const src = `${doc.url}#${page ? `page=${page}&` : ""}view=FitH`;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-line bg-[#0b0a14]/80 backdrop-blur-xl">
      {/* file bar */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink/80 to-violet/80">
          <FileText size={18} className="text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium" title={doc.file.name}>
            {doc.file.name}
          </div>
          <div className="text-xs text-faint">
            {formatSize(doc.file.size)}
            {doc.pages ? ` · ${doc.pages} page${doc.pages === 1 ? "" : "s"}` : ""}
          </div>
        </div>
        <a
          href={doc.url}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-white"
          title="Open in new tab"
        >
          <ExternalLink size={16} />
        </a>
      </div>

      {/* progress steps */}
      <div className="border-b border-line px-4 py-2.5">
        {doc.phase === "error" ? (
          <div className="flex items-center gap-2 text-sm text-bad" role="alert">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate" title={doc.error}>
              {doc.error || "Something went wrong"}
            </span>
            <button
              onClick={onRetry}
              className="flex shrink-0 items-center gap-1 rounded-full border border-bad/40 px-2.5 py-1 text-xs transition hover:bg-bad/10"
            >
              <RotateCcw size={12} /> Retry
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {steps.map((s, i) => {
              const done = i < activeIdx || doc.phase === "ready";
              const active = i === activeIdx && doc.phase !== "ready";
              return (
                <div key={s.key} className="flex flex-1 items-center gap-2">
                  <div className={`flex items-center gap-1.5 text-xs ${done ? "text-ok" : active ? "text-white" : "text-faint"}`}>
                    {done ? (
                      <CheckCircle2 size={14} />
                    ) : active ? (
                      <Loader2 size={14} className="animate-spin text-violet" />
                    ) : (
                      <span className="h-3.5 w-3.5 rounded-full border border-faint/60" />
                    )}
                    <span className="whitespace-nowrap">
                      {s.label}
                      {active && s.key === "uploading" ? ` ${doc.progress}%` : ""}
                    </span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className="relative h-px flex-1 overflow-hidden bg-line">
                      <motion.div
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue via-violet to-pink"
                        initial={false}
                        animate={{
                          width: done ? "100%" : active && s.key === "uploading" ? `${doc.progress}%` : "0%",
                        }}
                        transition={{ duration: 0.4 }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* the document */}
      <div className="relative min-h-0 flex-1 bg-[#1b1a22]">
        <iframe key={src} src={src} title={`Preview of ${doc.file.name}`} className="h-full w-full" />
        <AnimatePresence>
          {(doc.phase === "uploading" || doc.phase === "processing") && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.6 } }}
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div className="scanline" />
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-line-strong bg-black/70 px-4 py-2 text-xs text-white backdrop-blur">
                {doc.phase === "uploading" ? "Uploading your document…" : "Reading and indexing pages…"}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
