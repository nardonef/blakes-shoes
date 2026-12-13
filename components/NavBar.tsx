"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  { href: "/", label: "HOME" },
  { href: "/rules", label: "RULES" },
  { href: "/legacy", label: "LEGACY" },
  { href: "/stats", label: "STATS" },
  { href: "/rosters", label: "ROSTERS" },
  { href: "/draft", label: "DRAFT" },
  { href: "/big-pete", label: "BIG PETE" },
  { href: "/jobs", label: "JOBS" },
  { href: "/tier-lists", label: "TIER LISTS" },
  { href: "/games", label: "GAMES" },
  { href: "/shoesgpt", label: "SHOESGPT" },
  { href: "/feedback", label: "FEEDBACK" },
];

const MONO = { fontFamily: "var(--font-geist-mono)" };

export default function NavBar() {
  const pathname = usePathname();
  // The menu remembers the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const menuOpen = openOn === pathname;

  return (
    <nav
      className="sticky top-0 z-50 bg-foreground border-b-[3px] border-[var(--accent)]"
      onKeyDown={(e) => e.key === "Escape" && setOpenOn(null)}
    >
      <div className="max-w-[1160px] mx-auto px-4 md:px-10 flex items-center justify-between">
        <Link
          href="/"
          className="py-4 whitespace-nowrap text-[19px] md:text-[24px] tracking-[.02em] text-white"
          style={{ fontFamily: "var(--font-bebas-neue)" }}
        >
          BLAKE&apos;S SHOES
          <span className="text-[var(--accent-light)]">.</span>
        </Link>

        <div className="hidden lg:flex items-stretch flex-1 justify-end">
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center justify-center px-2 xl:px-[16px] py-4 text-[11px] font-semibold tracking-[.08em] xl:tracking-[.14em] whitespace-nowrap transition-colors duration-150 ${
                  isActive
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--muted-dark)] hover:text-white"
                }`}
                style={MONO}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        <button
          type="button"
          className="lg:hidden flex items-center gap-2 -mr-2 px-2 min-h-11 text-[12px] font-semibold tracking-[.14em] text-white"
          style={MONO}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setOpenOn(menuOpen ? null : pathname)}
        >
          {menuOpen ? "CLOSE" : "MENU"}
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            {menuOpen ? <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /> : <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />}
          </svg>
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-nav" className="lg:hidden border-t border-[#262624]">
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setOpenOn(null)}
                className={`block px-4 py-4 text-[13px] font-semibold tracking-[.14em] border-b border-[#262624] last:border-b-0 ${
                  isActive ? "bg-[var(--accent)] text-white" : "text-[var(--rule)] hover:text-white"
                }`}
                style={MONO}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );
}
