"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { LogIn } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { buildSignupUrl, sanitizeReturnTo } from "@/lib/auth/redirect";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";

const loginSchema = z.object({
  email: z.string().min(1, "L'email est requis").email("Email invalide"),
  password: z
    .string()
    .min(1, "Le mot de passe est requis")
    .min(8, "Le mot de passe doit contenir au moins 8 caractères"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));
  const context = getLoginContext(returnTo);

  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(data: LoginFormData) {
    setServerError(null);
    const supabase = createClient();

    const { error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });

    if (error) {
      setServerError(mapAuthError(error.message));
      return;
    }

    router.push(returnTo);
    router.refresh();
  }

  return (
    <Card>
      <div className="mb-6 text-center">
        <h1 className="font-display text-2xl font-semibold text-neutral-900">
          {context.title}
        </h1>
        <p className="mt-2 text-sm text-neutral-600">{context.description}</p>
      </div>

      {/* Google OAuth */}
      <GoogleAuthButton returnTo={returnTo} label="Continuer avec Google" size="default" />

      {/* Divider */}
      <div className="relative my-5 flex items-center gap-3">
        <div className="flex-1 border-t border-neutral-200" />
        <span className="text-xs text-neutral-400">ou</span>
        <div className="flex-1 border-t border-neutral-200" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        {serverError && (
          <div
            className="rounded-btn bg-error/10 px-4 py-3 text-sm text-error"
            role="alert"
            aria-live="polite"
          >
            {serverError}
          </div>
        )}

        <Input
          label="Email"
          type="email"
          placeholder="vous@exemple.com…"
          autoComplete="email"
          spellCheck={false}
          error={errors.email?.message}
          {...register("email")}
        />

        {/* Input component has a built-in password visibility toggle */}
        <Input
          label="Mot de passe"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        <div className="flex justify-end -mt-1">
          <Link
            href="/auth/reset"
            className="text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded"
          >
            Mot de passe oublié&nbsp;?
          </Link>
        </div>

        <Button type="submit" loading={isSubmitting} className="mt-2 w-full">
          <LogIn className="h-4 w-4" aria-hidden="true" />
          Se connecter
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-neutral-600">
        Pas encore de compte&nbsp;?{" "}
        <Link
          href={buildSignupUrl(returnTo)}
          className="font-semibold text-primary hover:underline"
        >
          Créer un compte
        </Link>
      </p>
    </Card>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getLoginContext(returnTo: string) {
  if (returnTo.startsWith("/donner")) {
    return {
      title: "Donner une bouture",
      description:
        "Connectez-vous pour publier votre annonce. Vous reprendrez exactement là où vous en étiez.",
    };
  }
  if (returnTo.startsWith("/messages")) {
    return {
      title: "Accéder à vos messages",
      description:
        "Connectez-vous pour retrouver vos conversations avec la communauté.",
    };
  }
  if (returnTo.startsWith("/profil")) {
    return {
      title: "Accéder à votre profil",
      description:
        "Connectez-vous pour gérer votre profil, vos annonces et vos préférences.",
    };
  }
  if (returnTo.startsWith("/collection/ajouter")) {
    return {
      title: "Ajouter une plante",
      description:
        "Connectez-vous pour enregistrer cette plante dans votre collection.",
    };
  }
  if (returnTo.startsWith("/collection/")) {
    return {
      title: "Votre collection",
      description:
        "Connectez-vous pour accéder à votre collection de plantes.",
    };
  }
  if (returnTo.startsWith("/carte/")) {
    return {
      title: "Contacter le donneur",
      description:
        "Connectez-vous pour démarrer la conversation au sujet de cette bouture.",
    };
  }
  return {
    title: "Se connecter",
    description: "Retrouvez vos boutures et vos échanges.",
  };
}

function mapAuthError(message: string): string {
  if (message.includes("Invalid login credentials")) {
    return "Email ou mot de passe incorrect.";
  }
  if (message.includes("Email not confirmed")) {
    return "Votre email n'a pas encore été vérifié. Vérifiez votre boîte de réception.";
  }
  if (message.includes("Too many requests")) {
    return "Trop de tentatives. Veuillez réessayer dans quelques minutes.";
  }
  return "Une erreur est survenue. Veuillez réessayer.";
}
