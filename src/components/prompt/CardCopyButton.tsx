"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { copyText } from "./copy-text";

/**
 * The card's primary action, sized for the overlay rather than the page.
 *
 * Only ever rendered for free prompts — PromptCard withholds the body for
 * paid ones, so there is nothing here to leak past the paywall.
 */
export default function CardCopyButton({
  promptId,
  body,
  className,
}: {
  promptId: string;
  body: string;
  className?: string;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function onCopy(e: React.MouseEvent) {
    // The whole card is a stretched link; without this a copy would also
    // navigate to the detail page.
    e.preventDefault();
    e.stopPropagation();

    const ok = await copyText(body);
    if (!ok) {
      toast({
        title: "Couldn't copy automatically",
        description: "Open the prompt and copy it from there.",
        variant: "destructive",
      });
      return;
    }

    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);

    // Fire-and-forget. keepalive lets it survive the user navigating away.
    fetch(`/api/prompts/${promptId}/copy`, {
      method: "POST",
      keepalive: true,
    }).catch(() => {
      /* a dropped vanity metric must never surface as an error */
    });
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copied ? "Prompt copied" : "Copy prompt"}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors",
        copied ? "bg-lime text-ink" : "bg-white text-ink hover:bg-lime",
        className,
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
