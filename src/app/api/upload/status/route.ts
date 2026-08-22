import { env } from "@/lib/env";
import { describeTask, PaperlessClient } from "@/lib/paperless";
import { errorResponse, paperlessFor, requireAccount, scanner } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * Fragt einen Import-Task genau einmal ab. Der Client ruft das im Takt auf.
 *
 * Bei Erfolg wird die Scandatei in scanservjs gelöscht — erst dann, damit ein
 * fehlgeschlagener Import wiederholbar bleibt. Schlägt das Löschen fehl, gilt
 * der Import trotzdem als geglückt; die Datei taucht dann unter den offenen
 * Scans wieder auf und lässt sich dort von Hand entfernen.
 */
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const account = requireAccount(query.get("account"));
    const taskId = query.get("task");
    const file = query.get("file");

    if (!taskId) {
      return Response.json({ error: "Es wurde kein Vorgang angegeben." }, { status: 400 });
    }

    const task = await paperlessFor(account).task(taskId);
    if (!task) {
      return Response.json({ state: "pending" });
    }

    if (task.status === "pending" || task.status === "started") {
      return Response.json({ state: task.status });
    }

    const outcome = describeTask(task);

    if (outcome.kind === "success") {
      let cleanupWarning: string | undefined;
      if (file) {
        try {
          await scanner().deleteFile(file);
        } catch {
          cleanupWarning =
            "Importiert, aber die Scandatei konnte nicht gelöscht werden. " +
            "Sie steht unter „Offene Scans“.";
        }
      }

      return Response.json({
        state: "success",
        documentId: outcome.documentId,
        documentUrl: PaperlessClient.documentUrl(
          env().paperlessPublicUrl,
          outcome.documentId,
        ),
        cleanupWarning,
      });
    }

    return Response.json({ state: outcome.kind, message: outcome.message });
  } catch (error) {
    return errorResponse(error);
  }
}
