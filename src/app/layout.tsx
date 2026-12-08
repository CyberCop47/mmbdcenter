import type { Metadata } from "next";
import { Red_Rose } from "next/font/google";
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
    <html lang="en" className={redRose.variable}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
