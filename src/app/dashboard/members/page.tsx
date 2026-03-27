"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  getMembers,
  addMember,
  updateMember,
  deleteMember,
  logMessage,
  getTemplates,
  getOrganization,
} from "@/lib/firestore";
import { sendSMS, sendBulkSMS } from "@/lib/sms";
import type { Member, MemberStatus, Template, Organization } from "@/types";
import toast from "react-hot-toast";

type FilterStatus = "all" | MemberStatus;

export default function MembersPage() {
  const { profile } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [org, setOrg] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>("all");

  // Add member modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMember, setNewMember] = useState({
    name: "",
    phone: "",
    email: "",
    status: "trial" as MemberStatus,
  });

  // SMS modal (single)
  const [smsTarget, setSmsTarget] = useState<Member | null>(null);
  const [smsContent, setSmsContent] = useState("");
  const [sendingSms, setSendingSms] = useState(false);

  // Bulk SMS modal
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkContent, setBulkContent] = useState("");
  const [sendingBulk, setSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ completed: 0, total: 0 });

  const orgId = profile?.organizationId || "";

  const fetchMembers = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const data = await getMembers(orgId);
      setMembers(data);
    } catch (err) {
      toast.error("Failed to load members");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  const fetchTemplates = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await getTemplates(orgId);
      setTemplates(data);
    } catch (err) {
      // Silent fail
    }
  }, [orgId]);

  const fetchOrg = useCallback(async () => {
    if (!orgId) return;
    try {
      const data = await getOrganization(orgId);
      setOrg(data);
    } catch (err) {
      // Silent fail
    }
  }, [orgId]);

  useEffect(() => {
    fetchMembers();
    fetchTemplates();
    fetchOrg();
  }, [fetchMembers, fetchTemplates, fetchOrg]);

  const filteredMembers =
    filter === "all" ? members : members.filter((m) => m.status === filter);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    try {
      await addMember(orgId, {
        name: newMember.name,
        phone: newMember.phone,
        email: newMember.email,
        status: newMember.status,
        lastVisit: null,
        notes: "",
      });
      setShowAddModal(false);
      setNewMember({ name: "", phone: "", email: "", status: "trial" });
      fetchMembers();
      toast.success("Member added!");
    } catch (err) {
      toast.error("Failed to add member");
    }
  };

  const handleDeleteMember = async (member: Member) => {
    if (!confirm(`Delete ${member.name}?`)) return;
    try {
      await deleteMember(orgId, member.id);
      fetchMembers();
      toast.success("Member deleted");
    } catch (err) {
      toast.error("Failed to delete member");
    }
  };

  const handleStatusChange = async (
    member: Member,
    newStatus: MemberStatus
  ) => {
    try {
      await updateMember(orgId, member.id, { status: newStatus });
      fetchMembers();
    } catch (err) {
      toast.error("Failed to update status");
    }
  };

  // Single SMS
  const openSmsModal = (member: Member) => {
    setSmsTarget(member);
    setSmsContent("");
  };

  const handleSendSms = async () => {
    if (!smsTarget || !smsContent.trim() || !orgId) return;
    setSendingSms(true);
    try {
      const result = await sendSMS(smsTarget.phone, smsContent, orgId);

      if (result.limitReached) {
        toast.error("SMS limit reached for this month!");
        setSendingSms(false);
        return;
      }

      await logMessage(orgId, {
        memberId: smsTarget.id,
        memberName: smsTarget.name,
        memberPhone: smsTarget.phone,
        content: smsContent,
        sentAt: new Date(),
        status: result.success ? "sent" : "failed",
      });
      const targetName = smsTarget.name;
      setSmsTarget(null);
      setSmsContent("");
      toast.success(
        `SMS ${result.success ? "sent" : "logged"} to ${targetName}${
          result.mock ? " (mock)" : ""
        }`
      );

      if (result.usage) {
        toast(`${result.usage.used}/${result.usage.limit} SMS used this month`, {
          icon: "📊",
        });
      }
    } catch (err) {
      toast.error("Failed to send SMS");
    } finally {
      setSendingSms(false);
    }
  };

  // Bulk SMS
  const openBulkModal = () => {
    setShowBulkModal(true);
    setBulkContent("");
    setBulkProgress({ completed: 0, total: 0 });
  };

  const handleSendBulk = async () => {
    if (!bulkContent.trim() || !orgId || filteredMembers.length === 0) return;

    const confirmMsg = `Send SMS to ${filteredMembers.length} member${
      filteredMembers.length !== 1 ? "s" : ""
    }?`;
    if (!confirm(confirmMsg)) return;

    setSendingBulk(true);
    setBulkProgress({ completed: 0, total: filteredMembers.length });

    try {
      const results = await sendBulkSMS(
        filteredMembers.map((m) => ({
          id: m.id,
          name: m.name,
          phone: m.phone,
        })),
        bulkContent,
        orgId,
        (completed, total) => {
          setBulkProgress({ completed, total });
        }
      );

      // Log all messages to Firestore
      for (const r of results) {
        await logMessage(orgId, {
          memberId: r.memberId,
          memberName: r.memberName,
          memberPhone:
            filteredMembers.find((m) => m.id === r.memberId)?.phone || "",
          content: bulkContent,
          sentAt: new Date(),
          status: r.result.success ? "sent" : "failed",
        });
      }

      const successCount = results.filter((r) => r.result.success).length;
      const failCount = results.length - successCount;
      const limitHit = results.some((r) => r.result.limitReached);

      setShowBulkModal(false);
      setBulkContent("");

      if (limitHit) {
        toast.error(
          `SMS limit reached! ${successCount} sent, ${failCount} not sent.`
        );
      } else if (failCount === 0) {
        toast.success(`SMS sent to all ${successCount} members!`);
      } else {
        toast.success(`${successCount} sent, ${failCount} failed`);
      }
    } catch (err) {
      toast.error("Bulk send failed");
    } finally {
      setSendingBulk(false);
    }
  };

  const applyTemplate = (template: Template, target: "single" | "bulk") => {
    if (target === "single") {
      setSmsContent(template.body);
    } else {
      setBulkContent(template.body);
    }
  };

  const statusColor = (status: MemberStatus) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-700";
      case "trial":
        return "bg-blue-100 text-blue-700";
      case "inactive":
        return "bg-gray-100 text-gray-500";
    }
  };

  const formatDate = (date: Date | null) => {
    if (!date) return "—";
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const statusCounts = {
    all: members.length,
    trial: members.filter((m) => m.status === "trial").length,
    active: members.filter((m) => m.status === "active").length,
    inactive: members.filter((m) => m.status === "inactive").length,
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Members</h1>
          <p className="text-sm text-gray-500 mt-1">
            {members.length} total member{members.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {filteredMembers.length > 0 && (
            <button
              onClick={openBulkModal}
              className="bg-white text-brand-600 border border-brand-600 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-50 transition"
            >
              Send to All{" "}
              {filter !== "all" ? `${filter}` : ""} ({filteredMembers.length})
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-brand-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-700 transition"
          >
            + Add Member
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {(["all", "trial", "active", "inactive"] as FilterStatus[]).map(
          (s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${
                filter === s
                  ? "bg-brand-600 text-white"
                  : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)} ({statusCounts[s]})
            </button>
          )
        )}
      </div>

      {/* Members list */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          {members.length === 0
            ? "No members yet. Add your first member!"
            : "No members match this filter."}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMembers.map((member) => (
            <div
              key={member.id}
              className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-900 truncate">
                    {member.name}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(
                      member.status
                    )}`}
                  >
                    {member.status}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mt-0.5">{member.phone}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Last visit: {formatDate(member.lastVisit)}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <select
                  value={member.status}
                  onChange={(e) =>
                    handleStatusChange(member, e.target.value as MemberStatus)
                  }
                  className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white"
                >
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <button
                  onClick={() => openSmsModal(member)}
                  className="bg-brand-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-brand-700 transition"
                >
                  Send SMS
                </button>
                <button
                  onClick={() => handleDeleteMember(member)}
                  className="text-gray-400 hover:text-red-500 transition text-sm px-2 py-1.5"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-4">Add Member</h2>
            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newMember.name}
                  onChange={(e) =>
                    setNewMember({ ...newMember, name: e.target.value })
                  }
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  placeholder="Member name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone
                </label>
                <input
                  type="tel"
                  required
                  value={newMember.phone}
                  onChange={(e) =>
                    setNewMember({ ...newMember, phone: e.target.value })
                  }
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  placeholder="+1 (604) 555-0000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={newMember.email}
                  onChange={(e) =>
                    setNewMember({ ...newMember, email: e.target.value })
                  }
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  placeholder="member@email.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={newMember.status}
                  onChange={(e) =>
                    setNewMember({
                      ...newMember,
                      status: e.target.value as MemberStatus,
                    })
                  }
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                >
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-brand-600 text-white py-2.5 rounded-lg font-medium hover:bg-brand-700 transition"
                >
                  Add Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single SMS Modal */}
      {smsTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-1">Send SMS</h2>
            <p className="text-sm text-gray-500 mb-4">
              To: {smsTarget.name} ({smsTarget.phone})
            </p>

            {templates.length > 0 && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-500 mb-1.5">
                  Use a template
                </label>
                <div className="flex flex-wrap gap-2">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => applyTemplate(t, "single")}
                      className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-200 transition"
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              rows={4}
              value={smsContent}
              onChange={(e) => setSmsContent(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none resize-none"
              placeholder="Type your message..."
            />
            <p className="text-xs text-gray-400 mt-1 mb-4">
              {smsContent.length}/160 characters
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSmsTarget(null)}
                className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-200 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSendSms}
                disabled={!smsContent.trim() || sendingSms}
                className="flex-1 bg-brand-600 text-white py-2.5 rounded-lg font-medium hover:bg-brand-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingSms ? "Sending..." : "Send SMS"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk SMS Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-1">Send to All</h2>
            <p className="text-sm text-gray-500 mb-4">
              Sending to {filteredMembers.length}{" "}
              {filter !== "all" ? `${filter} ` : ""}
              member{filteredMembers.length !== 1 ? "s" : ""}
            </p>

            <div className="mb-4 max-h-24 overflow-y-auto">
              <div className="flex flex-wrap gap-1">
                {filteredMembers.map((m) => (
                  <span
                    key={m.id}
                    className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded"
                  >
                    {m.name}
                  </span>
                ))}
              </div>
            </div>

            {templates.length > 0 && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-500 mb-1.5">
                  Use a template
                </label>
                <div className="flex flex-wrap gap-2">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => applyTemplate(t, "bulk")}
                      className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-200 transition"
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              rows={4}
              value={bulkContent}
              onChange={(e) => setBulkContent(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none resize-none"
              placeholder="Type your message..."
              disabled={sendingBulk}
            />
            <p className="text-xs text-gray-400 mt-1 mb-4">
              {bulkContent.length}/160 characters
            </p>

            {sendingBulk && (
              <div className="mb-4">
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>Sending...</span>
                  <span>
                    {bulkProgress.completed}/{bulkProgress.total}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-brand-600 h-2 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        bulkProgress.total > 0
                          ? (bulkProgress.completed / bulkProgress.total) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowBulkModal(false);
                  setBulkContent("");
                }}
                disabled={sendingBulk}
                className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-200 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSendBulk}
                disabled={!bulkContent.trim() || sendingBulk}
                className="flex-1 bg-brand-600 text-white py-2.5 rounded-lg font-medium hover:bg-brand-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingBulk
                  ? `Sending ${bulkProgress.completed}/${bulkProgress.total}...`
                  : `Send to ${filteredMembers.length} Members`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}