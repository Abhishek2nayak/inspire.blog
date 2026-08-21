import Logo from "@/components/shared/Logo";

function StatPill({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center bg-white/40 border border-white/50 rounded-xl px-4 py-2.5">
      <span className="text-lg font-bold text-[var(--ink)]">{value}</span>
      <span className="text-[11px] text-[var(--ink-soft)] mt-0.5">{label}</span>
    </div>
  );
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex">
      {/* ── Left panel — sage green, full height ── */}
      <div
        className="hidden md:flex md:w-[45%] min-h-screen flex-col justify-between p-12 lg:p-16 relative overflow-hidden"
        style={{ backgroundColor: "var(--paper-warm)" }}
      >
        {/* Decorative circles */}
        <div className="absolute top-[-80px] right-[-80px] w-72 h-72 rounded-full bg-white/20 pointer-events-none" />
        <div className="absolute bottom-[-60px] left-[-50px] w-60 h-60 rounded-full bg-white/15 pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-white/10 pointer-events-none" />

        {/* Logo */}
        <div className="relative z-10">
          <Logo size="md" />
        </div>

        {/* Center illustration */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center py-10">
          <div className="w-100 h-90 mb-8">
            <img src="/assets/loginpage-side.png" className="w-full h-full" />
          </div>

          <p className="text-sm text-[var(--ink-soft)] leading-relaxed max-w-[240px]">
            Copy-paste AI prompts for thumbnails, reels, posts and banners —
            plus the tools that make them.
          </p>

          <div className="flex items-center gap-2 mt-8">
            <span className="w-6 h-1.5 rounded-full bg-[var(--green-text)]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--green-text)]/35" />
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--green-text)]/35" />
          </div>
        </div>

        {/* Stats */}
        {/* <div className="relative z-10 flex gap-3 justify-center">
          <StatPill value="50K+" label="Writers" />
          <StatPill value="200K+" label="Articles" />
          <StatPill value="1M+" label="Readers" />
        </div> */}
      </div>

      {/* ── Right panel — white, full height ── */}
      <div className="flex-1 min-h-screen bg-white flex flex-col">
        {/* Mobile logo */}
        <div className="md:hidden px-8 pt-8 pb-5 border-b border-gray-100">
          <Logo size="md" />
        </div>

        {/* Form — centered in the full height panel */}
        <div className="flex-1 flex items-center justify-center px-8 py-12">
          <div className="w-full max-w-[340px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
