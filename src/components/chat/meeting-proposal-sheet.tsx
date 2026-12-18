"use client";

import { useState, useTransition } from "react";
import { motion, AnimatePresence, type PanInfo } from "framer-motion";
import { ArrowLeft, MapPin, Calendar, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { proposeMeetingAction } from "@/app/messages/actions";

interface MeetingProposalSheetProps {
  open: boolean;
  transactionId: string;
  existingPlace?: string | null;
  existingAt?: string | null;
  onClose: () => void;
  onDone: () => void;
}

const springTransition = { type: "spring" as const, stiffness: 300, damping: 30 };
const DISMISS_THRESHOLD = 100;

export function MeetingProposalSheet({
  open,
  transactionId,
  existingPlace,
  existingAt,
  onClose,
  onDone,
}: MeetingProposalSheetProps) {
  const [place, setPlace] = useState(existingPlace ?? "");
  const [date, setDate] = useState(
    existingAt ? existingAt.slice(0, 10) : "",
  );
  const [time, setTime] = useState(
    existingAt ? existingAt.slice(11, 16) : "",
  );
  const [isPending, startTransition] = useTransition();

  const handleSubmit = () => {
    if (!place.trim()) {
      toast.error("Le lieu est requis");
      return;
    }

    const meetingAt =
      date && time ? new Date(`${date}T${time}:00`).toISOString() : null;

    startTransition(async () => {
      try {
        await proposeMeetingAction(transactionId, place.trim(), meetingAt);
        onDone();
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Erreur lors de la proposition",
        );
      }
    });
  };

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > DISMISS_THRESHOLD || info.velocity.y > 500) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="meeting-backdrop"
            className="fixed inset-0 z-50 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            key="meeting-sheet"
            className="fixed inset-x-0 bottom-0 z-50 flex flex-col bg-white rounded-t-2xl safe-area-bottom"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={springTransition}
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={0.2}
            onDragEnd={handleDragEnd}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="h-1 w-10 rounded-full bg-neutral-300" />
            </div>

            {/* Header */}
            <header className="flex items-center gap-3 border-b border-neutral-100 px-4 py-3">
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 transition-colors"
                aria-label="Fermer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="text-lg font-heading font-semibold text-neutral-900">
                {existingPlace ? "Modifier le rendez-vous" : "Proposer un rendez-vous"}
              </h2>
            </header>

            {/* Form */}
            <div className="px-5 pt-5 pb-6 space-y-4">
              {/* Place */}
              <div className="space-y-1.5">
                <label
                  htmlFor="meeting-place"
                  className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900"
                >
                  <MapPin className="h-4 w-4 text-neutral-500" />
                  Lieu de rendez-vous *
                </label>
                <input
                  id="meeting-place"
                  type="text"
                  className="w-full rounded-card border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="ex. Parc de la Tête d'Or, entrée principale"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  maxLength={120}
                />
                <p className="text-xs text-neutral-400">
                  Pas d&apos;adresse exacte — un endroit reconnaissable suffit.
                </p>
              </div>

              {/* Date + time (optional) */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
                  <Calendar className="h-4 w-4 text-neutral-500" />
                  Date et heure (facultatif)
                </label>
                <div className="flex gap-3">
                  <input
                    type="date"
                    className="flex-1 rounded-card border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={date}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setDate(e.target.value)}
                  />
                  <input
                    type="time"
                    className="w-28 rounded-card border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                </div>
              </div>

              <Button
                variant="primary"
                className="w-full"
                disabled={!place.trim() || isPending}
                onClick={handleSubmit}
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Proposer ce rendez-vous"
                )}
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
