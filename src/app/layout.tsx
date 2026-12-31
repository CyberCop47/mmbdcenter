import type { Metadata } from "next";
import { Red_Rose } from "next/font/google";
import Script from "next/script";
import { Suspense } from "react";
import NavigationProgress from "@/components/universal/navigation-progress";
import { PriceVisibilityProvider } from "@/components/universal/price-visibility-provider";
import { SiteBrandingProvider } from "@/components/universal/site-branding-provider";
import {
  ThemeProvider,
  themeStorageKey,
} from "@/components/universal/theme-provider";
import "./globals.css";

const redRose = Red_Rose({
  weight: "700",
  subsets: ["latin"],
  variable: "--font-red-rose-face",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Nitrous Auto",
  description: "Internal car dealership management",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={redRose.variable} suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        <Script id="theme-init" strategy="beforeInteractive">
          {`try { document.documentElement.dataset.theme = localStorage.getItem("${themeStorageKey}") === "light" ? "light" : "dark"; } catch { document.documentElement.dataset.theme = "dark"; }`}
        </Script>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <ThemeProvider>
          <SiteBrandingProvider>
            <PriceVisibilityProvider>{children}</PriceVisibilityProvider>
          </SiteBrandingProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
