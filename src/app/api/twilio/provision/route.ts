import { NextRequest, NextResponse } from "next/server";

// Provision a new Twilio phone number for an organization
// Called during signup or when an org needs a number

export async function POST(req: NextRequest) {
  try {
    const { country = "CA", areaCode } = await req.json();

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;

    if (!accountSid || !authToken) {
      return NextResponse.json(
        { success: false, error: "Twilio not configured" },
        { status: 500 }
      );
    }

    const authHeader =
      "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    // Step 1: Search for available phone numbers
    const countryCode = country === "CA" ? "CA" : "US";
    let searchUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/AvailablePhoneNumbers/${countryCode}/Local.json?SmsEnabled=true&Limit=1`;
    if (areaCode) {
      searchUrl += `&AreaCode=${areaCode}`;
    }

    const searchResponse = await fetch(searchUrl, {
      headers: { Authorization: authHeader },
    });

    const searchData = await searchResponse.json();

    if (
      !searchResponse.ok ||
      !searchData.available_phone_numbers ||
      searchData.available_phone_numbers.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "No phone numbers available in this area",
        },
        { status: 404 }
      );
    }

    const phoneNumber = searchData.available_phone_numbers[0].phone_number;

    // Step 2: Purchase the phone number
    const purchaseResponse = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: authHeader,
        },
        body: new URLSearchParams({
          PhoneNumber: phoneNumber,
          FriendlyName: "KeepInTouch",
        }),
      }
    );

    const purchaseData = await purchaseResponse.json();

    if (!purchaseResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          error: purchaseData.message || "Failed to purchase number",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      phoneNumber: purchaseData.phone_number,
      sid: purchaseData.sid,
      friendlyName: purchaseData.friendly_name,
    });
  } catch (error: any) {
    console.error("Phone provision error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal error" },
      { status: 500 }
    );
  }
}