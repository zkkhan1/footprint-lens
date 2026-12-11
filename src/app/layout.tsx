import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Footprint Lens — Digital Footprint & Privacy Self-Audit",
  description:
    "Analyze public digital footprints across emails, phone numbers, usernames, and personal platform data exports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">{children}</body>
    </html>
  );
}
