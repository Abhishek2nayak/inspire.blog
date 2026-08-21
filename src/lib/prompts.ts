/**
 * The "what am I making" and "which model" axes.
 *
 * These are ORTHOGONAL to the topic clusters in ./categories.ts. A prompt has
 * one category (topic) and one output type (artifact), and they cross-cut:
 * "AI Image & Design" × "YouTube thumbnail" is a real page, and so is
 * "AI Image & Design" × "Instagram carousel".
 *
 * Output types are a closed set and map 1:1 to the Prisma `OutputType` enum.
 * AI models are deliberately NOT an enum — see prisma/schema.prisma.
 */
import type { ChipColor } from "./categories";

/* ─────────────────────────── output types ─────────────────────────── */

/** Mirrors the Prisma `OutputType` enum exactly. Keep both in sync. */
export type OutputTypeSlug =
  | "INSTAGRAM_POST"
  | "INSTAGRAM_CAROUSEL"
  | "INSTAGRAM_STORY"
  | "YOUTUBE_THUMBNAIL"
  | "REEL_SHORT"
  | "BANNER"
  | "POSTER"
  | "LOGO"
  | "PRODUCT_SHOT"
  | "AVATAR"
  | "AD_CREATIVE";

export interface OutputTypeDef {
  /** Prisma enum value. */
  value: OutputTypeSlug;
  /** URL segment for /prompts/for/[output]. */
  slug: string;
  name: string;
  /** Short label for chips and filter pills. */
  short: string;
  tagline: string;
  /** Intro paragraph for the pillar page (helps it rank). */
  description: string;
  /** Typical aspect ratio, shown as a hint. */
  ratio: string;
  chip: ChipColor;
}

export const OUTPUT_TYPES: OutputTypeDef[] = [
  {
    value: "YOUTUBE_THUMBNAIL",
    slug: "youtube-thumbnails",
    name: "YouTube thumbnails",
    short: "Thumbnails",
    tagline: "Frames that earn the click",
    description:
      "AI prompts for YouTube thumbnails — high-contrast faces, bold props, and readable-at-120px compositions. Each one comes with the example output it produced and notes on what to change for your niche.",
    ratio: "16:9",
    chip: "coral",
  },
  {
    value: "REEL_SHORT",
    slug: "reels-and-shorts",
    name: "Reels & Shorts",
    short: "Reels",
    tagline: "Vertical video that holds",
    description:
      "Text-to-video and AI editing prompts for Reels, Shorts and TikToks — hook shots, b-roll, transitions and loops, sized 9:16 and built to survive the first two seconds.",
    ratio: "9:16",
    chip: "green",
  },
  {
    value: "INSTAGRAM_POST",
    slug: "instagram-posts",
    name: "Instagram posts",
    short: "IG posts",
    tagline: "Single-frame scroll-stoppers",
    description:
      "AI image prompts for Instagram feed posts — quote cards, lifestyle scenes, flat lays and product moments that read well at thumbnail size in a crowded grid.",
    ratio: "4:5",
    chip: "lilac",
  },
  {
    value: "INSTAGRAM_CAROUSEL",
    slug: "instagram-carousels",
    name: "Instagram carousels",
    short: "Carousels",
    tagline: "Swipeable, consistent sets",
    description:
      "AI image prompts for multi-slide Instagram carousels where every frame shares a visual system — consistent palette, type and lighting across 5 to 10 slides.",
    ratio: "4:5",
    chip: "lilac",
  },
  {
    value: "INSTAGRAM_STORY",
    slug: "instagram-stories",
    name: "Instagram stories",
    short: "Stories",
    tagline: "Full-bleed vertical",
    description:
      "AI image prompts for Instagram stories — full-bleed 9:16 backgrounds and story frames with deliberate empty space for stickers, polls and captions.",
    ratio: "9:16",
    chip: "lilac",
  },
  {
    value: "BANNER",
    slug: "banners",
    name: "Banners & headers",
    short: "Banners",
    tagline: "Wide, and safe to crop",
    description:
      "AI prompts for YouTube channel art, X headers, LinkedIn banners and website heroes — wide compositions that survive aggressive centre-cropping across devices.",
    chip: "yellow",
    ratio: "16:9",
  },
  {
    value: "AD_CREATIVE",
    slug: "ad-creative",
    name: "Ad creative",
    short: "Ads",
    tagline: "Built to convert",
    description:
      "AI image prompts for paid-social creative — hero shots, before/after frames, UGC-style scenes and offer cards with room reserved for headline and CTA.",
    ratio: "1:1",
    chip: "coral",
  },
  {
    value: "PRODUCT_SHOT",
    slug: "product-shots",
    name: "Product shots",
    short: "Products",
    tagline: "Studio look, no studio",
    description:
      "AI product photography prompts — seamless backdrops, controlled reflections, lifestyle staging and packaging mockups without a lighting rig.",
    ratio: "1:1",
    chip: "green",
  },
  {
    value: "LOGO",
    slug: "logos-and-marks",
    name: "Logos & marks",
    short: "Logos",
    tagline: "Simple, scalable marks",
    description:
      "AI prompts for logo concepts, monograms and app icons that stay legible when scaled down — plus how to iterate a concept into something usable.",
    ratio: "1:1",
    chip: "yellow",
  },
  {
    value: "POSTER",
    slug: "posters",
    name: "Posters & flyers",
    short: "Posters",
    tagline: "Print-ready layouts",
    description:
      "AI image prompts for event posters, flyers and announcement graphics — with real typographic hierarchy and space reserved for the details that matter.",
    ratio: "2:3",
    chip: "lilac",
  },
  {
    value: "AVATAR",
    slug: "avatars-and-headshots",
    name: "Avatars & headshots",
    short: "Avatars",
    tagline: "Profile pictures that read",
    description:
      "AI headshot and avatar prompts for profile pictures — consistent lighting and framing that stay recognisable in a 40px circle.",
    ratio: "1:1",
    chip: "lime",
  },
];

