import type { Metadata } from "next";
import { LandingHub } from "@/components/LandingHub";
import { BRAND } from "@/lib/constants";

export const metadata: Metadata = {
  title: `${BRAND.name} — Platform Hub & Desktop (Pro)`,
  description:
    "Official architecture showcase for The Decoder™ Nexus Desktop (Pro) local forensic engine and Web (Lite) public-record intelligence unit.",
};

export default function HubPage() {
  return <LandingHub />;
}
