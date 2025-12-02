import { NextRequest, NextResponse } from 'next/server';

const DJANGO_BASE = process.env.DJANGO_API_URL || 'http://localhost:8000';

async function proxyToDjango(req: NextRequest) {
  const djangoUrl = `${DJANGO_BASE.replace(/\/$/, '')}/api/auth/session/`;

  const headers: Record<string, string> = {};
  for (const [k, v] of req.headers) {
    if (!v) continue;
    if (k.toLowerCase() === 'host') continue;
    headers[k] = v;
  }

  const resp = await fetch(djangoUrl, {
    method: 'GET',
    headers,
  });

  const text = await resp.text();
  const ct = resp.headers.get('content-type') || 'text/plain';
  const setCookie = resp.headers.get('set-cookie');

  let out: NextResponse;
  if (ct.includes('application/json')) {
    try {
      out = NextResponse.json(text ? JSON.parse(text) : null, { status: resp.status });
    } catch {
      out = NextResponse.json({ message: text }, { status: resp.status });
    }
  } else {
    out = new NextResponse(text, { status: resp.status, headers: { 'content-type': ct } });
  }

  if (setCookie) out.headers.set('set-cookie', setCookie);
  return out;
}

export async function GET(req: NextRequest) {
  return proxyToDjango(req);
}


