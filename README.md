# KeepInTouch

A simple CRM for membership-based businesses. Keep in touch with your members via SMS.

## Features (Phase 1)

1. **Member List** — View all members with name, phone, status, last visit
2. **Send SMS** — Send a message to any member with one tap
3. **Message Editor** — Edit messages before sending
4. **Templates** — Save frequently used messages
5. **Message History** — Track all sent messages
6. **Filters** — Filter by Trial / Active / Inactive

## Tech Stack

- **Frontend:** Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Database:** Firebase Firestore
- **Auth:** Firebase Auth (email/password)
- **Deploy:** Vercel
- **SMS:** Mock (Phase 1) → Twilio/etc (Phase 2)

## Getting Started

### 1. Clone and install

```bash
git clone <your-repo-url>
cd keepintouch
npm install
```

### 2. Create a Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Create a new project
3. Enable **Authentication** → Email/Password
4. Enable **Cloud Firestore**
5. Copy your Firebase config

### 3. Set up environment variables

```bash
cp .env.local.example .env.local
```

Fill in your Firebase config values in `.env.local`.

### 4. Deploy Firestore rules

```bash
firebase deploy --only firestore:rules
```

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 6. Deploy to Vercel

```bash
vercel
```

Add your environment variables in Vercel dashboard → Settings → Environment Variables.

## Firestore Structure

```
users/{uid}
  - email, name, organizationId, role

organizations/{orgId}
  - name, ownerUid

organizations/{orgId}/members/{memberId}
  - name, phone, email, status, lastVisit, notes

organizations/{orgId}/messages/{messageId}
  - memberId, memberName, memberPhone, content, sentAt, status

organizations/{orgId}/templates/{templateId}
  - title, body
```

## Roadmap

- **Phase 1:** Core 6 features (current)
- **Phase 2:** Real SMS integration (Twilio)
- **Phase 3:** Stripe billing, landing page, general availability
