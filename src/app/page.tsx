import type { Metadata } from "next";
import { LandingHub } from "@/components/LandingHub";
import { BRAND } from "@/lib/constants";

export const metadata: Metadata = {
  title: `${BRAND.name} — Platform Hub & Desktop (Pro)`,
  description:
    "Official hub for The Decoder™ Nexus Desktop (Pro) local forensic engine and Web (Lite) public-record intelligence unit.",
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return <LandingHub />;
}
