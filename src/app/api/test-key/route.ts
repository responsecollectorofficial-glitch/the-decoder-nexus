import { NextRequest, NextResponse } from "next/server";
import type { KeyTestRequest, KeyTestResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 20;

const TEST_TIMEOUT_MS = 10000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  let body: KeyTestRequest;
  try {
    body = (await req.json()) as KeyTestRequest;
  } catch {
    return NextResponse.json<KeyTestResponse>(
      { ok: false, provider: "gemini", message: "Invalid request payload." },
      { status: 400 }
    );
  }

  const provider = body.provider;
  const userKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const serverFallback =
    provider === "gemini"
      ? (process.env.GEMINI_API_KEY?.trim() ?? "")
      : provider === "tavily"
        ? (process.env.TAVILY_API_KEY?.trim() ?? "")
        : provider === "serper"
          ? (process.env.SERPER_API_KEY?.trim() ?? "")
          : "";
  const apiKey = userKey || serverFallback;

  if (!apiKey) {
    return NextResponse.json<KeyTestResponse>(
      { ok: false, provider, message: "Please paste an API key before testing." },
      { status: 400 }
    );
  }

  try {
    if (provider === "gemini") {
      // Metadata check — burns zero generation tokens
      const res = await fetchWithTimeout(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview",
        {
          method: "GET",
          headers: {
            "x-goog-api-key": apiKey,
          },
        }
      );

      if (res.ok) {
        return NextResponse.json<KeyTestResponse>({
          ok: true,
          provider,
          statusCode: res.status,
          message: "Gemini 3 Flash key verified (0 tokens used).",
        });
      }

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return NextResponse.json<KeyTestResponse>({
          ok: false,
          provider,
          statusCode: res.status,
          message: `Gemini rejected this key (HTTP ${res.status}). Confirm it is an active Google AI Studio key.`,
        });
      }

      return NextResponse.json<KeyTestResponse>({
        ok: false,
        provider,
        statusCode: res.status,
        message: `Gemini returned HTTP ${res.status}. Please retry shortly.`,
      });
    }

    if (provider === "tavily") {
      // Zero-credit usage endpoint check
      const res = await fetchWithTimeout("https://api.tavily.com/usage", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          key?: { usage?: number; limit?: number | null };
          account?: { plan_usage?: number; plan_limit?: number | null };
        };
        const usage = data.key?.usage ?? data.account?.plan_usage;
        const limit = data.key?.limit ?? data.account?.plan_limit;
        const detail =
          typeof usage === "number" && typeof limit === "number"
            ? ` Account reports ${usage}/${limit} credits used.`
            : "";
        return NextResponse.json<KeyTestResponse>({
          ok: true,
          provider,
          statusCode: res.status,
          message: `Tavily key verified (0 credits used).${detail}`,
        });
      }

      if (res.status === 401 || res.status === 403) {
        return NextResponse.json<KeyTestResponse>({
          ok: false,
          provider,
          statusCode: res.status,
          message: `Tavily rejected this key (HTTP ${res.status}). Ensure it starts with tvly-.`,
        });
      }

      if (res.status === 429 || res.status === 432 || res.status === 433) {
        return NextResponse.json<KeyTestResponse>({
          ok: false,
          provider,
          statusCode: res.status,
          message: `Tavily key is valid but throttled or at its usage limit (HTTP ${res.status}).`,
        });
      }

      return NextResponse.json<KeyTestResponse>({
        ok: false,
        provider,
        statusCode: res.status,
        message: `Tavily returned HTTP ${res.status}.`,
      });
    }

    if (provider === "serper") {
      // Lightweight single-result check (consumes 1 Serper credit)
      const res = await fetchWithTimeout("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey,
        },
        body: JSON.stringify({ q: "status check", num: 1 }),
      });

      if (res.ok) {
        return NextResponse.json<KeyTestResponse>({
          ok: true,
          provider,
          statusCode: res.status,
          message: "Serper.dev key verified (1 test credit used).",
        });
      }

      if (res.status === 401 || res.status === 403) {
        return NextResponse.json<KeyTestResponse>({
          ok: false,
          provider,
          statusCode: res.status,
          message: `Serper.dev rejected this key (HTTP ${res.status}).`,
        });
      }

      if (res.status === 429) {
        return NextResponse.json<KeyTestResponse>({
          ok: false,
          provider,
          statusCode: res.status,
          message: "Serper.dev rate limit or quota exceeded (HTTP 429).",
        });
      }

      return NextResponse.json<KeyTestResponse>({
        ok: false,
        provider,
        statusCode: res.status,
        message: `Serper.dev returned HTTP ${res.status}.`,
      });
    }

    return NextResponse.json<KeyTestResponse>(
      { ok: false, provider, message: "Unknown provider." },
      { status: 400 }
    );
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return NextResponse.json<KeyTestResponse>({
      ok: false,
      provider,
      message: isAbort
        ? "Key validation timed out after 10s."
        : "Network error while contacting provider.",
    });
  }
}
