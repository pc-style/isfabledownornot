import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://isfabledownornot.vercel.app"),
  title: "Is Fable already down?",
  description:
    "Live monitor that pings claude-fable-5 through the Pioneer API every 3 minutes and reports whether Anthropic's Claude Fable 5 is already down again.",
  openGraph: {
    title: "Is Fable already down?",
    description:
      "Pings claude-fable-5 every 3 minutes. One question, one answer.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Is Fable already down?",
    description:
      "Pings claude-fable-5 every 3 minutes. One question, one answer.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
