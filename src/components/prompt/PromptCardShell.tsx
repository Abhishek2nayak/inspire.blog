"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";
import type { ExampleImage } from "./ExampleViewer";

/**
 * Lazily mounted, and only once a card has actually been opened.
 *
 * Every card used to render this unconditionally. A closed Radix Dialog
 * portals nothing to the DOM, but the subtree still ran through SSR and
 * shipped in the payload — twenty times per grid, for a lightbox that opens
 * on a 450ms press-and-hold almost nobody performs. `ssr: false` is safe
 * here because the viewer is unreachable without a pointer interaction.
 */
const ExampleViewer = dynamic(() => import("./ExampleViewer"), { ssr: false });

export type CardImage = ExampleImage;

/** How long a press has to be held before the full viewer opens. */
const HOLD_MS = 450;
/** Movement past this cancels the hold — the user is scrolling, not holding. */
const HOLD_SLOP = 12;

/**
 * The interactive frame of a prompt card.
 *
 * Everything visible sits in layers over one image stack, with `children`
 * (the caption block, rendered on the server) floating on top. That layer is
 * `pointer-events-none` so clicks fall through to the card-wide hit area the
 * caption's title link projects — anything inside it that needs its own click
 * has to opt back in with `pointer-events-auto` and `relative`.
 *
 * The prompt body deliberately never reaches this component. It stays on the
 * server side of the boundary in PromptCard, so a paid prompt's text is not
 * serialized into the page for anyone to read out of the payload.
 */
export default function PromptCardShell({
  title,
  images,
  featured = false,
  fallback,
  children,
  className,
}: {
  title: string;
  images: CardImage[];
  featured?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  /* Latches on first open and never resets, so the viewer stays mounted for
     the rest of this card's life. Unmounting on close would mount/unmount on
     every open and cut the close transition short. */
  const [everOpened, setEverOpened] = useState(false);
  /* Stacked images download even at opacity 0, so a grid of six cards would
     pull thirty-odd files on first paint. Only the first is mounted up front.
     The rest mount on pointer *enter* rather than when the scrub first
     reaches them — mounting on arrival meant the download only started at the
     moment the image was needed, so the tick bar appeared instantly while the
     frame sat empty waiting on the fetch. Entering the card is the earliest
     honest signal that the others are about to be wanted. */
  const [mounted, setMounted] = useState(1);

  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = useRef({ x: 0, y: 0 });
  const suppressClick = useRef(false);
  const pointerKind = useRef<string>("mouse");

  const many = images.length > 1;

  const reveal = useCallback((next: number) => {
    setIndex(next);
    setMounted((m) => Math.max(m, next + 1));
  }, []);

  const cancelHold = useCallback(() => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  useEffect(() => cancelHold, [cancelHold]);

  /* ── Hover scrub ──
     The cursor's horizontal position over the card picks the example, the
     way a photo carousel on a listing site does. It reads as scrubbing
     rather than a slideshow: the user controls it, so nothing moves that
     they did not ask to move. */
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (holdTimer.current) {
      const dx = Math.abs(e.clientX - holdStart.current.x);
      const dy = Math.abs(e.clientY - holdStart.current.y);
      if (dx > HOLD_SLOP || dy > HOLD_SLOP) cancelHold();
    }

    if (!many || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const next = Math.min(
      images.length - 1,
      Math.max(0, Math.floor(ratio * images.length)),
    );
    if (next !== index) reveal(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    pointerKind.current = e.pointerType;
    if (images.length === 0) return;
    holdStart.current = { x: e.clientX, y: e.clientY };
    cancelHold();
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      // The press turned into a hold, so the release that follows must not
      // also be treated as a click on the link.
      suppressClick.current = true;
      setMounted(images.length);
      setEverOpened(true);
      setViewerOpen(true);
    }, HOLD_MS);
  };

  return (
    <>
      <article
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
        onPointerEnter={() => setMounted(images.length)}
        onPointerLeave={() => {
          cancelHold();
          if (many) setIndex(0);
        }}
        onClickCapture={(e) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
        onContextMenu={(e) => {
          // Android fires contextmenu on long-press, which would slap the
          // native image menu over the viewer. Desktop right-click is left
          // alone so "open image in new tab" still works.
          if (pointerKind.current !== "mouse") e.preventDefault();
        }}
        className={cn(
          "group relative isolate aspect-[4/5] select-none overflow-hidden rounded-[26px] bg-muted",
          featured
            ? "border-2 border-ink shadow-[5px_5px_0_0_var(--ink)]"
            : "border-2 border-ink",
          className,
        )}
      >
        <div className="absolute inset-0 z-0">
          {images.length === 0
            ? fallback
            : images.slice(0, mounted).map((image, i) =>
                image.isVideo ? (
                  <video
                    key={image.url}
                    src={image.url}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
                      // Image 0 stays painted underneath the stack. A newly
                      // mounted overlay is transparent until it decodes, and
                      // without a backstop the frame would flash empty.
                      i === 0 || i === index ? "opacity-100" : "opacity-0",
                    )}
                  />
                ) : (
                  <Image
                    key={image.url}
                    src={image.url}
                    alt={image.alt || title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    draggable={false}
                    className={cn(
                      "object-cover transition-opacity duration-300",
                      // Image 0 stays painted underneath the stack. A newly
                      // mounted overlay is transparent until it decodes, and
                      // without a backstop the frame would flash empty.
                      i === 0 || i === index ? "opacity-100" : "opacity-0",
                    )}
                  />
                ),
              )}
        </div>

        {/* Reaches roughly two-thirds up: the caption runs to three lines and
            needs opaque ground under all of it, not just the last line. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/3 bg-gradient-to-t from-black via-black/75 to-transparent" />

        {many && (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex gap-1 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            {images.map((image, i) => (
              <span
                key={image.url}
                className={cn(
                  "h-0.5 flex-1 rounded-full transition-colors",
                  i === index ? "bg-white" : "bg-white/40",
                )}
              />
            ))}
          </div>
        )}

        {/* No stretched <a> of its own. The caption's title link carries an
            `after:absolute after:inset-0` that covers this whole box, so the
            card's one link has real anchor text instead of a bare aria-label
            — these listing pages are the site's internal linking to every
            prompt, and an empty anchor throws that away.

            This layer is pointer-events-none so clicks land on that overlay;
            controls that need their own click opt back in with
            `pointer-events-auto` and `relative`. */}
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col">
          {children}
        </div>
      </article>

      {everOpened && (
        <ExampleViewer
          open={viewerOpen}
          onOpenChange={setViewerOpen}
          images={images}
          title={title}
          startIndex={index}
        />
      )}
    </>
  );
}
