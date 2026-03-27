import type { Metadata } from "next";
import { AuthProvider } from "@/hooks/useAuth";
import { Toaster } from "react-hot-toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "KeepInTouch - Member Communication Made Simple",
  description:
    "A simple CRM for membership-based businesses. Keep in touch with your members via SMS.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 min-h-screen">
        <AuthProvider>
          {children}
          <Toaster position="top-right" />
        </AuthProvider>
      </body>
    </html>
  );
}
