/**
 * Custom next/image loader, used instead of Next's built-in optimizer.
 *
 * WHY: the built-in optimizer is a server route that downloads, resizes and
 * re-encodes every image on the fly. On Vercel that was billed CPU; on Workers
 * it would be billed CPU *and* count against the request's time budget. Since
 * every content image already lives in Cloudinary, Cloudinary can do the
 * resize at the CDN edge for free and the Worker never touches image bytes.
 *
 * Setting `loaderFile` replaces the optimizer globally, so this function sees
 * every <Image>, not just the Cloudinary ones — hence the pass-throughs below.
 */

type LoaderArgs = { src: string; width: number; quality?: number };

const CLOUDINARY_DELIVERY = "https://res.cloudinary.com/";

export default function cloudinaryImageLoader({ src, width, quality }: LoaderArgs): string {
  // Anything not served by Cloudinary — Google/GitHub avatars, DiceBear, and
  // files under /public — is returned untouched and loads at its natural size.
  // Rewriting these into Cloudinary would mean proxying third-party avatars
  // through our account, which is both a bandwidth bill and a privacy leak.
  if (!src.startsWith(CLOUDINARY_DELIVERY)) {
    return src;
  }

  // A delivery URL is <base>/upload/<transformations>/<version>/<public_id>.
  // Transformations are injected directly after /upload/ so any already
  // present in the stored URL are preserved rather than replaced.
  const marker = "/upload/";
  const at = src.indexOf(marker);
  if (at === -1) {
    return src;
  }

  // f_auto negotiates WebP/AVIF from the Accept header, q_auto picks a quality
  // per image, c_limit never upscales past the original.
  const params = [`w_${width}`, "c_limit", "f_auto", `q_${quality ?? "auto"}`].join(",");

  return `${src.slice(0, at + marker.length)}${params}/${src.slice(at + marker.length)}`;
}
