"use client";

import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import Logo from "./Logo";

export default function Header({
  online,
  hasDoc,
  onNew,
}: {
  online: boolean | null;
  hasDoc: boolean;
  onNew: () => void;
}) {
  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="sticky top-0 z-30 border-b border-line bg-bg/60 backdrop-blur-xl"
    >
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6">
        <motion.div whileHover={{ rotate: -8, scale: 1.06 }} transition={{ type: "spring", stiffness: 300 }}>
          <Logo />
        </motion.div>
        <div className="leading-tight">
          <div className="text-lg font-semibold tracking-tight">
            PDF<span className="text-gradient">y</span>
          </div>
          <div className="hidden text-[11px] text-faint sm:block">Talk to your documents</div>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div
            className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted"
            title={online === false ? "The Node server on port 3001 is not reachable" : undefined}
          >
            <span className="relative flex h-2 w-2">
              {online && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  online === null ? "bg-faint" : online ? "bg-ok" : "bg-bad"
                }`}
              />
            </span>
            <span className="hidden sm:inline">{online === null ? "Connecting…" : online ? "Server online" : "Server offline"}</span>
          </div>

          {hasDoc && (
            <motion.button
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={onNew}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-black shadow-[0_0_24px_rgba(168,85,247,0.35)]"
            >
              <Plus size={16} /> New PDF
            </motion.button>
          )}
        </div>
      </div>
    </motion.header>
  );
}
