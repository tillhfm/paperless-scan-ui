import { errorResponse, scanner } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Geräte und ihre echten Parameter — Grundlage für die Scan-Optionen. */
export async function GET() {
  try {
    return Response.json(await scanner().context());
  } catch (error) {
    return errorResponse(error);
  }
}

/** Gerätecache leeren, falls der Scanner erst nach dem Start auftaucht. */
export async function DELETE() {
  try {
    await scanner().resetContext();
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
