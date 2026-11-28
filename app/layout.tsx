import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "AeroSaathi AI | Clean Air Workspace",
  description:
    "Plan your household routine around urban air quality, compare alternatives, and track completed clean air actions.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
