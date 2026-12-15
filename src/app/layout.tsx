import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import { Toaster } from "@/components/client";
import { DemoBar } from "@/components/DemoBar";
import { isMock } from "@/lib/data";
import "@/styles/icons.css";
import "@/styles/theme.css";
import "@/styles/styles.css";
import "@/styles/app.css";

// Self-hosted, with a size-matched fallback, so text does not jump when the font arrives.
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = { title: "SMELearn", description: "SMATech's course portal" };

// Applies the saved theme before first paint (light is the default).
const THEME = `try{var p=localStorage.getItem("smelearn-theme")||"light";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        {children}
        <Toaster />
        {isMock() && <DemoBar />}
      </body>
    </html>
  );
}
