"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FileText, Upload } from "lucide-react";
import { useDropzone } from "react-dropzone";
import { UI_COPY, type Lang } from "@/lib/i18n";
import {
  ANTICIPATION_HOVER,
  EASE_ORGANIC,
  RUBBER_BAND_PROPS,
  setPointerOriginVars,
  SPRING_FOLLOW_THROUGH,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import { cn } from "@/lib/utils";

interface FileUploadProps {
  lang: Lang;
  disabled?: boolean;
  onFileSelected: (file: File) => void;
}

const mainCardVariants = {
  initial: {
    x: 0,
    y: 0,
    rotate: 0,
  },
  animate: {
    // Arcs + Anticipation: lifts along a slight curve rather than a stiff linear jump
    x: [0, 7, 18],
    y: [0, -14, -18],
    rotate: [0, -2.5, 1.5],
    transition: {
      duration: 0.24,
      ease: EASE_ORGANIC,
    },
  },
};

const secondaryFrameVariants = {
  initial: {
    opacity: 0,
    scale: 0.96,
  },
  animate: {
    opacity: 1,
    scale: 1,
    // Follow-through: outline settles a beat after the floating tile rises
    transition: {
      ...SPRING_FOLLOW_THROUGH,
      delay: 0.04,
    },
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function GridPattern() {
  const columns = 41;
  const rows = 11;

  return (
    <div className="flex shrink-0 scale-105 flex-wrap items-center justify-center gap-x-px gap-y-px bg-[#FAF9F7]">
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: columns }).map((__, col) => {
          const index = row * columns + col;
          return (
            <div
              key={`${col}-${row}`}
              className={cn(
                "flex h-10 w-10 shrink-0 rounded-[2px]",
                index % 2 === 0
                  ? "bg-[#FAF9F7]"
                  : "bg-[#F4F1EC] shadow-[0px_0px_1px_2px_rgba(255,255,255,0.88)_inset]"
              )}
            />
          );
        })
      )}
    </div>
  );
}

