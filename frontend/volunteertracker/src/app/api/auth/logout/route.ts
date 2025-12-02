import { NextRequest, NextResponse } from 'next/server';

const DJANGO_BASE = process.env.DJANGO_API_URL || 'http://localhost:8000';

async function proxyPost(req: NextRequest, djangoPath: string) {
  try {
    const body = await req.json().catch(() => null);

    const forwarded: Record<string, string> = {};
    for (const [k, v] of req.headers) {
      if (!v) continue;
      if (k.toLowerCase() === 'host') continue;
      forwarded[k] = v;
    }
    forwarded['content-type'] = 'application/json';

    const djangoUrl = `${DJANGO_BASE.replace(/\/$/, '')}${djangoPath}`;

    const resp = await fetch(djangoUrl, {
      method: 'POST',
      headers: forwarded,
      body: JSON.stringify(body),
    });

    const text = await resp.text();
    const ct = resp.headers.get('content-type') || '';

    if (ct.includes('application/json')) {
      try {
        const data = JSON.parse(text);
        return NextResponse.json(data, { status: resp.status });
      } catch {
        return NextResponse.json({ message: 'Invalid JSON from upstream', raw: text }, { status: resp.status });
      }
    }

    return new NextResponse(text, { status: resp.status, headers: { 'content-type': ct || 'text/plain' } });
  } catch (err) {
    return NextResponse.json({ message: 'Proxy error', detail: String(err) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return proxyPost(req, '/api/auth/logout/');
}