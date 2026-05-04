import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThreadPilot",
  description: "AI-assisted conversation state briefs for pasted email threads"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
