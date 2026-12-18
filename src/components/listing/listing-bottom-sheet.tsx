"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  motion,
  AnimatePresence,
  useDragControls,
  type PanInfo,
} from "framer-motion";
import { X, MessageCircle, Clock, Repeat2 } from "lucide-react";
import { useMapStore } from "@/lib/stores/map-store";
import { PhotoCarousel } from "@/components/ui/carousel";
import { SizeBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { timeAgo } from "@/lib/utils/time-ago";
import { startConversation } from "@/app/messages/actions";
import { Lightbox } from "@/components/ui/lightbox";
import { ExchangeProposalModal } from "./exchange-proposal-modal";
import { createClient } from "@/lib/supabase/client";
import { getListingById } from "@/lib/supabase/queries/listings";
import { AuthGate, type AuthGateAction } from "@/components/auth/auth-gate";

type SheetSnapPoint = "compact" | "expanded";

const SNAP_THRESHOLD = 72;
const DISMISS_THRESHOLD = 120;
const FAST_SWIPE_VELOCITY = 700;

const sheetVariants = {
  hidden: { y: "100%", height: "60dvh" },
  compact: { y: 0, height: "60dvh" },
  expanded: { y: 0, height: "85dvh" },
};

const springTransition = {
  type: "spring" as const,
  stiffness: 300,
  damping: 30,
};

export function ListingBottomSheet() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedListing = useMapStore((s) => s.selectedListing);
  const clearSelection = useMapStore((s) => s.clearSelection);
  const listings = useMapStore((s) => s.listings);
  const setSelectedListingId = useMapStore((s) => s.setSelectedListingId);
  const setSelectedListing = useMapStore((s) => s.setSelectedListing);
  const [isPending, startTransition] = useTransition();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showExchangeModal, setShowExchangeModal] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [authGateAction, setAuthGateAction] = useState<AuthGateAction>("contact");
  const [snapPoint, setSnapPoint] = useState<SheetSnapPoint>("compact");
  const dragControls = useDragControls();
  const listingId = selectedListing?.id ?? null;
  const urlListingId = searchParams.get("listing");
  const [stateListingId, setStateListingId] = useState(listingId);
  const hasSyncedInitialUrlRef = useRef(false);
  const previousUrlListingIdRef = useRef<string | null>(null);
  const pendingUrlListingIdRef = useRef<string | null>(urlListingId);
  const fetchingUrlListingIdRef = useRef<string | null>(null);
  const pushedListingIdRef = useRef<string | null>(null);

  if (stateListingId !== listingId) {
    setStateListingId(listingId);
    setLightboxIndex(null);
    setShowExchangeModal(false);
    setSnapPoint("compact");
  }

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => setCurrentUserId(user?.id ?? null))
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    const isInitialSync = !hasSyncedInitialUrlRef.current;
    const urlChanged =
      isInitialSync || urlListingId !== previousUrlListingIdRef.current;

    if (urlChanged) {
      hasSyncedInitialUrlRef.current = true;
      previousUrlListingIdRef.current = urlListingId;
      pendingUrlListingIdRef.current = urlListingId;
      pushedListingIdRef.current = null;
    }

    const pendingListingId = pendingUrlListingIdRef.current;

    if (!pendingListingId) {
      if (urlChanged && selectedListing) {
        clearSelection();
      }
      return;
    }

    if (selectedListing?.id === pendingListingId) {
      pendingUrlListingIdRef.current = null;
      return;
    }

    const listingFromUrl = listings.find(
      (listing) => listing.id === pendingListingId,
    );

    if (listingFromUrl) {
      setSelectedListingId(listingFromUrl.id);
      setSelectedListing(listingFromUrl);
      pendingUrlListingIdRef.current = null;
      return;
    }

    if (fetchingUrlListingIdRef.current === pendingListingId) {
      return;
    }

    fetchingUrlListingIdRef.current = pendingListingId;
    void getListingById(pendingListingId)
      .then((listing) => {
        if (pendingUrlListingIdRef.current !== listing.id) return;
        setSelectedListingId(listing.id);
        setSelectedListing(listing);
        pendingUrlListingIdRef.current = null;
      })
      .catch(() => {
        if (pendingUrlListingIdRef.current === pendingListingId) {
          pendingUrlListingIdRef.current = null;
        }
      })
      .finally(() => {
        if (fetchingUrlListingIdRef.current === pendingListingId) {
          fetchingUrlListingIdRef.current = null;
        }
      });
  }, [
    clearSelection,
    listings,
    selectedListing,
    setSelectedListing,
    setSelectedListingId,
    urlListingId,
  ]);

  useEffect(() => {
    if (!listingId || listingId === urlListingId) {
      pushedListingIdRef.current = null;
      return;
    }

    if (
      pendingUrlListingIdRef.current === listingId ||
      pushedListingIdRef.current === listingId
    ) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    const alreadyHasOpenListing = params.has("listing");
    params.set("listing", listingId);
    const query = params.toString();
    const href = query ? `${pathname}?${query}` : pathname;

    pushedListingIdRef.current = listingId;
    if (alreadyHasOpenListing) {
      router.replace(href, { scroll: false });
    } else {
      router.push(href, { scroll: false });
    }
  }, [listingId, pathname, router, searchParams, urlListingId]);

  const closeSheet = useCallback(() => {
    clearSelection();

    if (!urlListingId) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.delete("listing");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [clearSelection, pathname, router, searchParams, urlListingId]);

  const txType = selectedListing?.transaction_type;
  const isOwner = currentUserId === selectedListing?.donor_id;
  const showContact = txType === "don_uniquement" || txType === "les_deux";
  const showExchange = txType === "echange_uniquement" || txType === "les_deux";

  const handleDragEnd = useCallback(
    (_: unknown, info: PanInfo) => {
      if (
        snapPoint === "compact" &&
        (info.offset.y > DISMISS_THRESHOLD ||
          info.velocity.y > FAST_SWIPE_VELOCITY)
      ) {
        closeSheet();
        return;
      }

      const nextSnapPoint: SheetSnapPoint =
        snapPoint === "compact"
          ? info.offset.y < -SNAP_THRESHOLD ||
            info.velocity.y < -FAST_SWIPE_VELOCITY
            ? "expanded"
            : "compact"
          : info.offset.y > SNAP_THRESHOLD ||
              info.velocity.y > FAST_SWIPE_VELOCITY
            ? "compact"
            : "expanded";

      setSnapPoint(nextSnapPoint);
    },
    [closeSheet, snapPoint],
  );

  const toggleSnapPoint = useCallback(() => {
    setSnapPoint((current) =>
      current === "compact" ? "expanded" : "compact",
    );
  }, []);

  const openAuthGate = useCallback((action: AuthGateAction) => {
    setAuthGateAction(action);
    setAuthGateOpen(true);
  }, []);

  const handleContactClick = useCallback(() => {
    if (!selectedListing) return;
    if (!currentUserId) {
      openAuthGate("contact");
      return;
    }
    startTransition(async () => {
      try {
        const conversationId = await startConversation(
          selectedListing.donor_id,
          selectedListing.id,
          selectedListing.species_name,
          selectedListing.size,
        );
        router.push(`/messages/${conversationId}`);
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Erreur lors de la création de la conversation",
        );
      }
    });
  }, [selectedListing, currentUserId, router, openAuthGate]);

  return (
    <AnimatePresence>
      {selectedListing && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            className="absolute inset-0 z-20 bg-black/35"
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeSheet}
          />

          {/* Sheet */}
          <motion.div
            key="sheet"
            className="absolute bottom-0 left-0 right-0 z-30 flex max-h-[85dvh] flex-col overflow-hidden overscroll-contain rounded-t-sheet bg-white shadow-sheet"
            variants={sheetVariants}
            initial="hidden"
            animate={snapPoint}
            exit="hidden"
            transition={springTransition}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragElastic={0.08}
            dragMomentum={false}
            dragSnapToOrigin
            onDragEnd={handleDragEnd}
          >
            {/* Drag handle */}
            <div className="flex shrink-0 justify-center px-16 pt-2 pb-1">
              <button
                type="button"
                aria-label={
                  snapPoint === "compact"
                    ? "Développer les détails"
                    : "Réduire les détails"
                }
                onClick={toggleSnapPoint}
                onPointerDown={(event) => dragControls.start(event)}
                className="flex h-8 w-16 touch-none cursor-grab items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:cursor-grabbing"
              >
                <span
                  aria-hidden="true"
                  className="h-1 w-10 rounded-full bg-neutral-300"
                />
              </button>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={closeSheet}
              aria-label="Fermer les détails"
              className="absolute top-2 right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {/* Photo carousel */}
              <PhotoCarousel
                photos={selectedListing.photos}
                alt={selectedListing.species_name}
                aspectRatio="16/9"
                className="rounded-none"
                layoutIdPrefix={`listing-photo-${selectedListing.id}`}
                onPhotoClick={(index) => setLightboxIndex(index)}
              />

              {/* Content */}
              <div className="px-5 pt-4 pb-5 space-y-4">
                {/* Title + badges */}
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-heading font-semibold text-neutral-900 leading-tight">
                    {selectedListing.species_name}
                  </h2>
                  <div className="flex shrink-0 items-center gap-1.5 mt-0.5">
                    {selectedListing.transaction_type !== "don_uniquement" && (
                      <span className="inline-flex items-center gap-1 rounded-pill bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent">
                        <Repeat2 className="h-3 w-3" />
                        {selectedListing.transaction_type === "echange_uniquement"
                          ? "Échange"
                          : "Don & Échange"}
                      </span>
                    )}
                    <SizeBadge size={selectedListing.size} />
                  </div>
                </div>

                {/* Description */}
                {selectedListing.description && (
                  <p className="text-sm text-neutral-600 leading-relaxed line-clamp-2">
                    {selectedListing.description}
                  </p>
                )}

                {/* Donor info */}
                <div className="flex items-center gap-3">
                  {selectedListing.donor_avatar ? (
                    <img
                      src={selectedListing.donor_avatar}
                      alt={selectedListing.donor_username}
                      className="h-9 w-9 rounded-full object-cover ring-2 ring-neutral-100"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-semibold ring-2 ring-neutral-100">
                      {selectedListing.donor_username
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-900 truncate">
                      {selectedListing.donor_username}
                    </p>
                    <div className="flex items-center gap-1 text-xs text-neutral-600">
                      <Clock className="h-3 w-3" />
                      <span>{timeAgo(selectedListing.created_at)}</span>
                      {selectedListing.address_city && (
                        <>
                          <span className="mx-1">·</span>
                          <span>{selectedListing.address_city}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky CTA(s) */}
            {!isOwner && (
              <div className="flex shrink-0 flex-col gap-2 border-t border-neutral-100 bg-white/95 px-5 pt-3 pb-4 backdrop-blur-sm">
                {showExchange && (
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() =>
                      currentUserId
                        ? setShowExchangeModal(true)
                        : openAuthGate("exchange")
                    }
                  >
                    <Repeat2 className="h-5 w-5" />
                    Proposer un échange
                  </Button>
                )}
                {showContact && (
                  <Button
                    variant={showExchange ? "outline" : "primary"}
                    className="w-full"
                    loading={isPending || authLoading}
                    disabled={authLoading}
                    onClick={handleContactClick}
                  >
                    <MessageCircle className="h-5 w-5" />
                    Contacter le donneur
                  </Button>
                )}
              </div>
            )}
          </motion.div>

          {/* Exchange proposal modal */}
          {currentUserId && showExchange && selectedListing && (
            <ExchangeProposalModal
              open={showExchangeModal}
              onClose={() => setShowExchangeModal(false)}
              targetListing={{
                id: selectedListing.id,
                species_name: selectedListing.species_name,
                size: selectedListing.size,
                photos: selectedListing.photos,
                donor_id: selectedListing.donor_id,
              }}
              currentUserId={currentUserId}
            />
          )}

          <AnimatePresence>
            {lightboxIndex !== null && (
              <Lightbox
                key="lightbox-sheet"
                images={selectedListing.photos}
                initialIndex={lightboxIndex}
                baseLayoutId={`listing-photo-${selectedListing.id}`}
                onClose={() => setLightboxIndex(null)}
              />
            )}
          </AnimatePresence>

          {/* Auth gate — shown instead of a hard redirect when the user
              tries a protected action without being logged in. */}
          <AuthGate
            open={authGateOpen}
            onClose={() => setAuthGateOpen(false)}
            action={authGateAction}
            returnTo={`/carte/${selectedListing.id}`}
          />
        </>
      )}
    </AnimatePresence>
  );
}