export const OUTPUT_TYPE_SLUGS = OUTPUT_TYPES.map((o) => o.slug);

export function getOutputType(slug: string): OutputTypeDef | undefined {
  return OUTPUT_TYPES.find((o) => o.slug === slug);
}

export function getOutputTypeByValue(value: string): OutputTypeDef | undefined {
  return OUTPUT_TYPES.find((o) => o.value === value);
}

/** Enum values, for the AI writer's json_schema. */
export const OUTPUT_TYPE_VALUES = OUTPUT_TYPES.map((o) => o.value);

/* ─────────────────────────── AI models ─────────────────────────── */

/**
 * Seed data for the `AiModel` table. This is a TABLE not an enum precisely
 * because this list churns — new models ship monthly, and a launch is exactly
 * when you want to publish prompts fastest. Adding one here is a seed re-run,
 * not a schema migration.
 */
export interface AiModelDef {
  slug: string;
  name: string;
  vendor: string;
  kind: "IMAGE" | "VIDEO" | "TEXT";
  url: string;
  /**
   * Pillar-page intro for /models/[slug]. Paragraphs are separated by a blank
   * line and rendered as separate <p> elements by the page.
   *
   * CONVENTION — the FIRST paragraph is also the page's meta description, so
   * write it to stand alone: what the model is and its single strongest
   * quality, ideally under ~155 characters so it isn't truncated in search
   * results. Later paragraphs cover honest limitations and how to prompt it,
   * which is what makes these pages worth ranking rather than just existing.
   */
  blurb: string;
}

