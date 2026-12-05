import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { Toaster } from "@/components/ui/sonner";
import { REVIEWER, SUBMITTERS } from "@/lib/server/seed-data";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
/** ClearPath's brand face, used inside ad previews only. */
const adFace = Bricolage_Grotesque({ variable: "--font-ad", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = {
  title: { default: "ClearPath Review", template: "%s · ClearPath Review" },
  description: "Change-aware marketing compliance review",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${adFace.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<header className="bar"><span className="brandmark"><i aria-hidden="true" />ClearPath Review</span></header>}>
          <AppBar reviewer={REVIEWER} submitters={SUBMITTERS} />
        </Suspense>
        {children}
        <Toaster position="bottom-right" theme="light" />
      </body>
    </html>
  );
}
