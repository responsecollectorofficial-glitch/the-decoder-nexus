import { NextRequest, NextResponse } from "next/server";
import {
  getGlobalApiUsage,
  resetGlobalApiUsage,
  type UsageProvider,
} from "@/lib/usage-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const usage = await getGlobalApiUsage();
  const status = usage.dbError ? 500 : 200;
  return NextResponse.json(usage, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { provider?: string };
    const provider = body.provider;
    if (provider !== "gemini" && provider !== "tavily" && provider !== "serper") {
      return NextResponse.json(
        { ok: false, error: "Invalid provider." },
        { status: 400 }
      );
    }

    const res = await resetGlobalApiUsage(provider as UsageProvider);
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: res.error }, { status: 500 });
    }

    const usage = await getGlobalApiUsage();
    return NextResponse.json(
      { ok: true, usage },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed request." },
      { status: 400 }
    );
  }
}
