import { NextRequest, NextResponse } from "next/server";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Initialize Firebase Admin (server-side)
if (getApps().length === 0) {
  initializeApp({
    credential: cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

const adminDb = getFirestore();

// SMS sending API route
// Uses org-specific Twilio phone number from Firestore

export async function POST(req: NextRequest) {
  try {
    const { to, body, organizationId } = await req.json();

    if (!to || !body || !organizationId) {
      return NextResponse.json(
        { success: false, error: "Missing 'to', 'body', or 'organizationId'" },
        { status: 400 }
      );
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;

    if (!accountSid || !authToken) {
      // Mock mode: Twilio not configured
      console.log(`[SMS Mock] To: ${to} | Body: ${body}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return NextResponse.json({
        success: true,
        messageId: `mock_${Date.now()}`,
        mock: true,
      });
    }

    // Get org's phone number and SMS usage from Firestore
    const orgDoc = await adminDb
      .collection("organizations")
      .doc(organizationId)
      .get();

    if (!orgDoc.exists) {
      return NextResponse.json(
        { success: false, error: "Organization not found" },
        { status: 404 }
      );
    }

    const orgData = orgDoc.data()!;
    const fromNumber = orgData.twilioPhoneNumber;

    if (!fromNumber) {
      // No number provisioned yet — mock mode
      console.log(`[SMS Mock - No number] To: ${to} | Body: ${body}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return NextResponse.json({
        success: true,
        messageId: `mock_${Date.now()}`,
        mock: true,
      });
    }

    // Check SMS limit (500/month)
    const smsLimit = orgData.smsLimit || 500;
    const currentMonth = new Date().toISOString().slice(0, 7); // "2026-03"
    const smsUsage = orgData.smsUsage || {};
    const currentUsage = smsUsage[currentMonth] || 0;

    if (currentUsage >= smsLimit) {
      return NextResponse.json(
        {
          success: false,
          error: `SMS limit reached (${smsLimit}/month). Upgrade your plan for more.`,
          limitReached: true,
        },
        { status: 429 }
      );
    }

    // Send via Twilio
    const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;

    const response = await fetch(twilioUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization:
          "Basic " +
          Buffer.from(`${accountSid}:${authToken}`).toString("base64"),
      },
      body: new URLSearchParams({
        To: to,
        From: fromNumber,
        Body: body,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { success: false, error: data.message || "Twilio error" },
        { status: 500 }
      );
    }

    // Increment SMS usage counter
    await adminDb
      .collection("organizations")
      .doc(organizationId)
      .update({
        [`smsUsage.${currentMonth}`]: currentUsage + 1,
      });

    return NextResponse.json({
      success: true,
      messageId: data.sid,
      mock: false,
      usage: {
        used: currentUsage + 1,
        limit: smsLimit,
      },
    });
  } catch (error: any) {
    console.error("SMS send error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal error" },
      { status: 500 }
    );
  }
}