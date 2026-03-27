// Member status types
export type MemberStatus = "trial" | "active" | "inactive";

// Core data types
export interface Member {
  id: string;
  organizationId: string;
  name: string;
  phone: string;
  email?: string;
  status: MemberStatus;
  lastVisit: Date | null;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Message {
  id: string;
  organizationId: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  content: string;
  sentAt: Date;
  status: "sent" | "failed" | "pending";
}

export interface Template {
  id: string;
  organizationId: string;
  title: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Organization {
  id: string;
  name: string;
  ownerUid: string;
  twilioPhoneNumber?: string;
  twilioPhoneSid?: string;
  smsLimit: number;
  smsUsage: Record<string, number>; // { "2026-03": 42, "2026-04": 15 }
  createdAt: Date;
}

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  organizationId: string;
  role: "owner" | "staff";
  createdAt: Date;
}