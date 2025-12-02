export async function GET(request: Request) {
  const email = new URL(request.url).searchParams.get("email");

  if (!email) {
    return Response.json({ error: "Email is required" }, { status: 400 });
  }
  const baseUrl = process.env.DJANGO_API_URL;

  const resp = await fetch(`${baseUrl}/api/check-email?email=${encodeURIComponent(email)}`);
  const data = await resp.json();

  return Response.json(data);
}