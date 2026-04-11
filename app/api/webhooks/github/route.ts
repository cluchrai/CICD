export async function POST(req: Request) {
  const body = await req.json().catch(() => null);

  console.log("🔥 GitHub webhook received");
  console.log(body);

  return new Response("ok", { status: 200 });
}