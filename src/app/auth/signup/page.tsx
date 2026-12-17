"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { UserPlus, Mail, ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { buildLoginUrl, sanitizeReturnTo } from "@/lib/auth/redirect";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";

const signupSchema = z
  .object({
    email: z.string().min(1, "L'email est requis").email("Email invalide"),
    password: z
      .string()
      .min(8, "Le mot de passe doit contenir au moins 8 caractères")
      .regex(/[A-Z]/, "Le mot de passe doit contenir au moins une majuscule")
      .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre"),
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupFormData = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo"));

  const [serverError, setServerError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormData>({
    resolver: zodResolver(signupSchema),
    mode: "onBlur",
  });

  async function onSubmit(data: SignupFormData) {
    setServerError(null);
    const supabase = createClient();

    const { data: signupData, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(returnTo)}`,
      },
    });

    if (error) {
      setServerError(mapSignupError(error.message));
      return;
    }

    // If the user has an active session immediately (email confirmation disabled),
    // redirect to onboarding with the original returnTo preserved.
    if (signupData.session) {
      router.push(`/auth/onboarding?next=${encodeURIComponent(returnTo)}`);
      router.refresh();
      return;
    }

    // Otherwise show the email-sent confirmation screen.
    setSentEmail(data.email);
    setEmailSent(true);
  }

  // ─── Email sent confirmation screen ─────────────────────────────────────

  if (emailSent) {
    return (
      <Card>
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <Mail className="h-8 w-8 text-primary" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-neutral-900">
            Vérifiez votre email
          </h1>
          <p className="mt-3 text-sm text-neutral-600">
            Un lien de vérification a été envoyé à{" "}
            <span className="font-semibold text-neutral-900">{sentEmail}</span>.
            <br />
            Cliquez sur le lien pour activer votre compte.
          </p>
          <p className="mt-4 text-xs text-neutral-500">
            Vous ne trouvez pas l&apos;email&nbsp;? Vérifiez vos spams.
          </p>
          <Link
            href={buildLoginUrl(returnTo)}
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Retour à la connexion
          </Link>
        </div>
      </Card>
    );
  }

  // ─── Sign-up form ────────────────────────────────────────────────────────

  return (
    <Card>
      <div className="mb-6 text-center">
        <h1 className="font-display text-2xl font-semibold text-neutral-900">
          Créer un compte
        </h1>
        <p className="mt-2 text-sm text-neutral-600">
          Rejoignez la communauté et partagez vos boutures
        </p>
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

        {/* Input has a built-in visibility toggle for type="password" */}
        <Input
          label="Mot de passe"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
          hint="Au moins 8 caractères, 1 majuscule et 1 chiffre"
          error={errors.password?.message}
          {...register("password")}
        />

        <Input
          label="Confirmer le mot de passe"
          type="password"
          placeholder="••••••••"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <Button type="submit" loading={isSubmitting} className="mt-2 w-full">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Créer mon compte
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-neutral-600">
        Déjà un compte&nbsp;?{" "}
        <Link
          href={buildLoginUrl(returnTo)}
          className="font-semibold text-primary hover:underline"
        >
          Se connecter
        </Link>
      </p>
    </Card>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function mapSignupError(message: string): string {
  if (
    message.includes("User already registered") ||
    message.includes("already been registered")
  ) {
    return "Un compte existe déjà avec cet email.";
  }
  if (message.includes("Password should be at least")) {
    return "Le mot de passe est trop court.";
  }
  if (message.includes("Too many requests")) {
    return "Trop de tentatives. Veuillez réessayer dans quelques minutes.";
  }
  return "Une erreur est survenue. Veuillez réessayer.";
}
