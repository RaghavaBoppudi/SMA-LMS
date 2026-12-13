import type { Metadata } from "next";
import { Toaster } from "@/components/client";
import { DemoBar } from "@/components/DemoBar";
import { isMock } from "@/lib/data";
import "@/styles/icons.css";
import "@/styles/theme.css";
import "@/styles/styles.css";
import "@/styles/app.css";

export const metadata: Metadata = { title: "SMELearn", description: "SMATech's course portal" };

// Applies the saved theme before first paint (dark is the default).
const THEME = `try{var p=localStorage.getItem("smelearn-theme")||"dark";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap" />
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
