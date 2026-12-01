"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileText, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkHealth, getStatus, uploadPdf, wakeAiService } from "@/lib/api";
import ChatPanel from "./ChatPanel";
import Dropzone from "./Dropzone";
import Header from "./Header";
import PdfPreview, { type DocState } from "./PdfPreview";

const POLL_MS = 1500;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

export default function PdfyApp() {
  const [online, setOnline] = useState<boolean | null>(null);
  const [doc, setDoc] = useState<DocState | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const [mobileTab, setMobileTab] = useState<"preview" | "chat">("chat");
  const [dropError, setDropError] = useState<string | null>(null);
  const runRef = useRef(0); // invalidates stale uploads/polls when a new file is chosen

  // server health indicator
  useEffect(() => {
    let alive = true;
    const ping = async () => {
      const ok = await checkHealth();
      if (alive) setOnline(ok);
    };
    ping();
    wakeAiService();
    const id = setInterval(ping, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const start = useCallback(async (file: File, reuseUrl?: string) => {
    const run = ++runRef.current;
    const url = reuseUrl ?? URL.createObjectURL(file);
    setDropError(null);
    setPage(null);
    setDoc({ file, url, phase: "uploading", progress: 0 });
    const update = (patch: Partial<DocState>) => runRef.current === run && setDoc((d) => (d ? { ...d, ...patch } : d));

    try {
      const { id } = await uploadPdf(file, (progress) => update({ progress }));
      update({ id, phase: "processing", progress: 100 });

      const t0 = Date.now();
      while (runRef.current === run) {
        const s = await getStatus(id);
        if (s.state === "completed" && s.store) {
          update({ phase: "ready", store: s.store, pages: s.pages });
          return;
        }
        if (s.state === "failed") throw new Error(s.error || "Processing failed");
        if (s.state === "not_found") throw new Error("The server lost track of this upload. Please retry.");
        if (Date.now() - t0 > POLL_TIMEOUT_MS) throw new Error("Processing is taking too long. Is the worker running?");
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    } catch (e) {
      update({ phase: "error", error: (e as Error).message });
    }
  }, []);

  const reset = useCallback(() => {
    runRef.current++;
    setDoc((d) => {
      if (d) URL.revokeObjectURL(d.url);
      return null;
    });
  }, []);

  const jumpTo = useCallback((p: number) => {
    setPage(p);
    setMobileTab("preview");
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header online={online} hasDoc={!!doc} onNew={reset} />

      <AnimatePresence mode="wait">
        {!doc ? (
          <motion.main
            key="drop"
            className="flex flex-1 flex-col"
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.25 } }}
          >
            <Dropzone onFile={start} error={dropError ?? (online === false ? "The PDFy server isn't reachable right now — uploads will fail until it's running." : null)} />
          </motion.main>
        ) : (
          <motion.main
            key="workspace"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-3 px-3 pt-3 pb-3 sm:px-6 sm:pb-6 lg:h-[calc(100dvh-4rem)]"
          >
            {/* mobile tab switch */}
            <div className="flex rounded-full border border-line bg-surface p-1 lg:hidden">
              {(
                [
                  ["preview", "Document", FileText],
                  ["chat", "Chat", MessageCircle],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  onClick={() => setMobileTab(key)}
                  className="relative flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-sm"
                >
                  {mobileTab === key && (
                    <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-surface-2 ring-1 ring-line-strong" />
                  )}
                  <Icon size={15} className="relative" />
                  <span className={`relative ${mobileTab === key ? "text-white" : "text-muted"}`}>{label}</span>
                </button>
              ))}
            </div>

            <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)] lg:gap-4">
              <div className={`h-[calc(100dvh-8.5rem)] min-h-0 lg:h-auto ${mobileTab === "preview" ? "block" : "hidden"} lg:block`}>
                <PdfPreview doc={doc} page={page} onRetry={() => start(doc.file, doc.url)} />
              </div>
              <div className={`h-[calc(100dvh-8.5rem)] min-h-0 lg:h-auto ${mobileTab === "chat" ? "block" : "hidden"} lg:block`}>
                <ChatPanel
                  key={doc.store ?? doc.url}
                  store={doc.store}
                  ready={doc.phase === "ready"}
                  docName={doc.file.name}
                  onJumpToPage={jumpTo}
                />
              </div>
            </div>
          </motion.main>
        )}
      </AnimatePresence>
    </div>
  );
}
