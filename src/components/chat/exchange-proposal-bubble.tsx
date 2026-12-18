"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Repeat2,
  Check,
  CheckCheck,
  X,
  Clock,
  Loader2,
  Leaf,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  acceptTransactionAction,
  rejectTransactionAction,
  cancelTransactionAction,
  counterProposeAction,
} from "@/app/messages/actions";
import { getUserActiveListings } from "@/lib/supabase/queries/transactions";
import type { TransactionWithListings } from "@/lib/supabase/queries/transactions";
import type { Database } from "@/lib/types/database.types";

type MsgStatus = Database["public"]["Enums"]["message_status"];

type TransactionStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled"
  | "superseded"
  | "giver_confirmed"
  | "receiver_confirmed"
  | "completed";

export interface ExchangeProposalMetadata {
  transaction_id: string;
  proposer_username: string;
  is_counter_proposal?: boolean;
  offered_listing: {
    id: string;
    species_name: string;
    photo: string | null;
  };
  requested_listing: {
    id: string;
    species_name: string;
    photo: string | null;
  };
}

interface ExchangeProposalBubbleProps {
  metadata: ExchangeProposalMetadata;
  isMine: boolean;
  timestamp: string;
  messageStatus: MsgStatus;
  /** Transaction matching metadata.transaction_id — may be null if still loading. */
  transaction: TransactionWithListings | null;
  currentUserId: string;
  onTransactionUpdate: () => void;
}

const TX_STATUS_STYLES: Record<
  TransactionStatus,
  { label: string; className: string; icon: React.ReactNode }
> = {
  pending: {
    label: "En attente de réponse",
    className: "text-amber-700 bg-amber-50",
    icon: <Clock className="h-3 w-3" />,
  },
  accepted: {
    label: "Échange accepté",
    className: "text-emerald-700 bg-emerald-50",
    icon: <Check className="h-3 w-3" />,
  },
  rejected: {
    label: "Échange refusé",
    className: "text-neutral-500 bg-neutral-100",
    icon: <X className="h-3 w-3" />,
  },
  cancelled: {
    label: "Proposition annulée",
    className: "text-neutral-500 bg-neutral-100",
    icon: <X className="h-3 w-3" />,
  },
  superseded: {
    label: "Remplacée par une contre-proposition",
    className: "text-neutral-400 bg-neutral-50",
    icon: <RefreshCw className="h-3 w-3" />,
  },
  giver_confirmed: {
    label: "Remise en cours",
    className: "text-emerald-700 bg-emerald-50",
    icon: <Check className="h-3 w-3" />,
  },
  receiver_confirmed: {
    label: "Réception confirmée",
    className: "text-emerald-700 bg-emerald-50",
    icon: <Check className="h-3 w-3" />,
  },
  completed: {
    label: "Échange terminé",
    className: "text-emerald-700 bg-emerald-50",
    icon: <Leaf className="h-3 w-3" />,
  },
};

function PlantThumbnail({
  photo,
  name,
}: {
  photo: string | null;
  name: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
      {photo ? (
        <img
          src={photo}
          alt={name}
          className="h-20 w-20 rounded-2xl object-cover ring-1 ring-black/5"
        />
      ) : (
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-neutral-100">
          <Leaf className="h-7 w-7 text-neutral-300" />
        </div>
      )}
      <p className="text-xs font-medium text-neutral-800 text-center truncate w-full max-w-[90px]">
        {name}
      </p>
    </div>
  );
}

