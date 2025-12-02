/**
 * POST /api/verify -> forwards JSON to Django verify endpoint.
 * Set DJANGO_API_URL in .env.local (e.g. https://django.example.com)
 */

import { NextRequest, NextResponse } from "next/server";

const DJANGO_BASE = process.env.DJANGO_API_URL || "http://localhost:8000";

async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
    }
    if (!("log_id" in body) || !("status" in body)) {
      return NextResponse.json({ message: "log_id and status are required" }, { status: 400 });
    }

    // Forward headers except Host
    const forwarded: Record<string, string> = {};
    for (const [k, v] of req.headers) {
      if (!v) continue;
      if (k.toLowerCase() === "host") continue;
      forwarded[k] = v;
    }
    forwarded["content-type"] = "application/json";

    // Forward to the single Django endpoint that handles both approve and reject.
    const djangoUrl = `${DJANGO_BASE.replace(/\/$/, "")}/api/teacher/verify/`;
    const resp = await fetch(djangoUrl, {
      method: "POST",
      headers: forwarded,
      body: JSON.stringify(body),
    });

    const text = await resp.text();
    const ct = resp.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      try {
        return NextResponse.json(JSON.parse(text), { status: resp.status });
      } catch {
        return NextResponse.json({ message: "Invalid JSON from upstream", raw: text }, { status: resp.status });
      }
    }
    return new NextResponse(text, { status: resp.status, headers: { "content-type": ct || "text/plain" } });
  } catch (err) {
    return NextResponse.json({ message: "Proxy error", detail: String(err) }, { status: 500 });
  }
}

export { POST };