"use client";

import { Leaf, Wifi } from "lucide-react";
import { useMapStore } from "@/lib/stores/map-store";

export function ResultsCount() {
  const listings = useMapStore((s) => s.listings);
  const isLoading = useMapStore((s) => s.isLoadingListings);
  const listingsError = useMapStore((s) => s.listingsError);

  // Contenu du badge (null = masqué)
  let content: React.ReactNode = null;

  if (isLoading) {
    content = (
      <>
        <span className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" aria-hidden="true" />
        <span>Chargement…</span>
      </>
    );
  } else if (listingsError) {
    content = (
      <>
        <Wifi className="h-4 w-4 text-error shrink-0" aria-hidden="true" />
        <span>{listingsError}</span>
      </>
    );
  } else if (listings.length === 0) {
    content = (
      <>
        <Leaf className="h-4 w-4 text-neutral-400 shrink-0" aria-hidden="true" />
        <span>Aucune bouture dans cette zone</span>
      </>
    );
  } else {
    const count = listings.length;
    const label =
      count === 1
        ? "1 bouture dans cette zone"
        : `${count} boutures dans cette zone`;
    content = (
      <>
        <Leaf className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </>
    );
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10"
    >
      <div className="flex items-center gap-2 rounded-pill bg-white/95 backdrop-blur-md px-4 py-2.5 shadow-card text-sm font-medium text-neutral-900">
        {content}
      </div>
    </div>
  );
}
