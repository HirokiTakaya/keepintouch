// SMS Service Client
// Calls the server-side API route which handles Twilio
// If Twilio is not configured, the API route falls back to mock mode

export interface SMSResult {
  success: boolean;
  messageId?: string;
  error?: string;
  mock?: boolean;
  limitReached?: boolean;
  usage?: { used: number; limit: number };
}

export async function sendSMS(
  to: string,
  body: string,
  organizationId: string
): Promise<SMSResult> {
  const response = await fetch("/api/sms/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to, body, organizationId }),
  });

  const data = await response.json();
  return data;
}

// Bulk send: sends SMS to multiple members sequentially
// Returns results for each member
export interface BulkSMSResult {
  memberId: string;
  memberName: string;
  result: SMSResult;
}

export async function sendBulkSMS(
  members: { id: string; name: string; phone: string }[],
  body: string,
  organizationId: string,
  onProgress?: (completed: number, total: number) => void
): Promise<BulkSMSResult[]> {
  const results: BulkSMSResult[] = [];

  for (let i = 0; i < members.length; i++) {
    const member = members[i];
    const result = await sendSMS(member.phone, body, organizationId);

    results.push({
      memberId: member.id,
      memberName: member.name,
      result,
    });

    onProgress?.(i + 1, members.length);

    // Stop if we hit the SMS limit
    if (result.limitReached) {
      // Mark remaining members as failed
      for (let j = i + 1; j < members.length; j++) {
        results.push({
          memberId: members[j].id,
          memberName: members[j].name,
          result: {
            success: false,
            error: "SMS limit reached",
            limitReached: true,
          },
        });
      }
      onProgress?.(members.length, members.length);
      break;
    }

    // Small delay between sends to avoid rate limiting
    if (i < members.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return results;
}