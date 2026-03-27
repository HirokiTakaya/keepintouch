"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import toast from "react-hot-toast";

interface OrgSettings {
  name: string;
  twilioPhoneNumber?: string;
  smsLimit: number;
  smsUsage: Record<string, number>;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  subscriptionStatus?: string;
  plan?: string;
}

export default function SettingsPage() {
  const { profile } = useAuth();
  const [orgSettings, setOrgSettings] = useState<OrgSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [provisioning, setProvisioning] = useState(false);
  const [subscribing, setSubscribing] = useState(false);

  const orgId = profile?.organizationId || "";

  const fetchSettings = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const snap = await getDoc(doc(db, "organizations", orgId));
      if (snap.exists()) {
        const data = snap.data();
        setOrgSettings({
          name: data.name,
          twilioPhoneNumber: data.twilioPhoneNumber || undefined,
          smsLimit: data.smsLimit || 500,
          smsUsage: data.smsUsage || {},
          stripeCustomerId: data.stripeCustomerId || undefined,
          stripeSubscriptionId: data.stripeSubscriptionId || undefined,
          subscriptionStatus: data.subscriptionStatus || undefined,
          plan: data.plan || undefined,
        });
      }
    } catch (err) {
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // Check for successful checkout return
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("session_id")) {
      toast.success("Subscription activated! Welcome to KeepInTouch Pro.");
      // Clean URL
      window.history.replaceState({}, "", "/dashboard/settings");
      // Refresh settings to show updated plan
      setTimeout(fetchSettings, 2000);
    }
  }, [fetchSettings]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentUsage = orgSettings?.smsUsage?.[currentMonth] || 0;
  const smsLimit = orgSettings?.smsLimit || 500;
  const usagePercent = Math.min((currentUsage / smsLimit) * 100, 100);

  const isSubscribed =
    orgSettings?.subscriptionStatus === "active" ||
    orgSettings?.subscriptionStatus === "trialing";

  const handleProvisionNumber = async () => {
    if (!orgId) return;
    setProvisioning(true);
    try {
      const response = await fetch("/api/twilio/provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: "CA" }),
      });
      const data = await response.json();

      if (!data.success) {
        toast.error(data.error || "Failed to get phone number");
        return;
      }

      const { updateDoc } = await import("firebase/firestore");
      await updateDoc(doc(db, "organizations", orgId), {
        twilioPhoneNumber: data.phoneNumber,
        twilioPhoneSid: data.sid,
      });

      toast.success(`Phone number assigned: ${data.phoneNumber}`);
      fetchSettings();
    } catch (err) {
      toast.error("Failed to provision phone number");
    } finally {
      setProvisioning(false);
    }
  };

  const handleSubscribe = async () => {
    if (!orgId || !profile?.email) return;
    setSubscribing(true);
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: orgId,
          email: profile.email,
        }),
      });
      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || "Failed to start checkout");
      }
    } catch (err) {
      toast.error("Failed to start checkout");
    } finally {
      setSubscribing(false);
    }
  };

  const handleManageBilling = async () => {
    if (!orgSettings?.stripeCustomerId) return;
    try {
      const response = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: orgSettings.stripeCustomerId,
        }),
      });
      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error("Failed to open billing portal");
      }
    } catch (err) {
      toast.error("Failed to open billing portal");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

      {/* Organization Info */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
          Organization
        </h2>
        <p className="text-lg font-semibold text-gray-900">
          {orgSettings?.name}
        </p>
        <p className="text-sm text-gray-500 mt-1">{profile?.email}</p>
      </div>

      {/* Plan & Billing */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
          Plan & Billing
        </h2>
        {isSubscribed ? (
          <div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-semibold text-gray-900">
                  KeepInTouch Pro
                </p>
                <p className="text-sm text-gray-500 mt-0.5">
                  $49/month — 500 SMS/month
                </p>
              </div>
              <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                {orgSettings?.subscriptionStatus === "active"
                  ? "Active"
                  : orgSettings?.subscriptionStatus}
              </span>
            </div>
            <button
              onClick={handleManageBilling}
              className="mt-4 text-sm text-brand-600 font-medium hover:underline"
            >
              Manage billing & invoices →
            </button>
          </div>
        ) : orgSettings?.subscriptionStatus === "past_due" ? (
          <div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-semibold text-gray-900">
                  KeepInTouch Pro
                </p>
                <p className="text-sm text-red-500 mt-0.5">
                  Payment failed — please update your payment method
                </p>
              </div>
              <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                Past Due
              </span>
            </div>
            <button
              onClick={handleManageBilling}
              className="mt-4 bg-red-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-red-700 transition"
            >
              Update Payment Method
            </button>
          </div>
        ) : (
          <div>
            <div className="bg-brand-50 border border-brand-200 rounded-lg p-4 mb-4">
              <p className="text-sm font-semibold text-brand-800">
                KeepInTouch Pro — $49/month
              </p>
              <p className="text-sm text-brand-600 mt-1">
                500 SMS/month • Dedicated phone number • Unlimited members •
                Message templates • Send history
              </p>
            </div>
            <button
              onClick={handleSubscribe}
              disabled={subscribing}
              className="w-full bg-brand-600 text-white py-3 rounded-lg text-sm font-semibold hover:bg-brand-700 transition disabled:opacity-50"
            >
              {subscribing ? "Redirecting to checkout..." : "Subscribe — $49/month"}
            </button>
          </div>
        )}
      </div>

      {/* Phone Number */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
          SMS Phone Number
        </h2>
        {orgSettings?.twilioPhoneNumber ? (
          <div>
            <p className="text-2xl font-bold text-gray-900 font-mono">
              {orgSettings.twilioPhoneNumber}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              All SMS messages are sent from this number
            </p>
          </div>
        ) : (
          <div>
            <p className="text-sm text-gray-500 mb-3">
              No phone number assigned yet. Get a dedicated number for your
              business.
            </p>
            <button
              onClick={handleProvisionNumber}
              disabled={provisioning}
              className="bg-brand-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-700 transition disabled:opacity-50"
            >
              {provisioning ? "Getting number..." : "Get Phone Number"}
            </button>
          </div>
        )}
      </div>

      {/* SMS Usage */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
          SMS Usage —{" "}
          {new Date().toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div className="flex items-end gap-2 mb-3">
          <span className="text-3xl font-bold text-gray-900">
            {currentUsage}
          </span>
          <span className="text-sm text-gray-500 mb-1">
            / {smsLimit} messages
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
          <div
            className={`h-3 rounded-full transition-all duration-500 ${
              usagePercent >= 90
                ? "bg-red-500"
                : usagePercent >= 70
                ? "bg-yellow-500"
                : "bg-brand-600"
            }`}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
        <p className="text-xs text-gray-400">
          {smsLimit - currentUsage} messages remaining this month
        </p>
      </div>
    </div>
  );
}