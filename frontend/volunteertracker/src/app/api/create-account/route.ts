'use server';

import { NextResponse } from 'next/server';

/**
 * Proxy route to forward signup requests from the Next.js frontend to the Django backend.
 *
 * POST /api/create-account/
 * Body JSON: {
 *   email: string,
 *   password: string,
 *   first_name?: string,
 *   last_name?: string,
 *   grade_level?: number | null,
 *   phone?: string
 * }
 *
 * Environment:
 * - DJANGO_API_URL (preferred) OR BACKEND_URL OR NEXT_PUBLIC_BACKEND_URL
 *   e.g. DJANGO_API_URL=http://localhost:8000
 *
 * Notes:
 * - This route validates presence of email/password and returns 400 if missing.
 * - It forwards the request body (including the new form fields) to the Django endpoint
 *   at {DJANGO_API_URL}/api/create-account/.
 * - Any cookies sent from the client will be forwarded to the backend (useful if your backend relies on session/csrf via cookies).
 * - Backend response body and status are proxied back to the client.
 * - On network errors, this returns 502.
 */

const getBackendBase = () => {
  const fromEnv =
    (process.env.DJANGO_API_URL && process.env.DJANGO_API_URL.replace(/\/+$/, '')) ||
    (process.env.BACKEND_URL && process.env.BACKEND_URL.replace(/\/+$/, '')) ||
    (process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.replace(/\/+$/, '')) ||
    'http://localhost:8000';
  return fromEnv;
};

function sanitizeStringField(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const s = value.trim();
  return s.length > 0 ? s : undefined;
}

function sanitizeGradeField(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return undefined;
    const n = Number(trimmed);
    if (Number.isFinite(n) && Number.isInteger(n)) return n;
  }
  return undefined;
}

export async function POST(request: Request) {
  try {
    const payload = await request.json().catch(() => null);

    if (!payload || typeof payload !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    // Required fields
    const emailRaw = (payload as any).email;
    const passwordRaw = (payload as any).password;

    const email = sanitizeStringField(emailRaw);
    const password = typeof passwordRaw === 'string' && passwordRaw.length > 0 ? passwordRaw : undefined;

    if (!email || !password) {
      return NextResponse.json({ error: 'email and password are required' }, { status: 400 });
    }

    // Optional fields from the new form
    const first_name = sanitizeStringField((payload as any).first_name);
    const last_name = sanitizeStringField((payload as any).last_name);
    const phone = sanitizeStringField((payload as any).phone);
    const grade_level_raw = (payload as any).grade_level;
    const grade_level = sanitizeGradeField(grade_level_raw);

    // Build body to forward — only include fields that have defined values (allow explicit null for grade_level)
    const forwardBody: Record<string, any> = {
      email: email,
      password: password,
    };
    if (first_name !== undefined) forwardBody.first_name = first_name;
    if (last_name !== undefined) forwardBody.last_name = last_name;
    if (phone !== undefined) forwardBody.phone = phone;
    // grade_level can be number, null, or omitted
    if (grade_level !== undefined) forwardBody.grade_level = grade_level;

    const backendBase = getBackendBase();
    const targetUrl = `${backendBase}/api/create-account/`;

    // Forward client's cookies (if any) — useful for CSRF/session handling on the backend
    const forwardHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const cookie = request.headers.get('cookie');
    if (cookie) forwardHeaders['cookie'] = cookie;

    // Server-side fetch to Django backend
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: forwardHeaders,
      body: JSON.stringify(forwardBody),
    });

    // Attempt to parse JSON; if not JSON return text under message
    const backendBody = await resp.json().catch(async () => {
      const text = await resp.text().catch(() => '');
      return text ? { message: text } : {};
    });

    return NextResponse.json(backendBody, { status: resp.status });
  } catch (err) {
    // Log server-side error for debugging (avoid logging passwords)
    // eslint-disable-next-line no-console
    console.error('Error proxying create-account:', err);
    return NextResponse.json({ error: 'Bad gateway' }, { status: 502 });
  }
}

export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}