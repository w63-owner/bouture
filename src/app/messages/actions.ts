"use server";

import { createClient } from "@/lib/supabase/server";

const SIZE_LABELS: Record<string, string> = {
  graine: "Graine",
  tubercule: "Tubercule",
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
  xxl: "XXL",
};

// ─────────────────────────────────────────────────────────────────────────────
// Conversations
// ─────────────────────────────────────────────────────────────────────────────

export async function startConversation(
  donorId: string,
  listingId: string,
  speciesName: string,
  size: string,
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");
  if (user.id === donorId)
    throw new Error("Vous ne pouvez pas vous contacter vous-même");

  const { data: conversationId, error } = await supabase.rpc(
    "get_or_create_conversation",
    { other_user_id: donorId, for_listing_id: listingId },
  );

  if (error || !conversationId) {
    throw new Error(error?.message ?? "Impossible de créer la conversation");
  }

  const { count } = await supabase
    .from("messages")
    .select("*", { count: "exact", head: true })
    .eq("conversation_id", conversationId);

  if (count === 0) {
    const sizeLabel = SIZE_LABELS[size] ?? size;
    await supabase.from("messages").insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: `Bonjour ! Je suis intéressé(e) par votre bouture de ${speciesName} (${sizeLabel}).`,
      type: "text",
    });
  }

  return conversationId as string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Messages
// ─────────────────────────────────────────────────────────────────────────────

export async function sendMessage(conversationId: string, content: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  const trimmed = content.trim();
  if (!trimmed) throw new Error("Le message ne peut pas être vide");

  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    content: trimmed,
    type: "text",
  });

  if (error) throw new Error(error.message);
}

export async function sendImageMessage(
  conversationId: string,
  imagePath: string,
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  if (!imagePath) throw new Error("Chemin de l'image manquant");

  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    type: "image",
    image_url: imagePath,
  });

  if (error) throw new Error(error.message);
}

export async function sendThanksMessage(
  conversationId: string,
  content: string,
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  const trimmed = content.trim();
  if (!trimmed) throw new Error("Le message ne peut pas être vide");

  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    content: trimmed,
    type: "transaction_thanks",
  });

  if (error) throw new Error(error.message);
}

// ─────────────────────────────────────────────────────────────────────────────
// Exchange proposals
// ─────────────────────────────────────────────────────────────────────────────

export async function proposeExchange(
  listingId: string,
  offeredListingId: string,
  note?: string,
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  // Fetch target listing
  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .select("donor_id, species_name, photos, transaction_type, is_active")
    .eq("id", listingId)
    .single();

  if (listingError || !listing) throw new Error("Annonce introuvable");
  if (listing.donor_id === user.id)
    throw new Error("Vous ne pouvez pas échanger avec vous-même");
  if (!listing.is_active) throw new Error("Cette annonce n'est plus disponible");
  if (!["echange_uniquement", "les_deux"].includes(listing.transaction_type))
    throw new Error("Cette annonce n'accepte pas les échanges");

  // Fetch offered listing
  const { data: offeredListing, error: offeredError } = await supabase
    .from("listings")
    .select("species_name, donor_id, photos, is_active, transaction_type")
    .eq("id", offeredListingId)
    .single();

  if (offeredError || !offeredListing)
    throw new Error("Annonce offerte introuvable");
  if (offeredListing.donor_id !== user.id)
    throw new Error("Cette annonce ne vous appartient pas");
  if (!offeredListing.is_active)
    throw new Error("Votre annonce n'est plus active");
  if (!["echange_uniquement", "les_deux"].includes(offeredListing.transaction_type))
    throw new Error("Votre annonce n'est pas proposée à l'échange");

  const { data: profile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .single();

  // Get or create conversation
  const { data: conversationId, error: convError } = await supabase.rpc(
    "get_or_create_conversation",
    { other_user_id: listing.donor_id, for_listing_id: listingId },
  );

  if (convError || !conversationId) {
    throw new Error(
      convError?.message ?? "Impossible de créer la conversation",
    );
  }

  // Check for existing active transaction for this conversation
  const { data: existingTx } = await supabase
    .from("transactions")
    .select("id, status")
    .eq("conversation_id", conversationId)
    .not("status", "in", '("rejected","cancelled","superseded","completed")')
    .maybeSingle();

  if (existingTx) {
    throw new Error(
      "Une proposition d'échange est déjà en cours pour cette annonce. Utilisez la contre-proposition.",
    );
  }

  // Create transaction
  const { data: transaction, error: txError } = await supabase
    .from("transactions")
    .insert({
      giver_id: listing.donor_id,
      receiver_id: user.id,
      listing_id: listingId,
      offered_listing_id: offeredListingId,
      conversation_id: conversationId,
      status: "pending",
    })
    .select("id")
    .single();

  if (txError) throw new Error(`Échec de la proposition : ${txError.message}`);

  const username = profile?.username ?? "Quelqu'un";

  // Post exchange_proposal message
  await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    type: "exchange_proposal",
    metadata: {
      transaction_id: transaction.id,
      proposer_username: username,
      is_counter_proposal: false,
      offered_listing: {
        id: offeredListingId,
        species_name: offeredListing.species_name,
        photo: offeredListing.photos?.[0] ?? null,
      },
      requested_listing: {
        id: listingId,
        species_name: listing.species_name,
        photo: listing.photos?.[0] ?? null,
      },
    },
  });

  // Post optional note
  if (note?.trim()) {
    await supabase.from("messages").insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: note.trim(),
      type: "text",
    });
  }

  return conversationId as string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Transaction state machine (server-side wrappers for RPC calls)
// ─────────────────────────────────────────────────────────────────────────────

export async function acceptTransactionAction(
  transactionId: string,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function rejectTransactionAction(
  transactionId: string,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function cancelTransactionAction(
  transactionId: string,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function counterProposeAction(
  oldTransactionId: string,
  offeredListingId: string,
  message?: string,
): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("counter_propose_exchange", {
    p_old_transaction_id: oldTransactionId,
    p_offered_listing_id: offeredListingId,
    ...(message !== undefined ? { p_message: message } : {}),
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function proposeMeetingAction(
  transactionId: string,
  place: string,
  meetingAt: string | null,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_meeting", {
    p_transaction_id: transactionId,
    p_place: place,
    p_meeting_at: meetingAt ?? new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function confirmReceiptAction(transactionId: string): Promise<{
  status: string;
  giver_received_at: string | null;
  receiver_received_at: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_receipt", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
  return data as unknown as {
    status: string;
    giver_received_at: string | null;
    receiver_received_at: string | null;
  };
}

export async function submitReviewAction(
  transactionId: string,
  rating: number,
  tags: string[],
  body?: string,
): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_review", {
    p_transaction_id: transactionId,
    p_rating: rating,
    p_tags: tags,
    ...(body !== undefined ? { p_body: body } : {}),
  });
  if (error) throw new Error(error.message);
  return data as string;
}
