import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  alternates: {
    canonical: "/lite",
  },
};

export default function LitePage() {
  return <AppShell />;
}