export function FileUpload({
  lang,
  disabled = false,
  onFileSelected,
}: FileUploadProps) {
  const t = UI_COPY[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggedTileRef = useRef(false);

  const [hovered, setHovered] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    return () => {
      if (handoffTimerRef.current) {
        clearTimeout(handoffTimerRef.current);
      }
    };
  }, []);

  const acceptFile = (incoming: File | undefined) => {
    if (!incoming || disabled) return;
    if (handoffTimerRef.current) {
      clearTimeout(handoffTimerRef.current);
    }
    setSelectedFile(incoming);
    // Immediate <400ms tactile confirmation before transitioning to inspection view
    handoffTimerRef.current = setTimeout(() => {
      onFileSelected(incoming);
    }, 280);
  };

  const { getRootProps, isDragActive } = useDropzone({
    multiple: false,
    noClick: true,
    disabled,
    accept: {
      "application/pdf": [".pdf"],
      "text/plain": [".txt"],
      "text/csv": [".csv"],
      "image/png": [".png"],
      "image/jpeg": [".jpg", ".jpeg"],
    },
    onDrop: (acceptedFiles) => {
      acceptFile(acceptedFiles[0]);
    },
  });

  const handleOpenPicker = () => {
    if (disabled || selectedFile) return;
    fileInputRef.current?.click();
  };

  const activeLift = (hovered || isDragActive) && !selectedFile && !disabled;

  return (
    <div className="w-full" {...getRootProps()}>
      <motion.div
        onClick={handleOpenPicker}
        onPointerDown={setPointerOriginVars}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        whileHover={!selectedFile && !disabled ? "animate" : undefined}
        animate={activeLift ? "animate" : "initial"}
        className={cn(
          "origin-surface origin-surface-light group/file comic-card relative block min-h-[270px] w-full cursor-pointer overflow-hidden p-7 transition-colors sm:p-9",
          isDragActive
            ? "bg-amber-50"
            : "bg-white hover:bg-[#FFFEFB]",
          disabled && "cursor-not-allowed opacity-70"
        )}
      >
        <input
          ref={fileInputRef}
          id="bill-file-upload-input"
          type="file"
          accept=".pdf,.txt,.csv,.png,.jpg,.jpeg"
          disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            acceptFile(file);
          }}
          className="hidden"
        />

        {/* Aceternity subtle tiled grid with warm paper fade mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,white,transparent_78%)]"
        >
          <GridPattern />
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center text-center">
          <p className="text-sm font-medium text-zinc-900">{t.dropTitle}</p>
          <p className="mt-1 text-xs text-zinc-500">{t.dragToUploadHint}</p>

          <div className="relative mx-auto mt-6 w-full max-w-md">
            {selectedFile ? (
              <motion.div
                key={selectedFile.name}
                layoutId="file-upload"
                initial={{ scaleX: 1.05, scaleY: 0.94, opacity: 0.85 }}
                animate={{ scaleX: 1, scaleY: 1, opacity: 1 }}
                transition={SPRING_TACTILE}
                className="comic-card-sm relative z-20 mx-auto flex w-full flex-col items-start justify-between overflow-hidden p-4 text-left"
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAF9F7] text-zinc-700">
                      <FileText className="h-4 w-4" strokeWidth={1.5} />
                    </span>
                    <motion.p
                      initial={{ opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: EASE_ORGANIC }}
                      className="truncate text-sm font-medium text-zinc-900"
                    >
                      {selectedFile.name}
                    </motion.p>
                  </div>

                  <motion.span
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.05, ...SPRING_FOLLOW_THROUGH }}
                    className="shrink-0 rounded-md border border-zinc-200 bg-[#FAF9F7] px-2 py-0.5 text-xs font-medium text-zinc-700 tabular-nums"
                  >
                    {formatFileSize(selectedFile.size)}
                  </motion.span>
                </div>

                <div className="mt-2.5 flex w-full flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">
                    {selectedFile.type || "document"}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {t.modifiedLabel}{" "}
                    {new Date(selectedFile.lastModified).toLocaleDateString()}
                  </span>
                </div>

                <div className="mt-3 flex w-full items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <motion.div
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: 0.26, ease: EASE_ORGANIC }}
                      className="h-full rounded-full bg-emerald-600"
                    />
                  </div>
                  <span className="text-[11px] font-medium text-emerald-700">
                    {t.fileReadyNote}
                  </span>
                </div>
              </motion.div>
            ) : (
              <div className="relative flex flex-col items-center">
                <div className="relative flex h-28 w-full items-center justify-center">
                  {/* Floating primary tile: arc lift + squash on tap + vertical rubber-banding */}
                  <motion.div
                    layoutId="file-upload"
                    variants={mainCardVariants}
                    whileTap={SQUASH_TAP}
                    {...RUBBER_BAND_PROPS}
                    onDragStart={() => {
                      draggedTileRef.current = true;
                    }}
                    onDragEnd={() => {
                      setTimeout(() => {
                        draggedTileRef.current = false;
                      }, 80);
                    }}
                    onClick={(e) => {
                      if (draggedTileRef.current) {
                        e.stopPropagation();
                      }
                    }}
                    transition={SPRING_TACTILE}
                    className={cn(
                      "relative z-30 flex h-24 w-28 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-white",
                      "shadow-[4px_4px_0px_#18181b]"
                    )}
                  >
                    {isDragActive ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={SPRING_TACTILE}
                        className="flex flex-col items-center gap-1 text-zinc-900"
                      >
                        <Upload className="h-4 w-4" strokeWidth={1.75} />
                        <span className="text-[11px] font-medium">
                          {t.dropRelease}
                        </span>
                      </motion.div>
                    ) : (
                      <motion.div
                        animate={
                          activeLift ? { y: -2, scale: 1.06 } : { y: 0, scale: 1 }
                        }
                        transition={SPRING_TACTILE}
                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAF9F7] text-zinc-700"
                      >
                        <Upload className="h-4 w-4" strokeWidth={1.6} />
                      </motion.div>
                    )}
                  </motion.div>

                  {/* Dashed backing outline: Solid drawing depth + Follow-through settle */}
                  <motion.div
                    aria-hidden="true"
                    variants={secondaryFrameVariants}
                    className="pointer-events-none absolute z-20 h-24 w-28 rounded-xl border border-dashed border-zinc-400 bg-transparent"
                  />
                </div>

                {/* Von Restorff + Fitts's law: single high-contrast primary action target */}
                <motion.button
                  type="button"
                  disabled={disabled}
                  whileHover={ANTICIPATION_HOVER}
                  whileTap={SQUASH_TAP}
                  transition={SPRING_TACTILE}
                  onPointerDown={setPointerOriginVars}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenPicker();
                  }}
                  className="comic-btn origin-surface mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-amber-200 px-6 py-2.5 text-sm font-bold text-zinc-900 disabled:opacity-50"
                >
                  {disabled ? t.checkingBtn : t.chooseFileBtn}
                </motion.button>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
