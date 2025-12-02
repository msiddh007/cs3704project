import { NextResponse } from 'next/server';

const DJANGO_URL = process.env.DJANGO_URL ?? 'http://localhost:8000';

export async function GET(req: Request) {
  const upstream = `${DJANGO_URL.replace(/\/$/, '')}/api/teacher/entries/`;
  const r = await fetch(upstream, {
    headers: { cookie: req.headers.get('cookie') ?? '' },
    cache: 'no-store',
  });

  if (!r.ok) {
    const text = await r.text().catch(() => '');
    return NextResponse.json({ error: 'Upstream error', body: text }, { status: 502 });
  }

  const raw = await r.json().catch(() => ({}));
  const list = Array.isArray(raw) ? raw
             : Array.isArray(raw?.entries) ? raw.entries
             : Array.isArray(raw?.results) ? raw.results
             : Array.isArray(raw?.data) ? raw.data
             : [];

  return NextResponse.json(list, { status: 200 });
}