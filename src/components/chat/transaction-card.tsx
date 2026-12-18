"use client";

import { useState, useTransition } from "react";
import {
  Repeat2,
  Clock,
  Check,
  X,
  Leaf,
  MapPin,
  Calendar,
  CheckCircle2,
  CircleDashed,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { confirmReceiptAction } from "@/app/messages/actions";
import type { TransactionWithListings } from "@/lib/supabase/queries/transactions";

type TransactionStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled"
  | "superseded"
  | "giver_confirmed"
  | "receiver_confirmed"
  | "completed";

interface TransactionCardProps {
  transaction: TransactionWithListings;
  currentUserId: string;
  onUpdate: () => void;
  onMeetingClick: () => void;
}

const STATUS_META: Record<
  TransactionStatus,
  { label: string; detail: string; bg: string; border: string; icon: React.ReactNode }
> = {
  pending: {
    label: "En attente",
    detail: "Votre proposition attend une réponse.",
    bg: "bg-amber-50/80",
    border: "border-amber-200/50",
    icon: <Clock className="h-3.5 w-3.5 text-amber-600" />,
  },
  accepted: {
    label: "Accepté — organisez la remise",
    detail: "Proposez un lieu et une heure pour vous retrouver.",
    bg: "bg-emerald-50/80",
    border: "border-emerald-200/50",
    icon: <Check className="h-3.5 w-3.5 text-emerald-600" />,
  },
  rejected: {
    label: "Refusé",
    detail: "Cette proposition a été refusée.",
    bg: "bg-neutral-50/80",
    border: "border-neutral-200/50",
    icon: <X className="h-3.5 w-3.5 text-neutral-500" />,
  },
  cancelled: {
    label: "Annulé",
    detail: "Cet échange a été annulé.",
    bg: "bg-neutral-50/80",
    border: "border-neutral-200/50",
    icon: <X className="h-3.5 w-3.5 text-neutral-500" />,
  },
  superseded: {
    label: "Remplacé",
    detail: "Une contre-proposition a été envoyée.",
    bg: "bg-neutral-50/80",
    border: "border-neutral-200/50",
    icon: <X className="h-3.5 w-3.5 text-neutral-400" />,
  },
  giver_confirmed: {
    label: "Remise confirmée",
    detail: "En attente de confirmation de réception.",
    bg: "bg-emerald-50/80",
    border: "border-emerald-200/50",
    icon: <Check className="h-3.5 w-3.5 text-emerald-600" />,
  },
  receiver_confirmed: {
    label: "Réception confirmée",
    detail: "En attente de l'autre confirmation.",
    bg: "bg-emerald-50/80",
    border: "border-emerald-200/50",
    icon: <Check className="h-3.5 w-3.5 text-emerald-600" />,
  },
  completed: {
    label: "Terminé",
    detail: "Échange complété avec succès.",
    bg: "bg-emerald-50/80",
    border: "border-emerald-200/50",
    icon: <Leaf className="h-3.5 w-3.5 text-emerald-600" />,
  },
};

/** Returns who has confirmed and who is still waiting. */
function getReceiptState(
  tx: TransactionWithListings,
  currentUserId: string,
): {
  myConfirmed: boolean;
  theirConfirmed: boolean;
  amGiver: boolean;
} {
  const amGiver = currentUserId === tx.giver_id;
  const isExchange = !!tx.offered_listing_id;

  if (isExchange) {
    return {
      amGiver,
      myConfirmed: amGiver
        ? !!tx.giver_received_at
        : !!tx.receiver_received_at,
      theirConfirmed: amGiver
        ? !!tx.receiver_received_at
        : !!tx.giver_received_at,
    };
  }
  // Don: only receiver confirms
  return {
    amGiver,
    myConfirmed: amGiver ? true : !!tx.receiver_received_at,
    theirConfirmed: amGiver ? !!tx.receiver_received_at : true,
  };
}

export function TransactionCard({
  transaction,
  currentUserId,
  onUpdate,
  onMeetingClick,
}: TransactionCardProps) {
  const [isPending, startTransition] = useTransition();
  const [optimisticMyConfirmed, setOptimisticMyConfirmed] = useState<
    boolean | null
  >(null);

  const status = transaction.status as TransactionStatus;
  const meta = STATUS_META[status];
  const isExchange = !!transaction.offered_listing_id;

  const { myConfirmed, theirConfirmed, amGiver } = getReceiptState(
    transaction,
    currentUserId,
  );
  const effectiveMyConfirmed = optimisticMyConfirmed ?? myConfirmed;

  const showConfirmation =
    status === "accepted" &&
    (!isExchange ? !amGiver : true); // Exchange: both; Don: receiver only

  const handleConfirm = () => {
    startTransition(async () => {
      try {
        setOptimisticMyConfirmed(true);
        await confirmReceiptAction(transaction.id);
        onUpdate();
      } catch (e) {
        setOptimisticMyConfirmed(null);
        toast.error(
          e instanceof Error ? e.message : "Erreur lors de la confirmation",
        );
      }
    });
  };

  const hasMeeting = !!transaction.meeting_place;

  return (
    <div
      className={`sticky top-[61px] z-10 border-b ${meta.border} ${meta.bg} backdrop-blur-sm`}
    >
      {/* Main row */}
      <div className="flex items-center gap-3 px-4 py-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent/10 shrink-0">
          <Repeat2 className="h-3.5 w-3.5 text-accent" />
        </div>

        <div className="flex items-center gap-2 min-w-0 flex-1">
          {transaction.listing?.photos?.[0] && (
            <img
              src={transaction.listing.photos[0]}
              alt={transaction.listing.species_name}
              className="h-7 w-7 rounded-lg object-cover ring-1 ring-black/5"
            />
          )}
          {isExchange && (
            <>
              <span className="text-xs text-neutral-400">⇄</span>
              {transaction.offered_listing?.photos?.[0] && (
                <img
                  src={transaction.offered_listing.photos[0]}
                  alt={transaction.offered_listing.species_name}
                  className="h-7 w-7 rounded-lg object-cover ring-1 ring-black/5"
                />
              )}
            </>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              {meta.icon}
              <span className="text-xs font-semibold text-neutral-800 truncate">
                {meta.label}
              </span>
            </div>
            {status === "accepted" && !hasMeeting && (
              <span className="text-[10px] text-neutral-500">
                {meta.detail}
              </span>
            )}
          </div>
        </div>

        {/* CTA based on status */}
        {status === "accepted" && !hasMeeting && (
          <Button variant="primary" size="sm" onClick={onMeetingClick}>
            <MapPin className="h-3.5 w-3.5" />
            Lieu et heure
          </Button>
        )}
      </div>

      {/* Meeting details */}
      {hasMeeting && status === "accepted" && (
        <div className="flex items-center gap-3 px-4 pb-2.5">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <MapPin className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
            <span className="text-xs text-neutral-700 truncate">
              {transaction.meeting_place}
            </span>
          </div>
          {transaction.meeting_at && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Calendar className="h-3.5 w-3.5 text-neutral-500" />
              <span className="text-xs text-neutral-700">
                {new Date(transaction.meeting_at).toLocaleDateString("fr-FR", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-neutral-500 text-xs"
            onClick={onMeetingClick}
          >
            Modifier
          </Button>
        </div>
      )}

      {/* Symmetric confirmation row */}
      {showConfirmation && (
        <div className="flex items-center gap-3 px-4 pb-2.5">
          <div className="flex items-center gap-2 flex-1">
            {/* My confirmation */}
            <div className="flex items-center gap-1.5">
              {effectiveMyConfirmed ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <CircleDashed className="h-4 w-4 text-neutral-400" />
              )}
              <span className="text-xs text-neutral-600">
                {effectiveMyConfirmed ? "Vous avez reçu" : "En attente de vous"}
              </span>
            </div>

            {isExchange && (
              <>
                <span className="text-neutral-300">·</span>
                {/* Their confirmation */}
                <div className="flex items-center gap-1.5">
                  {theirConfirmed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-neutral-400" />
                  )}
                  <span className="text-xs text-neutral-600">
                    {theirConfirmed
                      ? "L'autre a reçu"
                      : "En attente de l'autre"}
                  </span>
                </div>
              </>
            )}
          </div>

          {!effectiveMyConfirmed && (
            <Button
              variant="primary"
              size="sm"
              disabled={isPending}
              onClick={handleConfirm}
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              J&apos;ai reçu ma plante
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
