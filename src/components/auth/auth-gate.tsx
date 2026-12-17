"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X, LogIn, UserPlus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { buildLoginUrl, buildSignupUrl } from "@/lib/auth/redirect";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";

// ─── Action types ────────────────────────────────────────────────────────────

export type AuthGateAction =
  | "contact"
  | "exchange"
  | "follow"
  | "collection"
  | "donate";

const ACTION_CONTENT: Record<
  AuthGateAction,
  { emoji: string; title: string; description: string }
> = {
  contact: {
    emoji: "💬",
    title: "Contacter le donneur",
    description:
      "Créez un compte gratuit pour démarrer la conversation et obtenir votre bouture.",
  },
  exchange: {
    emoji: "🔄",
    title: "Proposer un échange",
    description:
      "Connectez-vous pour proposer une de vos plantes en échange de celle-ci.",
  },
  follow: {
    emoji: "🌱",
    title: "Suivre ce membre",
    description:
      "Créez un compte pour suivre les membres et ne rater aucune nouvelle bouture.",
  },
  collection: {
    emoji: "🌿",
    title: "Gérer votre collection",
    description:
      "Connectez-vous pour ajouter cette plante à votre collection personnelle.",
  },
  donate: {
    emoji: "🎁",
    title: "Partager une bouture",
    description:
      "Créez un compte gratuit pour proposer vos boutures à la communauté.",
  },
};

// ─── Props ───────────────────────────────────────────────────────────────────

interface AuthGateProps {
  open: boolean;
  onClose: () => void;
  action: AuthGateAction;
  /** Where to send the user after a successful login / signup. */
  returnTo?: string;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function AuthGate({
  open,
  onClose,
  action,
  returnTo = "/carte",
}: AuthGateProps) {
  const { emoji, title, description } = ACTION_CONTENT[action];

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        {/* Backdrop */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        {/* Panel — bottom sheet on mobile, centered dialog on sm+ */}
        <Dialog.Content
          aria-describedby="auth-gate-desc"
          className={[
            "fixed z-50 w-full bg-white shadow-sheet",
            "focus:outline-none",
            /* Mobile: bottom sheet */
            "bottom-0 left-0 right-0 rounded-t-sheet",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
            /* Desktop: centered modal */
            "sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:right-auto",
            "sm:-translate-x-1/2 sm:-translate-y-1/2",
            "sm:max-w-sm sm:rounded-card",
            "sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-bottom-0",
            "sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
          ].join(" ")}
        >
          {/* Drag handle (mobile only) */}
          <div
            className="flex justify-center pt-3 pb-1 sm:hidden"
            aria-hidden="true"
          >
            <div className="h-1 w-10 rounded-full bg-neutral-300" />
          </div>

          {/* Close button */}
          <Dialog.Close
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Dialog.Close>

          <div className="flex flex-col items-center gap-4 px-6 pb-8 pt-5 text-center">
            {/* Emoji illustration */}
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-3xl"
              aria-hidden="true"
            >
              {emoji}
            </div>

            {/* Title */}
            <Dialog.Title className="text-lg font-display font-semibold text-neutral-900">
              {title}
            </Dialog.Title>

            {/* Description */}
            <p
              id="auth-gate-desc"
              className="text-sm text-neutral-600 leading-relaxed max-w-[22rem]"
            >
              {description}
            </p>

            {/* CTAs */}
            <div className="flex w-full flex-col gap-3 mt-1">
              {/* Google — fastest path */}
              <GoogleAuthButton returnTo={returnTo} label="Continuer avec Google" size="lg" />

              {/* Divider */}
              <div className="relative flex items-center gap-3">
                <div className="flex-1 border-t border-neutral-200" />
                <span className="text-xs text-neutral-400">ou par email</span>
                <div className="flex-1 border-t border-neutral-200" />
              </div>

              <Button variant="primary" size="lg" className="w-full" asChild>
                <Link href={buildLoginUrl(returnTo)} onClick={onClose}>
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Se connecter
                </Link>
              </Button>

              <Button variant="outline" size="lg" className="w-full" asChild>
                <Link href={buildSignupUrl(returnTo)} onClick={onClose}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Créer un compte gratuit
                </Link>
              </Button>

              <button
                type="button"
                onClick={onClose}
                className="text-sm text-neutral-500 hover:text-neutral-700 transition-colors py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded"
              >
                Plus tard
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
