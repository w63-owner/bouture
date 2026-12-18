"use client";

import { MapPin, Calendar } from "lucide-react";

export interface MeetingProposalMetadata {
  transaction_id: string;
  place: string;
  meeting_at: string | null;
}

interface MeetingBubbleProps {
  metadata: MeetingProposalMetadata;
  isMine: boolean;
  timestamp: string;
}

export function MeetingBubble({
  metadata,
  isMine,
  timestamp,
}: MeetingBubbleProps) {
  const time = new Date(timestamp).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className={`flex ${isMine ? "justify-end" : "justify-start"} my-1`}>
      <div className="max-w-[80%] rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2.5 bg-neutral-50 border-b border-neutral-100">
          <Calendar className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-neutral-900">
            Rendez-vous proposé
          </span>
        </div>
        <div className="px-3 py-2.5 space-y-1.5">
          <div className="flex items-start gap-2">
            <MapPin className="h-3.5 w-3.5 text-neutral-500 mt-0.5 shrink-0" />
            <span className="text-sm text-neutral-800">{metadata.place}</span>
          </div>
          {metadata.meeting_at && (
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
              <span className="text-sm text-neutral-800">
                {new Date(metadata.meeting_at).toLocaleDateString("fr-FR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          )}
          <p className="text-right text-[10px] text-neutral-400 mt-1">{time}</p>
        </div>
      </div>
    </div>
  );
}
