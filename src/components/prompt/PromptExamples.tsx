"use client";

import { useState } from "react";
import Image from "next/image";
import { Expand } from "lucide-react";
import { cn } from "@/lib/utils";
import ExampleViewer, { type ExampleImage } from "./ExampleViewer";

/**
 * Tallest the stage may get.
 *
 * The frame is cut to each image's own ratio rather than to a fixed box, so
 * a 9:16 output gets a tall narrow frame and a 4:5 one a squarer frame —
 * nothing is letterboxed and nothing is cropped. Two constraints bound it:
 * the column's width, and this height cap so a 9:16 example does not run
 * off the bottom of the screen.
 *
 * Expressed as a max-*width* (`height x ratio`) rather than a max-height,
 * because clamping the height of a `width: 100%` box does not narrow it —
 * the box would just get squatter than the image and letterbox again.
 */
const MAX_STAGE_HEIGHT = "72vh";

/** Fallback for the rare example with no stored dimensions. */
const DEFAULT_RATIO = 0.8;

/**
 * The detail page's example gallery: one stage sized to the image, a
 * thumbnail rail, and click-to-enlarge into the shared ExampleViewer.
 *
 * Unlike PromptCard this has no hover-scrub. On a card, hover is the only
 * affordance available — there is no room for thumbnails and a click has to
 * navigate. Here the thumbnails do that job explicitly, and scrubbing would
 * actively fight them: every trip of the cursor down to the rail would rake
 * across the stage and change the image on the way.
 */
export default function PromptExamples({
  images,
  title,
  className,
}: {
  images: ExampleImage[];
  title: string;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);

  if (images.length === 0) return null;

  const current = images[index];
  const ratio =
    current.width && current.height
      ? current.width / current.height
      : DEFAULT_RATIO;

  return (
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <button
        type="button"
        onClick={() => setViewerOpen(true)}
        aria-label={`Open ${title} examples full size`}
        style={{
          aspectRatio: ratio,
          maxWidth: `calc(${MAX_STAGE_HEIGHT} * ${ratio})`,
        }}
        className="group relative mx-auto w-full cursor-zoom-in overflow-hidden rounded-2xl bg-muted shadow-[0_18px_40px_-20px_rgba(44,46,42,0.55)] transition-shadow hover:shadow-[0_22px_50px_-18px_rgba(44,46,42,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2"
      >
        {images.map((image, i) =>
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
                i === index ? "opacity-100" : "opacity-0",
              )}
            />
          ) : (
            <Image
              key={image.url}
              src={image.url}
              alt={image.alt || title}
              fill
              sizes="(max-width: 1024px) 100vw, 420px"
              draggable={false}
              priority={i === 0}
              // object-cover is safe now: the frame is cut to this image's own
              // ratio, so there is nothing to crop away.
              className={cn(
                "object-cover transition-opacity duration-300",
                i === index ? "opacity-100" : "opacity-0",
              )}
            />
          ),
        )}

        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
          <Expand className="h-3 w-3" />
          {images.length > 1 ? `${index + 1} / ${images.length}` : "View"}
        </span>
      </button>

      {current.caption && (
        <p className="max-w-prose text-center text-xs text-muted-foreground">
          {current.caption}
        </p>
      )}

      {images.length > 1 && (
        <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto px-1 pb-1">
          {images.map((image, i) => (
            <button
              key={image.url}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show example ${i + 1}`}
              aria-current={i === index}
              className={cn(
                "relative aspect-square w-14 shrink-0 overflow-hidden rounded-lg transition-all",
                i === index
                  ? "ring-2 ring-ink ring-offset-2"
                  : "opacity-55 hover:opacity-100",
              )}
            >
              {image.isVideo ? (
                <video
                  src={image.url}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Image
                  src={image.url}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              )}
            </button>
          ))}
        </div>
      )}

      <ExampleViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        images={images}
        title={title}
        startIndex={index}
      />
    </div>
  );
}
