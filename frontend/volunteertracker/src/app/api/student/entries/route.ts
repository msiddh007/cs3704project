import { NextRequest, NextResponse } from 'next/server';

const DJANGO_BASE = process.env.DJANGO_API_URL || 'http://localhost:8000';

async function proxyToDjango(req: NextRequest) {
  const djangoUrl = `${DJANGO_BASE.replace(/\/$/, '')}/api/student/entries/`;

  const headers: Record<string, string> = {};
  for (const [k, v] of req.headers) {
    if (!v) continue;
    if (k.toLowerCase() === 'host') continue;
    headers[k] = v;
  }
  if (!headers['content-type'] && req.method !== 'GET') headers['content-type'] = 'application/json';
  const body = req.method === 'GET' ? undefined : await req.text().catch(() => undefined);

  const resp = await fetch(djangoUrl, {
    method: req.method,
    headers,
    body,
  });

  const text = await resp.text();
  const ct = resp.headers.get('content-type') || 'text/plain';
  const setCookie = resp.headers.get('set-cookie');

  let out: NextResponse;
  if (ct.includes('application/json')) {
    try {
      const json = text ? JSON.parse(text) : null;
      out = NextResponse.json(json, { status: resp.status });
    } catch {
      out = new NextResponse(text, { status: resp.status, headers: { 'content-type': ct } });
    }
  } else {
    out = new NextResponse(text, { status: resp.status, headers: { 'content-type': ct } });
  }

  if (setCookie) out.headers.set('set-cookie', setCookie);
  return out;
}

export async function GET(req: NextRequest) { return proxyToDjango(req); }
export async function POST(req: NextRequest) { return proxyToDjango(req); }