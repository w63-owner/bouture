"use client";

import { useState } from "react";
import { useChatRealtime } from "@/lib/hooks/use-chat-realtime";
import { useMarkAsRead } from "@/lib/hooks/use-mark-as-read";
import { useChatPresence } from "@/lib/hooks/use-chat-presence";
import { useTransactionRealtime } from "@/lib/hooks/use-transaction-realtime";
import { ChatHeader } from "./chat-header";
import { ContextCard } from "./context-card";
import { TransactionCard } from "./transaction-card";
import { MessageBubble } from "./message-bubble";
import { DateSeparator } from "./date-separator";
import { TypingBubble } from "./typing-bubble";
import { MessageInput } from "./message-input";
import { MeetingProposalSheet } from "./meeting-proposal-sheet";
import { MeetingBubble, type MeetingProposalMetadata } from "./meeting-bubble";
import {
  ExchangeProposalBubble,
  type ExchangeProposalMetadata,
} from "./exchange-proposal-bubble";
import { ExchangeSuccessSheet } from "./exchange-success-sheet";
import type { Tables } from "@/lib/types/database.types";

type Message = Tables<"messages">;

interface ChatViewProps {
  conversationId: string;
  currentUserId: string;
  otherUser: {
    id: string;
    username: string;
    avatar_url: string | null;
  };
  listing: {
    id: string;
    species_name: string;
    size: string;
    photos: string[];
    is_active: boolean;
  } | null;
  initialMessages: Message[];
  onFollowUser?: (userId: string) => void;
  isFollowingOtherUser?: boolean;
}

function isSameDay(a: string, b: string) {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function ChatView({
  conversationId,
  currentUserId,
  otherUser,
  listing,
  initialMessages,
  onFollowUser,
  isFollowingOtherUser = false,
}: ChatViewProps) {
  const { messages, bottomRef } = useChatRealtime(conversationId, initialMessages);

  useMarkAsRead(conversationId, currentUserId, messages);

  const { isOtherUserTyping, isOtherUserOnline, setTyping } = useChatPresence(
    conversationId,
    currentUserId,
  );

  const { transactionsMap, activeTransaction, refresh } =
    useTransactionRealtime(conversationId);

  const [showMeetingSheet, setShowMeetingSheet] = useState(false);
  const [dismissedTxId, setDismissedTxId] = useState<string | null>(null);

  // Derived: show the success sheet whenever a completed tx is not dismissed
  const completedTxForSheet =
    Object.values(transactionsMap).find(
      (tx) => tx.status === "completed" && tx.id !== dismissedTxId,
    ) ?? null;
  const showSuccessSheet = !!completedTxForSheet;

  return (
    <div className="flex h-dvh flex-col bg-white">
      <ChatHeader
        username={otherUser.username}
        avatarUrl={otherUser.avatar_url}
        isOnline={isOtherUserOnline}
      />

      {/* Show context card only when no active transaction */}
      {listing && !activeTransaction && (
        <ContextCard
          listingId={listing.id}
          speciesName={listing.species_name}
          size={listing.size}
          photo={listing.photos[0] ?? null}
          isActive={listing.is_active}
        />
      )}

      {/* Transaction banner — the source of truth */}
      {activeTransaction && (
        <TransactionCard
          transaction={activeTransaction}
          currentUserId={currentUserId}
          onUpdate={refresh}
          onMeetingClick={() => setShowMeetingSheet(true)}
        />
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5">
        {messages.map((msg, i) => {
          const showDate =
            i === 0 || !isSameDay(messages[i - 1].created_at, msg.created_at);

          if (msg.type === "exchange_proposal" && msg.metadata) {
            const meta = msg.metadata as unknown as ExchangeProposalMetadata;
            // Resolve transaction by this bubble's specific transaction_id
            const bubbleTx = transactionsMap[meta.transaction_id] ?? null;

            return (
              <div key={msg.id}>
                {showDate && <DateSeparator date={msg.created_at} />}
                <ExchangeProposalBubble
                  metadata={meta}
                  isMine={msg.sender_id === currentUserId}
                  timestamp={msg.created_at}
                  messageStatus={msg.status}
                  transaction={bubbleTx}
                  currentUserId={currentUserId}
                  onTransactionUpdate={refresh}
                />
              </div>
            );
          }

          if (msg.type === "meeting_proposal" && msg.metadata) {
            return (
              <div key={msg.id}>
                {showDate && <DateSeparator date={msg.created_at} />}
                <MeetingBubble
                  metadata={msg.metadata as unknown as MeetingProposalMetadata}
                  isMine={msg.sender_id === currentUserId}
                  timestamp={msg.created_at}
                />
              </div>
            );
          }

          return (
            <div key={msg.id}>
              {showDate && <DateSeparator date={msg.created_at} />}
              <MessageBubble
                content={msg.content}
                type={msg.type}
                imageUrl={msg.image_url}
                isMine={msg.sender_id === currentUserId}
                timestamp={msg.created_at}
                status={msg.status}
              />
            </div>
          );
        })}
        {isOtherUserTyping && <TypingBubble />}
        <div ref={bottomRef} />
      </div>

      <MessageInput conversationId={conversationId} onTyping={setTyping} />

      {/* Meeting proposal sheet */}
      {activeTransaction && (
        <MeetingProposalSheet
          open={showMeetingSheet}
          transactionId={activeTransaction.id}
          existingPlace={activeTransaction.meeting_place}
          existingAt={activeTransaction.meeting_at}
          onClose={() => setShowMeetingSheet(false)}
          onDone={() => {
            setShowMeetingSheet(false);
            refresh();
          }}
        />
      )}

      {/* Exchange success sheet */}
      {completedTxForSheet && (
        <ExchangeSuccessSheet
          open={showSuccessSheet}
          transaction={completedTxForSheet}
          currentUserId={currentUserId}
          otherUsername={otherUser.username}
          otherUserId={otherUser.id}
          conversationId={conversationId}
          isAlreadyFollowing={isFollowingOtherUser}
          onClose={() => setDismissedTxId(completedTxForSheet.id)}
          onFollowClick={(userId) => {
            onFollowUser?.(userId);
            setDismissedTxId(completedTxForSheet.id);
          }}
        />
      )}
    </div>
  );
}
