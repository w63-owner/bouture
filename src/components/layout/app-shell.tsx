"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "./bottom-nav";
import { TopNav } from "./top-nav";

// Préfixes masquant la bottom nav (sous-routes, auth, plein écran)
// IMPORTANT : "/collection/" masque seulement les sous-routes, pas "/collection" racine.
const HIDE_NAV_PREFIXES = ["/auth", "/carte/", "/collection/", "/messages/", "/profil/"];

// Préfixes masquant AUSSI la top nav desktop (plein-écran carte, auth)
const HIDE_TOP_NAV_PREFIXES = ["/auth", "/carte"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showNav = !HIDE_NAV_PREFIXES.some((p) => pathname.startsWith(p));
  const showTopNav = !HIDE_TOP_NAV_PREFIXES.some((p) => pathname.startsWith(p));

  return (
    <>
      {/* Skip-link WCAG 2.4.1 — visible au focus clavier uniquement */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[10000] focus:rounded-btn focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Aller au contenu principal
      </a>

      {/* Top nav desktop — masquée sur mobile et sur la carte */}
      {showTopNav && <TopNav />}

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 flex-col min-h-0 overflow-y-auto focus:outline-none"
      >
        {/* Wrapper centré sur desktop pour les pages hors carte */}
        {showTopNav ? (
          <div className="mx-auto w-full max-w-screen-lg">
            {children}
          </div>
        ) : (
          children
        )}
      </main>

      {/* Bottom nav mobile — masquée sur lg+ quand top nav visible */}
      {showNav && (
        <div className={showTopNav ? "lg:hidden" : ""}>
          <BottomNav />
        </div>
      )}
    </>
  );
}
