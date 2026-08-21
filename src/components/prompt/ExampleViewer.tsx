"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export interface ExampleImage {
  url: string;
  alt: string;
  isVideo: boolean;
  caption?: string | null;
  /** Real pixel dimensions, used to size a frame to the image rather than
   *  forcing every output into one box. Every stored example has them. */
  width?: number | null;
  height?: number | null;
}

/**
 * Full-size gallery over a prompt's examples.
 *
 * Shared by PromptCard (opened by press-and-hold) and the detail page's
 * gallery (opened by click), so the two never drift into two different
 * lightboxes with two different keyboard behaviours.
 */
export default function ExampleViewer({
  open,
  onOpenChange,
  images,
  title,
  startIndex,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  images: ExampleImage[];
  title: string;
  startIndex: number;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(startIndex);

  // Jump to whichever example was showing when the viewer was opened, without
  // animating — it should open on that image, not scroll to it.
  useEffect(() => {
    if (!open) return;
    setIndex(startIndex);
    const track = trackRef.current;
    if (track) track.scrollLeft = startIndex * track.clientWidth;
  }, [open, startIndex]);

  const go = (next: number) => {
    const track = trackRef.current;
    const clamped = Math.min(images.length - 1, Math.max(0, next));
    setIndex(clamped);
    track?.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
  };

  // Radix traps focus in the dialog, so these only fire while it is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const current = images[index];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl border-0 bg-transparent p-0 shadow-none">
        <DialogTitle className="sr-only">{title} — examples</DialogTitle>

        <div
          ref={trackRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg"
        >
          {images.map((image) => (
            <div
              key={image.url}
              className="relative h-[70vh] w-full shrink-0 snap-center"
            >
              {image.isVideo ? (
                <video
                  src={image.url}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : (
                <Image
                  src={image.url}
                  alt={image.alt || title}
                  fill
                  sizes="90vw"
                  className="object-contain"
                />
              )}
            </div>
          ))}
        </div>

        {current?.caption && (
          <p className="px-4 text-center text-sm text-white/80">
            {current.caption}
          </p>
        )}

        {images.length > 1 && (
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              aria-label="Previous example"
              className="rounded-full bg-white/90 p-2 text-ink transition-opacity hover:bg-white disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <span className="font-mono text-sm text-white">
              {index + 1} / {images.length}
            </span>

            <button
              type="button"
              onClick={() => go(index + 1)}
              disabled={index === images.length - 1}
              aria-label="Next example"
              className="rounded-full bg-white/90 p-2 text-ink transition-opacity hover:bg-white disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
