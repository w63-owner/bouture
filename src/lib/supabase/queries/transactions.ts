import { createClient } from "../client";

export interface TransactionWithListings {
  id: string;
  giver_id: string;
  receiver_id: string;
  listing_id: string;
  offered_listing_id: string | null;
  conversation_id: string | null;
  status: string;
  // Legacy timestamps (kept for backwards compat)
  giver_confirmed_at: string | null;
  receiver_confirmed_at: string | null;
  // Symmetric receipt confirmations
  giver_received_at: string | null;
  receiver_received_at: string | null;
  // Counter-proposal linkage
  supersedes_transaction_id: string | null;
  // Meeting
  meeting_place: string | null;
  meeting_at: string | null;
  meeting_proposed_by: string | null;
  // Timestamps
  created_at: string;
  updated_at: string;
  // Joined relations
  listing: {
    id: string;
    species_name: string;
    photos: string[];
    donor_id: string;
  };
  offered_listing: {
    id: string;
    species_name: string;
    photos: string[];
    donor_id: string;
  } | null;
  giver: {
    username: string;
    avatar_url: string | null;
  };
  receiver: {
    username: string;
    avatar_url: string | null;
  };
}

const TRANSACTION_SELECT = `
  *,
  listing:listing_id (id, species_name, photos, donor_id),
  offered_listing:offered_listing_id (id, species_name, photos, donor_id),
  giver:giver_id (username, avatar_url),
  receiver:receiver_id (username, avatar_url)
`;

/** Returns ALL transactions for a conversation, keyed by their ID. */
export async function getTransactionsForConversation(
  conversationId: string,
): Promise<Record<string, TransactionWithListings>> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_SELECT)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to fetch transactions:", error);
    return {};
  }

  const map: Record<string, TransactionWithListings> = {};
  for (const tx of (data ?? []) as unknown as TransactionWithListings[]) {
    map[tx.id] = tx;
  }
  return map;
}

/** Returns the most recent non-terminal transaction for a conversation. */
export async function getActiveTransactionForConversation(
  conversationId: string,
): Promise<TransactionWithListings | null> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_SELECT)
    .eq("conversation_id", conversationId)
    .not("status", "in", '("rejected","cancelled","superseded")')
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Failed to fetch active transaction:", error);
    return null;
  }

  return data as unknown as TransactionWithListings | null;
}

/** Returns a single transaction by ID. */
export async function getTransactionById(
  transactionId: string,
): Promise<TransactionWithListings | null> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_SELECT)
    .eq("id", transactionId)
    .maybeSingle();

  if (error) {
    console.error("Failed to fetch transaction:", error);
    return null;
  }

  return data as unknown as TransactionWithListings | null;
}

/** Legacy alias kept for backwards compat — returns most recent transaction. */
export async function getTransactionByConversation(
  conversationId: string,
): Promise<TransactionWithListings | null> {
  return getActiveTransactionForConversation(conversationId);
}

export async function getUserActiveListings(userId: string) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("listings")
    .select("id, species_name, size, photos, address_city, transaction_type")
    .eq("donor_id", userId)
    .eq("is_active", true)
    .in("transaction_type", ["echange_uniquement", "les_deux"])
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Échec du chargement des annonces : ${error.message}`);
  return data ?? [];
}

export interface ReviewSummary {
  average_rating: number;
  total: number;
  tags: string[];
}

/** Returns aggregated review stats for a user (as author or reviewed party). */
export async function getUserReviewSummary(
  userId: string,
): Promise<ReviewSummary> {
  const supabase = createClient();

  // Get all reviews for completed transactions where user was a participant
  const { data, error } = await supabase
    .from("transaction_reviews")
    .select("rating, tags, transaction_id, transactions!inner(giver_id, receiver_id)")
    .or(`giver_id.eq.${userId},receiver_id.eq.${userId}`, { foreignTable: "transactions" })
    .neq("author_id", userId); // reviews written ABOUT this user (not by them)

  if (error) {
    return { average_rating: 0, total: 0, tags: [] };
  }

  if (!data?.length) return { average_rating: 0, total: 0, tags: [] };

  const total = data.length;
  const average_rating = data.reduce((sum, r) => sum + r.rating, 0) / total;
  const tagMap: Record<string, number> = {};
  for (const r of data) {
    for (const tag of r.tags ?? []) {
      tagMap[tag] = (tagMap[tag] ?? 0) + 1;
    }
  }
  const tags = Object.entries(tagMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  return { average_rating, total, tags };
}
