"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { cn } from "@/lib/utils";
import { Badge } from "./badge";

export interface HeroCarouselImage {
  url: string;
  alt: string;
}

interface HeroCarouselProps {
  images: HeroCarouselImage[];
  className?: string;
}

/* ── The ring ───────────────────────────────────────────────────────────
   Every panel is a face on a cylinder. Two properties put it there:
   `rotateY: -i * step` aims it outward, and `transformOrigin: 50% 50% R`
   paired with `z: -R` pushes its pivot onto the cylinder's axis, so the panel
   comes to rest on the surface at radius R. Spinning the parent ring on Y
   then turns the whole drum, and `backfaceVisibility: hidden` drops the
   panels facing away so only the front arc is ever painted.

   Sizing runs backwards from the stage width, because a drum's on-screen
   width is a consequence of its radius, not something you can set directly:

     1. Target a radius that spans the stage.
     2. Count how many panels of the given width fit around a circle that
        big without gapping — R = (w/2)/tan(pi/N) inverted for N.
     3. Round that up to a whole number of image cycles, so the images
        repeat evenly around the drum rather than seaming.
     4. Recompute R from the final count, so the panels sit exactly as
        far apart as GAP_FACTOR asks.

   Step 3 is why the panel count is not the image count: seven panels can
   only ever make a small drum, and enlarging it without adding panels just
   scatters seven cards around an empty circle. */
const AUTO_SPIN = true; // idle drift; set false for a ring that only moves on drag
const SPIN_SECONDS = 100; // one full idle revolution
const DRAG_SENSITIVITY = 0.016; // degrees of spin per pixel dragged
/* How curved the drum reads comes down to the ratio between its radius and
   the camera distance. At R/P ~0.25 the projection is near-orthographic and
   the panels line up almost flat; pulling the camera in to R/P ~0.7 is what
   makes the sides visibly turn away and recede.

   PERSPECTIVE_RATIO and RADIUS_RATIO have to move together: span works out
   to 2R * P/(P+R), so shortening the camera distance alone would shrink the
   drum back off the edges of the screen. A wider GAP_FACTOR then buys curve
   from the other direction — it needs fewer panels to fill the circle, which
   widens the angle between neighbours. */
const GAP_FACTOR = 1.1; // >1 opens a gap between neighbouring panels
const RADIUS_RATIO = 0.8; // drum radius as a fraction of stage width
const PERSPECTIVE_RATIO = 1.35; // camera distance as a multiple of stage width

/** Panel size for the stage width, ~50% of a phone down to ~16% of a wide
 *  desktop — the drum shows fewer, larger cards as the screen narrows. */
function panelSize(width: number) {
  if (width < 480) return { w: 190, h: 264 };
  if (width < 768) return { w: 216, h: 300 };
  if (width < 1280) return { w: 264, h: 366 };
  return { w: 304, h: 422 };
}

/**
 * The parallax rides on `background-position`, which needs the image to be
 * wider than the panel to have anything to pan across. Cloudinary crops to a
 * landscape ratio with `g_auto` so the subject survives the crop, and
 * `background-size: cover` then leaves exactly that surplus as slack.
 * Non-Cloudinary URLs pass through untouched.
 */
function wideCrop(url: string, panelWidth: number) {
  // Two variants only. A phone has no use for a 900px crop, but sizing the
  // request off the exact panel width would mint a new URL — and a new
  // download — at every breakpoint.
  const w = panelWidth <= 216 ? 560 : 900;
  return url.includes("/image/upload/")
    ? url.replace(
        "/image/upload/",
        `/image/upload/f_auto,q_auto,c_fill,g_auto,w_${w},h_${Math.round(w / 1.18)}/`,
      )
    : url;
}

