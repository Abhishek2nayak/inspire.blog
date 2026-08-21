import Image from "next/image";
import { cn } from "@/lib/utils";

interface HeroCollageImage {
  url: string;
  alt: string;
}

interface HeroCollageProps {
  images: HeroCollageImage[];
  className?: string;
}


export function HeroCollage({ images, className }: HeroCollageProps) {
  const img = images.slice(0, 7);
  if (img.length < 7) return null;

  const frame =
    "absolute overflow-hidden rounded-md border-2 border-ink bg-card shadow-[4px_4px_0_0_var(--ink)] motion-safe:animate-[float-up_7s_ease-in-out_infinite]";

  return (
    <div
      className={cn(
        "relative mx-auto h-[300px] w-full max-w-3xl sm:h-[440px] lg:h-[520px]",
        className
      )}
    >
      {/* Center */}
      <div
        className={cn(
          frame,
          "left-1/2 top-1/2 z-30 h-[190px] w-[150px] -translate-x-1/2 -translate-y-1/2 sm:h-[300px] sm:w-[230px]"
        )}
        style={{ animationDelay: "0s" }}
      >
        <Image src={img[0].url} alt={img[0].alt} fill sizes="230px" className="object-cover" priority />
      </div>

      {/* Top-left */}
      <div
        className={cn(
          frame,
          "left-[2%] top-[6%] z-10 h-[110px] w-[92px] -rotate-6 sm:left-[10%] sm:top-[10%] sm:h-[170px] sm:w-[140px]"
        )}
        style={{ animationDelay: "-1.2s" }}
      >
        <Image src={img[1].url} alt={img[1].alt} fill sizes="140px" className="object-cover" />
      </div>

      {/* Top-right */}
      <div
        className={cn(
          frame,
          "right-[2%] top-[2%] z-10 h-[100px] w-[86px] rotate-6 sm:right-[12%] sm:top-[4%] sm:h-[150px] sm:w-[128px]"
        )}
        style={{ animationDelay: "-2.5s" }}
      >
        <Image src={img[2].url} alt={img[2].alt} fill sizes="128px" className="object-cover" />
      </div>

      {/* Bottom-right */}
      <div
        className={cn(
          frame,
          "bottom-[4%] right-[0%] z-30 h-[120px] w-[100px] rotate-3 sm:bottom-[8%] sm:right-[8%] sm:h-[190px] sm:w-[160px]"
        )}
        style={{ animationDelay: "-3.5s" }}
      >
        <Image src={img[3].url} alt={img[3].alt} fill sizes="160px" className="object-cover" />
      </div>

      {/* Bottom-left */}
      <div
        className={cn(
          frame,
          "bottom-[0%] left-[0%] z-30 h-[110px] w-[92px] -rotate-3 sm:bottom-[4%] sm:left-[10%] sm:h-[175px] sm:w-[148px]"
        )}
        style={{ animationDelay: "-5.2s" }}
      >
        <Image src={img[5].url} alt={img[5].alt} fill sizes="148px" className="object-cover" />
      </div>

      {/* Far-right — hidden below sm, no room to breathe on a phone width */}
      <div
        className={cn(
          frame,
          "hidden sm:block sm:right-[-2%] sm:top-1/2 sm:h-[160px] sm:w-[132px] sm:-translate-y-[65%] sm:rotate-2"
        )}
        style={{ animationDelay: "-4.8s" }}
      >
        <Image src={img[4].url} alt={img[4].alt} fill sizes="132px" className="object-cover" />
      </div>

      {/* Far-left — hidden below sm */}
      <div
        className={cn(
          frame,
          "hidden sm:block sm:left-[-2%] sm:top-[22%] sm:h-[150px] sm:w-[124px] sm:-rotate-2"
        )}
        style={{ animationDelay: "-6s" }}
      >
        <Image src={img[6].url} alt={img[6].alt} fill sizes="124px" className="object-cover" />
      </div>
    </div>
  );
}
