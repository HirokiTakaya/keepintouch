"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { getMessages } from "@/lib/firestore";
import type { Message } from "@/types";
import toast from "react-hot-toast";

export default function MessagesPage() {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const orgId = profile?.organizationId || "";

  const fetchMessages = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const data = await getMessages(orgId);
      setMessages(data);
    } catch (err) {
      toast.error("Failed to load messages");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "sent":
        return "bg-green-100 text-green-700";
      case "failed":
        return "bg-red-100 text-red-700";
      default:
        return "bg-yellow-100 text-yellow-700";
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Message History</h1>
        <p className="text-sm text-gray-500 mt-1">
          {messages.length} message{messages.length !== 1 ? "s" : ""} sent
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
        </div>
      ) : messages.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          No messages sent yet. Go to Members and send your first SMS!
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className="bg-white rounded-xl border border-gray-200 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-gray-900 text-sm">
                      {msg.memberName}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(
                        msg.status
                      )}`}
                    >
                      {msg.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {msg.memberPhone}
                  </p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">
                  {formatDate(msg.sentAt)}
                </span>
              </div>
              <p className="text-sm text-gray-600 mt-3 bg-gray-50 rounded-lg p-3">
                {msg.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