export function HeroCarousel({ images, className }: HeroCarouselProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const proxyRef = useRef<HTMLDivElement>(null);
  const idleRef = useRef<gsap.core.Tween | null>(null);
  const reducedRef = useRef(false);
  const introPlayed = useRef(false);
  // Survives the rebuild that a breakpoint change triggers, so rotating the
  // phone mid-spin resumes the drum where it was instead of snapping to zero.
  const rotationRef = useRef(0);
  const [stageW, setStageW] = useState(0);
  const [active, setActive] = useState(0);

  const count = images.length;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    // Quantised to 20px. The whole GSAP setup is rebuilt whenever this
    // changes, and on mobile the stage width twitches by a pixel or two as
    // scrollbars and browser chrome come and go.
    const observer = new ResizeObserver(([entry]) =>
      setStageW(Math.round(entry.contentRect.width / 20) * 20),
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const geometry = useMemo(() => {
    if (!stageW || count === 0) return null;
    const { w, h } = panelSize(stageW);

    const targetRadius = stageW * RADIUS_RATIO;
    // How many panels of width w tile a circle of that radius, allowing for
    // the gap. Then round up to a whole number of image cycles.
    const fits = Math.PI / Math.atan((w * GAP_FACTOR) / (2 * targetRadius));
    const panelCount = Math.max(count, Math.ceil(fits / count) * count);
    const step = 360 / panelCount;
    const radius = (w / 2 / Math.tan(Math.PI / panelCount)) * GAP_FACTOR;

    return { w, h, panelCount, step, radius };
  }, [stageW, count]);

  /** The drum's panels, with the image list repeated around it. */
  const panels = useMemo(() => {
    if (!geometry) return [];
    return Array.from({ length: geometry.panelCount }, (_, j) => ({
      ...images[j % count],
      imageIndex: j % count,
    }));
  }, [geometry, images, count]);

  const stopIdle = useCallback(() => {
    idleRef.current?.kill();
    idleRef.current = null;
  }, []);

  /* Always built fresh from wherever the drum currently sits. A relative
     `-=360` bakes its start and end in at creation, so a tween that was
     paused across a drag would snap back to a stale range on resume —
     rebuilding is the only way the idle drift survives being interrupted. */
  const startIdle = useCallback(() => {
    const ring = ringRef.current;
    if (!ring || !AUTO_SPIN || reducedRef.current) return;
    idleRef.current?.kill();
    idleRef.current = gsap.to(ring, {
      rotationY: "-=360",
      duration: SPIN_SECONDS,
      ease: "none",
      repeat: -1,
    });
  }, []);

  const spinTo = useCallback(
    (imageIndex: number) => {
      const ring = ringRef.current;
      if (!ring || !geometry) return;
      stopIdle();
      const current = gsap.getProperty(ring, "rotationY") as number;

      // That image sits at several places around the drum now, so aim for
      // whichever copy is closest — wrapping into ±180 keeps it the short
      // way round rather than unwinding through every panel in between.
      let delta = Infinity;
      for (let j = imageIndex; j < geometry.panelCount; j += count) {
        const candidate = gsap.utils.wrap(
          -180,
          180,
          j * geometry.step - current,
        );
        if (Math.abs(candidate) < Math.abs(delta)) delta = candidate;
      }
      if (!Number.isFinite(delta)) return;

      gsap.to(ring, {
        rotationY: current + delta,
        duration: reducedRef.current ? 0 : 1,
        ease: "power3.inOut",
        onComplete: startIdle,
      });
    },
    [geometry, count, startIdle, stopIdle],
  );

  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    const proxy = proxyRef.current;
    if (!stage || !ring || !proxy || !geometry) return;

    gsap.registerPlugin(Draggable, InertiaPlugin);
    reducedRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const { panelCount, step, radius } = geometry;

    const ctx = gsap.context(() => {
      const panelEls = gsap.utils.toArray<HTMLElement>(".hero-ring-panel");

      gsap.set(ring, { rotationY: rotationRef.current });
      gsap.set(panelEls, {
        rotateY: (i: number) => i * -step,
        transformOrigin: `50% 50% ${radius}px`,
        z: -radius,
        backfaceVisibility: "hidden",
      });

      /** Repaints the parallax offsets from the drum's current rotation. */
      const syncParallax = () => {
        const rotation = gsap.getProperty(ring, "rotationY") as number;
        panelEls.forEach((panel, i) => {
          const turn = gsap.utils.wrap(0, 360, rotation - 180 - i * step);
          panel.style.backgroundPositionX = `${(turn / 360) * 100}%`;
        });
      };

      // The drum's rotation is the single source of truth for which panel is
      // facing front, so read it back per frame rather than tracking it in
      // parallel and hoping the two stay in step.
      const watchActive = () => {
        const rotation = gsap.getProperty(ring, "rotationY") as number;
        rotationRef.current = rotation;
        const panel = gsap.utils.wrap(
          0,
          panelCount,
          Math.round(rotation / step),
        );
        const index = panel % count;
        setActive((prev) => (prev === index ? prev : index));
      };

      syncParallax();
      gsap.ticker.add(syncParallax);
      gsap.ticker.add(watchActive);

      if (!reducedRef.current && !introPlayed.current) {
        introPlayed.current = true;
        gsap.from(panelEls, {
          duration: 1.4,
          y: 200,
          opacity: 0,
          stagger: 0.04,
          ease: "expo",
        });
      }

      startIdle();

      /* Draggable drives a throwaway proxy along X, and that horizontal
         distance is mapped onto the drum's rotation. Dragging the proxy
         rather than the ring itself is what lets InertiaPlugin carry the
         spin on after release — it can throw a plain X value, but not a
         rotation living on a 3D transform. */
      let last = 0;
      const spinBy = (x: number) => {
        gsap.set(ring, { rotationY: `-=${(x - last) * DRAG_SENSITIVITY}` });
        last = x;
      };

      const draggable = Draggable.create(proxy, {
        type: "x",
        trigger: stage,
        inertia: !reducedRef.current,
        allowNativeTouchScrolling: true, // vertical swipes still scroll the page
        onPress() {
          last = this.x;
          stopIdle();
          gsap.killTweensOf(ring);
          gsap.set(stage, { cursor: "grabbing" });
        },
        onDrag() {
          spinBy(this.x);
        },
        onThrowUpdate() {
          spinBy(this.x);
        },
        onRelease() {
          gsap.set(stage, { cursor: "grab" });
          // A press with no throw behind it gets no onThrowComplete, so the
          // drift would never come back without this branch.
          if (!this.isThrowing) startIdle();
        },
        onThrowComplete() {
          startIdle();
        },
      })[0];

      return () => {
        gsap.ticker.remove(syncParallax);
        gsap.ticker.remove(watchActive);
        draggable?.kill();
        stopIdle();
      };
    }, stageRef);

    return () => ctx.revert();
  }, [geometry, count, startIdle, stopIdle]);

  if (count === 0) return null;

  return (
    <div>
      <div className="mx-auto mt-12 flex w-full max-w-3xl flex-col items-center gap-3 px-5 text-center sm:mt-16 sm:gap-4 sm:px-6 lg:mt-[100px] lg:w-[90vw]">
        <Badge className="whitespace-normal rounded-full bg-orange-300 text-center text-xs leading-snug text-black dark:bg-orange-950 dark:text-orange-300 sm:text-sm">
          Turn your photos into viral Instagram trends
        </Badge>

        {/* Main Heading */}
        <h1
          className="font-display text-balance text-[1.75rem] font-bold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-[44px]"
          style={{ fontFamily: "'BIZ UDPMincho', sans-serif" }}
        >
          Engage Audiences with Viral Post, Reel and Viral AI Contents
        </h1>
      </div>
      <div className={cn("relative", className)}>
        <div
          ref={stageRef}
          className="relative w-full cursor-grab touch-pan-y select-none"
          style={{
            height: geometry ? geometry.h - 70 : 300,
            perspective: stageW ? stageW * PERSPECTIVE_RATIO : 2000,
          }}
        >
          {/* Draggable's drag target. Never painted — it exists only to give
            InertiaPlugin a plain X value it can throw. */}
          <div ref={proxyRef} className="invisible absolute" />

          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{
              width: geometry?.w,
              height: geometry?.h,
              transformStyle: "preserve-3d",
            }}
          >
            <div
              ref={ringRef}
              className="h-full w-full"
              style={{ transformStyle: "preserve-3d" }}
            >
              {panels.map((panel, j) => (
                <div
                  key={`${panel.url}-${j}`}
                  role="img"
                  aria-label={panel.alt}
                  className={cn(
                    "hero-ring-panel absolute inset-0 rounded-[26px] bg-card bg-cover",
                    "shadow-[0_24px_50px_-18px_rgba(44,46,42,0.6)] ring-1 ring-ink/10",
                  )}
                  style={{
                    backgroundImage: `url(${wideCrop(panel.url, geometry?.w ?? 0)})`,
                    backgroundPositionY: "50%",
                  }}
                  onClick={() => spinTo(panel.imageIndex)}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 px-4">
          {images.map((image, i) => (
            <button
              key={image.url}
              type="button"
              onClick={() => spinTo(i)}
              aria-label={`Show image ${i + 1} of ${count}`}
              aria-current={i === active}
              className={cn(
                "h-2.5 rounded-full border-2 border-ink transition-all duration-300",
                i === active
                  ? "w-7 bg-lime"
                  : "w-2.5 bg-transparent hover:bg-ink/20",
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
