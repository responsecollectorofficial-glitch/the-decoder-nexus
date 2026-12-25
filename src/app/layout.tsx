import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND } from "@/lib/constants";

const CANONICAL_ORIGIN = "https://thedecodernexus.vercel.app";
const gscVerificationToken =
  process.env.GOOGLE_SITE_VERIFICATION?.trim() ||
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() ||
  "";

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_ORIGIN),
  title: `${BRAND.name} — ${BRAND.subtitle}`,
  description:
    "Authoritative digital investigation and public record intelligence workspace powered by Boolean OR query bundling, dual-provider search failover, and verbatim proof extraction.",
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    url: CANONICAL_ORIGIN,
    title: `${BRAND.name} — ${BRAND.subtitle}`,
    description:
      "Authoritative digital investigation and public record intelligence workspace powered by Boolean OR query bundling, dual-provider search failover, and verbatim proof extraction.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  // TODO: Set GOOGLE_SITE_VERIFICATION in Vercel env vars once obtained from Google Search Console.
  ...(gscVerificationToken
    ? {
        verification: {
          google: gscVerificationToken,
        },
      }
    : {}),
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND.name,
  url: CANONICAL_ORIGIN,
  description:
    "Authoritative digital investigation and public record intelligence workspace powered by Boolean OR query bundling, dual-provider search failover, and verbatim proof extraction.",
  publisher: {
    "@type": "Organization",
    name: "The Decoder™ Media Network",
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#FAF9F6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="light"
      style={{ colorScheme: "light" }}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..700;1,6..72,400..700&display=swap"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
      </head>
      <body className="font-sans bg-paper text-ink antialiased min-h-screen flex flex-col">
        {children}
      </body>
    </html>
  );
}
