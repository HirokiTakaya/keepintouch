import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  Timestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import type {
  Member,
  Message,
  Template,
  Organization,
  UserProfile,
  MemberStatus,
} from "@/types";

// ============================================================
// Organization
// ============================================================

export async function createOrganization(
  name: string,
  ownerUid: string
): Promise<string> {
  const ref = await addDoc(collection(db, "organizations"), {
    name,
    ownerUid,
    smsLimit: 500,
    smsUsage: {},
    createdAt: Timestamp.now(),
  });
  return ref.id;
}

export async function getOrganization(
  orgId: string
): Promise<Organization | null> {
  const snap = await getDoc(doc(db, "organizations", orgId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: snap.id,
    name: data.name,
    ownerUid: data.ownerUid,
    twilioPhoneNumber: data.twilioPhoneNumber || undefined,
    twilioPhoneSid: data.twilioPhoneSid || undefined,
    smsLimit: data.smsLimit || 500,
    smsUsage: data.smsUsage || {},
    createdAt: data.createdAt.toDate(),
  };
}

// ============================================================
// User Profile
// ============================================================

export async function createUserProfile(profile: {
  uid: string;
  email: string;
  name: string;
  organizationId: string;
  role: "owner" | "staff";
}): Promise<void> {
  await setDoc(doc(db, "users", profile.uid), {
    ...profile,
    createdAt: Timestamp.now(),
  });
}

export async function getUserProfile(
  uid: string
): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid: snap.id,
    email: data.email,
    name: data.name,
    organizationId: data.organizationId,
    role: data.role,
    createdAt: data.createdAt.toDate(),
  };
}

// ============================================================
// Members
// ============================================================

export async function getMembers(orgId: string): Promise<Member[]> {
  const q = query(
    collection(db, "organizations", orgId, "members"),
    orderBy("name", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      organizationId: orgId,
      name: data.name,
      phone: data.phone,
      email: data.email || "",
      status: data.status as MemberStatus,
      lastVisit: data.lastVisit ? data.lastVisit.toDate() : null,
      notes: data.notes || "",
      createdAt: data.createdAt.toDate(),
      updatedAt: data.updatedAt.toDate(),
    };
  });
}

export async function getMembersByStatus(
  orgId: string,
  status: MemberStatus
): Promise<Member[]> {
  const q = query(
    collection(db, "organizations", orgId, "members"),
    where("status", "==", status),
    orderBy("name", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      organizationId: orgId,
      name: data.name,
      phone: data.phone,
      email: data.email || "",
      status: data.status as MemberStatus,
      lastVisit: data.lastVisit ? data.lastVisit.toDate() : null,
      notes: data.notes || "",
      createdAt: data.createdAt.toDate(),
      updatedAt: data.updatedAt.toDate(),
    };
  });
}

export async function addMember(
  orgId: string,
  member: Omit<Member, "id" | "organizationId" | "createdAt" | "updatedAt">
): Promise<string> {
  const now = Timestamp.now();
  const ref = await addDoc(collection(db, "organizations", orgId, "members"), {
    name: member.name,
    phone: member.phone,
    email: member.email || "",
    status: member.status,
    lastVisit: member.lastVisit ? Timestamp.fromDate(member.lastVisit) : null,
    notes: member.notes || "",
    createdAt: now,
    updatedAt: now,
  });
  return ref.id;
}

export async function updateMember(
  orgId: string,
  memberId: string,
  updates: Partial<Pick<Member, "name" | "phone" | "email" | "status" | "lastVisit" | "notes">>
): Promise<void> {
  const updateData: Record<string, unknown> = {
    ...updates,
    updatedAt: Timestamp.now(),
  };
  if (updates.lastVisit) {
    updateData.lastVisit = Timestamp.fromDate(updates.lastVisit);
  }
  await updateDoc(
    doc(db, "organizations", orgId, "members", memberId),
    updateData
  );
}

export async function deleteMember(
  orgId: string,
  memberId: string
): Promise<void> {
  await deleteDoc(doc(db, "organizations", orgId, "members", memberId));
}

// ============================================================
// Messages (SMS Log)
// ============================================================

export async function logMessage(
  orgId: string,
  message: Omit<Message, "id" | "organizationId">
): Promise<string> {
  const ref = await addDoc(
    collection(db, "organizations", orgId, "messages"),
    {
      memberId: message.memberId,
      memberName: message.memberName,
      memberPhone: message.memberPhone,
      content: message.content,
      sentAt: Timestamp.fromDate(message.sentAt),
      status: message.status,
    }
  );
  return ref.id;
}

export async function getMessages(orgId: string): Promise<Message[]> {
  const q = query(
    collection(db, "organizations", orgId, "messages"),
    orderBy("sentAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      organizationId: orgId,
      memberId: data.memberId,
      memberName: data.memberName,
      memberPhone: data.memberPhone,
      content: data.content,
      sentAt: data.sentAt.toDate(),
      status: data.status,
    };
  });
}

export async function getMessagesByMember(
  orgId: string,
  memberId: string
): Promise<Message[]> {
  const q = query(
    collection(db, "organizations", orgId, "messages"),
    where("memberId", "==", memberId),
    orderBy("sentAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      organizationId: orgId,
      memberId: data.memberId,
      memberName: data.memberName,
      memberPhone: data.memberPhone,
      content: data.content,
      sentAt: data.sentAt.toDate(),
      status: data.status,
    };
  });
}

// ============================================================
// Templates
// ============================================================

export async function getTemplates(orgId: string): Promise<Template[]> {
  const q = query(
    collection(db, "organizations", orgId, "templates"),
    orderBy("title", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      organizationId: orgId,
      title: data.title,
      body: data.body,
      createdAt: data.createdAt.toDate(),
      updatedAt: data.updatedAt.toDate(),
    };
  });
}

export async function addTemplate(
  orgId: string,
  template: { title: string; body: string }
): Promise<string> {
  const now = Timestamp.now();
  const ref = await addDoc(
    collection(db, "organizations", orgId, "templates"),
    {
      title: template.title,
      body: template.body,
      createdAt: now,
      updatedAt: now,
    }
  );
  return ref.id;
}

export async function updateTemplate(
  orgId: string,
  templateId: string,
  updates: { title?: string; body?: string }
): Promise<void> {
  await updateDoc(
    doc(db, "organizations", orgId, "templates", templateId),
    {
      ...updates,
      updatedAt: Timestamp.now(),
    }
  );
}

export async function deleteTemplate(
  orgId: string,
  templateId: string
): Promise<void> {
  await deleteDoc(
    doc(db, "organizations", orgId, "templates", templateId)
  );
}