export const AI_MODELS: AiModelDef[] = [
  {
    slug: "midjourney",
    name: "Midjourney",
    vendor: "Midjourney",
    kind: "IMAGE",
    url: "https://www.midjourney.com",
    blurb:
      "Midjourney is the model to reach for when an image needs to look styled rather than literal — it has a house aesthetic most other models can only imitate.\n\n" +
      "That aesthetic is the trade. Midjourney will make an ordinary prompt look good, but it resists precise instruction, and it still struggles with readable text inside an image, close-up hands, and scenes that need several named characters interacting. Those are model-level limits: no amount of prompt tuning fixes them in a single render.\n\n" +
      "Prompt it short and confident, then tune with parameters rather than more words. Describe the subject first, then composition, then style. Reach for --style raw when you want grit instead of polish, --sref to hold one look across a series, and try the same prompt at --stylize 100 and 300 before going higher — past that it tends to drift off-brief.",
  },
  {
    slug: "nano-banana",
    name: "Nano Banana",
    vendor: "Google",
    kind: "IMAGE",
    url: "https://gemini.google.com",
    blurb:
      "Nano Banana is Google's Gemini image model, and the most reliable choice for editing a photo you already have or keeping one character consistent across a whole set.\n\n" +
      "That consistency is why it suits carousels, series and product shots more than one-off hero images. It also carries unusually good world knowledge, and handles text inside an image — infographics, packaging, mockups — where most image models fall apart. It ships in two tiers: a fast, versatile variant for everyday work, and a Pro variant for complex briefs and brand-accurate output.\n\n" +
      "Prompts work best when they fill four slots: subject with identifying detail, scene and composition including where the camera sits, style and medium, then technical notes like lighting, lens or aspect ratio. Because it edits conversationally, correcting one thing at a time is usually faster than rewriting the whole prompt.",
  },
  {
    slug: "chatgpt-image",
    name: "ChatGPT Image",
    vendor: "OpenAI",
    kind: "IMAGE",
    url: "https://chatgpt.com",
    blurb:
      "ChatGPT Image is the strongest model available for pictures that contain readable text — titles, labels, packaging, interfaces — and for fixing an image by describing what's wrong with it.\n\n" +
      "Its advantage is that it reasons before it draws: it plans the composition, checks object counts and verifies the constraints in your prompt before generating. That's why it follows instructions more literally than Midjourney and renders multilingual text other models garble. The trade is character — output tends toward competent and generic rather than distinctive.\n\n" +
      "Write it a brief, not a keyword list. Be explicit about text: put the exact words in quotes and say where they sit in the frame. Then iterate conversationally — \"make the headline larger and move it to the left third\" — instead of re-prompting from scratch.",
  },
  {
    slug: "flux",
    name: "Flux",
    vendor: "Black Forest Labs",
    kind: "IMAGE",
    url: "https://blackforestlabs.ai",
    blurb:
      "Flux trades Midjourney's house style for prompt accuracy and photographic realism, and it runs almost anywhere — including locally on your own GPU.\n\n" +
      "It's the pick when the image has to match the brief exactly rather than look good on its own terms, and it has become the default first step for people who generate a still in Flux and animate it somewhere else. Recent versions add multi-reference consistency, more precise editing and genuinely usable text rendering. Watch the licensing: open weights are available, but commercial client work needs a paid licence.\n\n" +
      "Flux rewards detail. Long, specific prompts naming lens, lighting, materials and framing work better here than the short evocative phrasing Midjourney prefers. Running it locally, the quantised builds cut VRAM substantially for little visible quality cost.",
  },
  {
    slug: "sora",
    name: "Sora",
    vendor: "OpenAI",
    kind: "VIDEO",
    url: "https://openai.com/sora",
    blurb:
      "Sora handles longer takes with coherent motion, real camera language and synchronised sound — dialogue, effects and ambience generated with the footage rather than added afterwards.\n\n" +
      "Clips now run long enough to be a complete shot rather than a fragment, and it reads cinematography well: name a lens, a camera move or a lighting setup and it generally understands. It struggles where every video model struggles — crowd scenes with several people talking at once, complex collisions, very fast camera moves, and lip-sync across longer dialogue.\n\n" +
      "Structure the prompt in three parts: what happens, how it looks, what we hear. Prompts that read like a shot list beat prose every time. Keep spoken lines short — long dialogue is where sync slips first.",
  },
  {
    slug: "veo",
    name: "Veo",
    vendor: "Google",
    kind: "VIDEO",
    url: "https://deepmind.google/technologies/veo/",
    blurb:
      "Veo is Google's video model, and the one to use when audio matters — it generates dialogue, effects and ambience in the same pass as the picture, properly in sync.\n\n" +
      "It's the strongest native 4K option, and its spatial audio is genuinely ahead of the field: sound moves across the stereo field with the action and takes on reverb that matches an interior or an exterior. English dialogue is noticeably cleaner than other languages, and sync still fails occasionally.\n\n" +
      "Say what you want to hear, not just what you want to see. Left unspecified, Veo will invent a soundtrack; specify it — \"no music, only the crackle of the fire\" — and the result is much cleaner. Give the audio the same specificity you'd give the visuals.",
  },
  {
    slug: "kling",
    name: "Kling",
    vendor: "Kuaishou",
    kind: "VIDEO",
    url: "https://klingai.com",
    blurb:
      "Kling is the most dependable image-to-video model available — start from a still you already like and direct the motion from there, rather than gambling on text alone.\n\n" +
      "Its strengths are motion coherence and subject consistency: faces stay recognisable, and cloth, hair and liquid behave convincingly. It can also lift motion from a reference clip and apply it to a static image. The limits are length and audio — clips stop well short of long-form, quality drifts on longer generations, and native audio only holds up to about two speakers.\n\n" +
      "Shorter, structured prompts beat long ones; long prompts confuse the scene layout. Set the aspect ratio before you generate — the model treats it as a compositional anchor, not a crop. The reliable workflow is to make one strong still first, then run several motion variations from it.",
  },
  {
    slug: "runway",
    name: "Runway",
    vendor: "Runway",
    kind: "VIDEO",
    url: "https://runwayml.com",
    blurb:
      "Runway is built for image-to-video and stylised cinematic shots, and it optimises for the thing most models ignore: keeping a character or place consistent across separate clips.\n\n" +
      "It can hold a character, object or location steady across generations from a single reference image, with no fine-tuning — which is what makes a multi-shot sequence possible instead of a pile of unrelated clips. Shots run to roughly ten seconds at high resolution. Like every current model, it degrades on multi-person dialogue in a single frame.\n\n" +
      "Give it camera choreography explicitly: shot type, move, timing, and how the light changes across the take. Since it animates a still while preserving composition and style, the fastest route to a usable shot is usually to perfect the frame first and hand Runway only the motion.",
  },
  {
    slug: "higgsfield",
    name: "Higgsfield",
    vendor: "Higgsfield",
    kind: "VIDEO",
    url: "https://higgsfield.ai",
    blurb:
      "Higgsfield isn't a single model — it's a cinematic control layer over several of them, with a preset library that replaces describing camera movement in words.\n\n" +
      "It runs the major video models behind one interface, and its Cinema Studio adds dozens of camera presets — crash zoom, bullet time, dolly, 360 orbit and the rest — that you apply to a still or a prompt instead of trying to write the move into text. That is the whole pitch: camera language you select rather than describe, which is far more repeatable than hoping a model infers a dolly shot from prose.\n\n" +
      "Because the presets carry the camera work, keep prompts short and specific about subject and motion intent rather than shot grammar. For complex movement, supply a start frame and an end frame and let the preset handle the path between them.",
  },
];

export const AI_MODEL_SLUGS = AI_MODELS.map((m) => m.slug);

export function getAiModel(slug: string): AiModelDef | undefined {
  return AI_MODELS.find((m) => m.slug === slug);
}

/* ─────────────────────────── difficulty ─────────────────────────── */

export const DIFFICULTIES = [
  { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" },
  { value: "ADVANCED", label: "Advanced" },
] as const;
