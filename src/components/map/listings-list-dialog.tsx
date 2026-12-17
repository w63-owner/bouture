"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X, Leaf, MapPin } from "lucide-react";
import { useMapStore } from "@/lib/stores/map-store";
import type { ListingInBounds } from "@/lib/types/listing";

interface ListingsListDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ListingsListDialog({ open, onClose }: ListingsListDialogProps) {
  const listings = useMapStore((s) => s.listings);
  const isLoading = useMapStore((s) => s.isLoadingListings);
  const setSelectedListingId = useMapStore((s) => s.setSelectedListingId);
  const setSelectedListing = useMapStore((s) => s.setSelectedListing);

  const handleSelect = (listing: ListingInBounds) => {
    setSelectedListingId(listing.id);
    setSelectedListing(listing);
    onClose();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-50 flex flex-col max-h-[80dvh] rounded-t-sheet bg-white shadow-sheet focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
          aria-describedby="listings-list-desc"
        >
          {/* Handle */}
          <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-neutral-200 shrink-0" aria-hidden="true" />

          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-100 shrink-0">
            <Dialog.Title className="text-base font-heading font-semibold text-neutral-900">
              Boutures dans cette zone
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-colors"
                aria-label="Fermer la liste"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <p id="listings-list-desc" className="sr-only">
            Liste des boutures visibles sur la carte dans la zone actuelle.
          </p>

          {/* Content */}
          <div className="overflow-y-auto flex-1 px-4 py-3">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 gap-3 text-neutral-500">
                <span className="h-5 w-5 rounded-full border-2 border-primary border-t-transparent animate-spin" aria-hidden="true" />
                <span>Chargement…</span>
              </div>
            ) : listings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-neutral-500">
                <Leaf className="h-8 w-8 text-neutral-300" aria-hidden="true" />
                <p className="text-sm text-center">Aucune bouture dans cette zone.</p>
                <p className="text-xs text-center text-neutral-400">Déplacez la carte pour explorer d'autres secteurs.</p>
              </div>
            ) : (
              <ul className="divide-y divide-neutral-100" role="list">
                {listings.map((listing) => (
                  <li key={listing.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(listing)}
                      className="w-full flex items-center gap-3 py-3.5 text-left hover:bg-neutral-50 rounded-card px-2 transition-colors"
                    >
                      {listing.photos[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={listing.photos[0]}
                          alt=""
                          className="h-12 w-12 rounded-card object-cover shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-card bg-primary/10 flex items-center justify-center shrink-0" aria-hidden="true">
                          <Leaf className="h-5 w-5 text-primary" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-neutral-900 truncate">
                          {listing.species_name}
                        </p>
                        {listing.address_city && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-neutral-500 truncate">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {listing.address_city}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-neutral-400 capitalize">
                          {listing.transaction_type === "don_uniquement"
                            ? "Don"
                            : listing.transaction_type === "echange_uniquement"
                              ? "Échange"
                              : "Don ou échange"}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
