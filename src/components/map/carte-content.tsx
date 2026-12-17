"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { MapView } from "@/components/map/map-view";
import { useMapStore } from "@/lib/stores/map-store";

export function CarteContent() {
  const searchParams = useSearchParams();
  const setFilters = useMapStore((s) => s.setFilters);
  const setSelectedListingId = useMapStore((s) => s.setSelectedListingId);
  const flyTo = useMapStore((s) => s.flyTo);
  const applied = useRef(false);

  useEffect(() => {
    if (applied.current) return;

    // Filtre espèce (deeplink depuis profil/collection)
    const speciesIdRaw = searchParams.get("speciesId");
    const speciesName = searchParams.get("speciesName");
    if (speciesIdRaw && speciesName) {
      const speciesId = parseInt(speciesIdRaw, 10);
      if (!isNaN(speciesId)) {
        setFilters({ speciesId, speciesName });
        applied.current = true;
      }
    }

    // Mise en évidence d'une annonce spécifique (deeplink ?highlight=<id>)
    const highlight = searchParams.get("highlight");
    if (highlight) {
      setSelectedListingId(highlight);
      applied.current = true;
    }

    // Deeplink vers un donneur (?donor=<id>) — filtre à prévoir, pour l'instant
    // on garde la référence pour de futures implémentations
    // const donor = searchParams.get("donor");
  }, [searchParams, setFilters, setSelectedListingId, flyTo]);

  return <MapView />;
}
