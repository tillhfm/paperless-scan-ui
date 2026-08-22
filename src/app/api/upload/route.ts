import { errorResponse, paperlessFor, requireAccount, scanner } from "@/lib/server";
import type { UploadMetadata } from "@/lib/paperless";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type UploadBody = {
  account: string;
  file: string;
  metadata?: UploadMetadata;
};

/**
 * Holt die Scandatei aus scanservjs und schiebt sie an Paperless.
 *
 * Gibt nur die Task-UUID zurück; auf das Ergebnis wartet der Client über
 * /api/upload/status. Ein einziger Request, der minutenlang offen bleibt,
 * überlebt auf dem iPhone weder Bildschirmsperre noch WLAN-Wechsel.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as UploadBody;
    const account = requireAccount(body.account ?? null);

    if (!body.file) {
      return Response.json({ error: "Es wurde keine Datei angegeben." }, { status: 400 });
    }

    const { blob } = await scanner().file(body.file);
    const taskId = await paperlessFor(account).uploadDocument(
      blob,
      body.file,
      body.metadata ?? {},
    );

    return Response.json({ taskId });
  } catch (error) {
    return errorResponse(error);
  }
}
