"use client";

import { useState, useTransition } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Star,
  Leaf,
  ArrowRight,
  Loader2,
  UserPlus,
  Check,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  submitReviewAction,
  sendThanksMessage,
} from "@/app/messages/actions";
import type { TransactionWithListings } from "@/lib/supabase/queries/transactions";

const REVIEW_TAGS = [
  "Ponctuel(le)",
  "Bien emballé",
  "Très soigneux/se",
  "Super sympa",
  "Bonne communication",
  "Plante en parfait état",
  "Conforme à l'annonce",
];

interface ExchangeSuccessSheetProps {
  open: boolean;
  transaction: TransactionWithListings;
  currentUserId: string;
  otherUsername: string;
  otherUserId: string;
  conversationId: string;
  isAlreadyFollowing?: boolean;
  onClose: () => void;
  onFollowClick: (userId: string) => void;
}

export function ExchangeSuccessSheet({
  open,
  transaction,
  currentUserId,
  otherUsername,
  otherUserId,
  conversationId,
  isAlreadyFollowing = false,
  onClose,
  onFollowClick,
}: ExchangeSuccessSheetProps) {
  const router = useRouter();
  const [step, setStep] = useState<"success" | "review">("success");
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [reviewBody, setReviewBody] = useState("");
  const [thanksIsPending, startThanksTransition] = useTransition();
  const [reviewIsPending, startReviewTransition] = useTransition();
  const [thanksSent, setThanksSent] = useState(false);
  const [reviewDone, setReviewDone] = useState(false);

  const isExchange = !!transaction.offered_listing_id;
  const receivedPlantName =
    currentUserId === transaction.receiver_id
      ? transaction.listing?.species_name
      : transaction.offered_listing?.species_name;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSendThanks = () => {
    const msg = `Merci ${otherUsername} pour cet échange ! 🌿`;
    startThanksTransition(async () => {
      try {
        await sendThanksMessage(conversationId, msg);
        setThanksSent(true);
      } catch {
        toast.error("Impossible d'envoyer le remerciement");
      }
    });
  };

  const handleSubmitReview = () => {
    if (rating === 0) {
      toast.error("Choisissez une note");
      return;
    }
    startReviewTransition(async () => {
      try {
        await submitReviewAction(
          transaction.id,
          rating,
          selectedTags,
          reviewBody.trim() || undefined,
        );
        setReviewDone(true);
        toast.success("Avis envoyé !");
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Erreur lors de l'envoi de l'avis",
        );
      }
    });
  };

  if (!open) return null;

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col bg-white"
      initial={{ y: "100%", opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100%", opacity: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
    >
      {/* Success step */}
      <AnimatePresence mode="wait">
        {step === "success" && (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex flex-col items-center justify-center flex-1 px-6 py-8 text-center"
          >
            {/* Plant icons */}
            <div className="relative mb-6">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 ring-4 ring-primary/20">
                {transaction.listing?.photos?.[0] ? (
                  <img
                    src={transaction.listing.photos[0]}
                    alt={receivedPlantName ?? ""}
                    className="h-24 w-24 rounded-full object-cover"
                  />
                ) : (
                  <Leaf className="h-12 w-12 text-primary" />
                )}
              </div>
            </div>

            <h1 className="text-2xl font-heading font-bold text-neutral-900 mb-2">
              Échange réussi !
            </h1>
            <p className="text-neutral-600 mb-1">
              {receivedPlantName && (
                <>
                  <span className="font-semibold text-primary">
                    {receivedPlantName}
                  </span>{" "}
                  a rejoint votre collection.
                </>
              )}
            </p>
            {isExchange && (
              <p className="text-sm text-neutral-500 mb-6">
                {otherUsername} a également reçu votre plante.
              </p>
            )}

            <div className="w-full space-y-3 max-w-sm">
              {/* Send thanks */}
              <Button
                variant={thanksSent ? "outline" : "primary"}
                className="w-full"
                disabled={thanksSent || thanksIsPending}
                onClick={handleSendThanks}
              >
                {thanksIsPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : thanksSent ? (
                  <>
                    <Check className="h-4 w-4" /> Remerciement envoyé
                  </>
                ) : (
                  `Remercier ${otherUsername}`
                )}
              </Button>

              {/* Go to review step */}
              <Button
                variant="outline"
                className="w-full"
                disabled={reviewDone}
                onClick={() => setStep("review")}
              >
                {reviewDone ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-500" /> Avis envoyé
                  </>
                ) : (
                  "Laisser un avis"
                )}
              </Button>

              {/* Follow */}
              {!isAlreadyFollowing && (
                <Button
                  variant="ghost"
                  className="w-full text-neutral-600"
                  onClick={() => onFollowClick(otherUserId)}
                >
                  <UserPlus className="h-4 w-4" />
                  Suivre {otherUsername}
                </Button>
              )}

              {/* Go to collection */}
              <Button
                variant="ghost"
                className="w-full text-neutral-600"
                onClick={() => {
                  onClose();
                  router.push("/collection");
                }}
              >
                <Leaf className="h-4 w-4" />
                Voir ma collection
                <ArrowRight className="h-4 w-4" />
              </Button>

              <button
                type="button"
                onClick={onClose}
                className="text-sm text-neutral-400 mt-2 hover:text-neutral-600 transition-colors"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        )}

        {step === "review" && (
          <motion.div
            key="review"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex flex-col flex-1 px-5 py-6 overflow-y-auto"
          >
            <div className="mb-6">
              <button
                type="button"
                onClick={() => setStep("success")}
                className="text-sm text-neutral-500 mb-4 flex items-center gap-1 hover:text-neutral-700"
              >
                ← Retour
              </button>
              <h2 className="text-xl font-heading font-bold text-neutral-900 mb-1">
                Comment s&apos;est passé l&apos;échange ?
              </h2>
              <p className="text-sm text-neutral-500">
                Votre avis aide la communauté à faire confiance.
              </p>
            </div>

            {/* Stars */}
            <div className="flex gap-2 justify-center mb-6">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onMouseEnter={() => setHoveredRating(s)}
                  onMouseLeave={() => setHoveredRating(0)}
                  onClick={() => setRating(s)}
                  className="transition-transform active:scale-90"
                >
                  <Star
                    className="h-9 w-9"
                    fill={
                      s <= (hoveredRating || rating)
                        ? "var(--color-accent)"
                        : "none"
                    }
                    stroke={
                      s <= (hoveredRating || rating)
                        ? "var(--color-accent)"
                        : "#d1d5db"
                    }
                    strokeWidth={1.5}
                  />
                </button>
              ))}
            </div>

            {/* Tags */}
            <div className="mb-5">
              <p className="text-sm font-semibold text-neutral-700 mb-2">
                Ce qui s&apos;est bien passé :
              </p>
              <div className="flex flex-wrap gap-2">
                {REVIEW_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-pill px-3 py-1.5 text-sm font-medium border transition-all ${
                      selectedTags.includes(tag)
                        ? "bg-primary text-white border-primary"
                        : "bg-white text-neutral-700 border-neutral-200 hover:border-primary"
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional body */}
            <div className="mb-6">
              <textarea
                className="w-full rounded-card border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                placeholder="Un commentaire (facultatif)…"
                rows={3}
                maxLength={500}
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
              />
            </div>

            <div className="space-y-3">
              <Button
                variant="primary"
                className="w-full"
                disabled={rating === 0 || reviewIsPending || reviewDone}
                onClick={handleSubmitReview}
              >
                {reviewIsPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : reviewDone ? (
                  <>
                    <Check className="h-4 w-4" /> Envoyé
                  </>
                ) : (
                  "Envoyer mon avis"
                )}
              </Button>
              <Button
                variant="ghost"
                className="w-full text-neutral-500"
                onClick={() => setStep("success")}
              >
                Passer
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
