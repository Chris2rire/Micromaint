import { sql } from "@/lib/db";

// Sonde de santé pour Docker : vérifie que la base répond.
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await sql`select 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