/** Sheet for picking a different listing when counter-proposing */
function CounterProposeSheet({
  transactionId,
  currentUserId,
  onDone,
  onCancel,
}: {
  transactionId: string;
  currentUserId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [listings, setListings] = useState<
    Awaited<ReturnType<typeof getUserActiveListings>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useCallback(() => {
    getUserActiveListings(currentUserId)
      .then(setListings)
      .catch(() => toast.error("Impossible de charger vos annonces"))
      .finally(() => setLoading(false));
  }, [currentUserId])();

  const handleCounter = () => {
    if (!selectedId) return;
    startTransition(async () => {
      try {
        await counterProposeAction(transactionId, selectedId);
        onDone();
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Erreur lors de la contre-proposition",
        );
      }
    });
  };

  return (
    <div className="mt-3 rounded-card border border-accent/20 bg-accent/5 p-3">
      <p className="text-xs font-semibold text-neutral-900 mb-2">
        Choisir une autre plante à proposer :
      </p>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-neutral-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
        </div>
      ) : listings.length === 0 ? (
        <div className="text-sm text-neutral-500">
          <p className="mb-2">Aucune annonce d&apos;échange active.</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/donner")}
          >
            Publier une annonce
          </Button>
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {listings.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setSelectedId(l.id)}
              className={`flex-shrink-0 w-16 rounded-xl border-2 overflow-hidden transition-all ${
                selectedId === l.id
                  ? "border-primary"
                  : "border-neutral-200"
              }`}
            >
              {l.photos[0] ? (
                <img
                  src={l.photos[0]}
                  alt={l.species_name}
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="aspect-square w-full bg-neutral-100 flex items-center justify-center">
                  <Leaf className="h-5 w-5 text-neutral-300" />
                </div>
              )}
              <p className="text-[10px] text-center p-1 leading-tight truncate text-neutral-700">
                {l.species_name}
              </p>
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2 mt-3">
        <Button
          variant="primary"
          size="sm"
          className="flex-1"
          disabled={!selectedId || isPending}
          loading={isPending}
          onClick={handleCounter}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Contre-proposer
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

export function ExchangeProposalBubble({
  metadata,
  isMine,
  timestamp,
  messageStatus,
  transaction,
  currentUserId,
  onTransactionUpdate,
}: ExchangeProposalBubbleProps) {
  const [isPending, startTransition] = useTransition();
  const [showCounterPicker, setShowCounterPicker] = useState(false);
  const [optimisticStatus, setOptimisticStatus] =
    useState<TransactionStatus | null>(null);

  const txStatus = (optimisticStatus ??
    transaction?.status ??
    "pending") as TransactionStatus;
  const statusConfig = TX_STATUS_STYLES[txStatus];

  const isGiver =
    transaction ? currentUserId === transaction.giver_id : !isMine;
  const isReceiver =
    transaction ? currentUserId === transaction.receiver_id : isMine;

  // This bubble's transaction_id — may differ from the "active" transaction
  const thisTxId = metadata.transaction_id;
  // Only show actions if this bubble matches the actual transaction (not superseded copies)
  const isCurrentTx = !transaction || transaction.id === thisTxId;

  const time = new Date(timestamp).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const isTerminal = ["rejected", "cancelled", "superseded", "completed"].includes(
    txStatus,
  );

  const handleAction = useCallback(
    (action: () => Promise<void>, optimistic: TransactionStatus) => {
      if (!transaction) return;
      setOptimisticStatus(optimistic);
      startTransition(async () => {
        try {
          await action();
          onTransactionUpdate();
        } catch (e) {
          setOptimisticStatus(null);
          toast.error(
            e instanceof Error ? e.message : "Une erreur est survenue",
          );
        }
      });
    },
    [transaction, onTransactionUpdate],
  );

  return (
    <div className="flex justify-center my-2">
      <div
        className={`w-full max-w-[85%] rounded-2xl border bg-white overflow-hidden transition-opacity ${
          txStatus === "superseded"
            ? "border-neutral-100 opacity-50"
            : "border-neutral-200 shadow-sm"
        }`}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/10">
            <Repeat2 className="h-3.5 w-3.5 text-accent" />
          </div>
          <span className="text-sm font-semibold text-neutral-900">
            {metadata.is_counter_proposal
              ? "Contre-proposition"
              : "Proposition d'échange"}
          </span>
        </div>

        {/* Plant cards side by side */}
        <div className="flex items-center gap-2 px-4 py-3">
          <PlantThumbnail
            photo={metadata.offered_listing.photo}
            name={metadata.offered_listing.species_name}
          />

          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/10">
            <Repeat2 className="h-3.5 w-3.5 text-accent" />
          </div>

          <PlantThumbnail
            photo={metadata.requested_listing.photo}
            name={metadata.requested_listing.species_name}
          />
        </div>

        {/* Status badge */}
        <div className="px-4 pb-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${statusConfig.className}`}
          >
            {statusConfig.icon}
            {statusConfig.label}
          </span>
        </div>

        {/* Counter-propose picker */}
        {showCounterPicker && transaction && (
          <div className="px-4 pb-3">
            <CounterProposeSheet
              transactionId={transaction.id}
              currentUserId={currentUserId}
              onDone={() => {
                setShowCounterPicker(false);
                onTransactionUpdate();
              }}
              onCancel={() => setShowCounterPicker(false)}
            />
          </div>
        )}

        {/* Actions */}
        {!isTerminal && !isPending && transaction && isCurrentTx && !showCounterPicker && (
          <div className="px-4 pb-3">
            {/* Giver: accept / counter-propose / reject */}
            {txStatus === "pending" && isGiver && (
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  onClick={() =>
                    handleAction(
                      () => acceptTransactionAction(transaction.id),
                      "accepted",
                    )
                  }
                >
                  <Check className="h-4 w-4" />
                  Accepter
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => setShowCounterPicker(true)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Contre-proposer
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-neutral-500"
                  onClick={() =>
                    handleAction(
                      () => rejectTransactionAction(transaction.id),
                      "rejected",
                    )
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Receiver: modify / cancel */}
            {txStatus === "pending" && isReceiver && (
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 text-neutral-500"
                  onClick={() => setShowCounterPicker(true)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Modifier ma proposition
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-neutral-400"
                  onClick={() =>
                    handleAction(
                      () => cancelTransactionAction(transaction.id),
                      "cancelled",
                    )
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}

            {/* Either party can cancel accepted exchange */}
            {txStatus === "accepted" && isReceiver && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-neutral-500"
                onClick={() =>
                  handleAction(
                    () => cancelTransactionAction(transaction.id),
                    "cancelled",
                  )
                }
              >
                Annuler l&apos;échange
              </Button>
            )}
          </div>
        )}

        {isPending && (
          <div className="flex items-center justify-center pb-3">
            <Loader2 className="h-5 w-5 animate-spin text-neutral-400" />
          </div>
        )}

        {/* Timestamp */}
        <div className="flex items-center gap-1 justify-end px-4 pb-2.5">
          <span className="text-[10px] text-neutral-400">{time}</span>
          {isMine && (
            <span className="text-neutral-400">
              {messageStatus === "sending" && (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              {messageStatus === "sent" && <Check className="h-3 w-3" />}
              {messageStatus === "delivered" && (
                <CheckCheck className="h-3 w-3" />
              )}
              {messageStatus === "read" && (
                <CheckCheck className="h-3 w-3 text-sky-500" />
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
