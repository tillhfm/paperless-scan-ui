import { errorResponse, scanner } from "@/lib/server";
import type { ScanRequest } from "@/lib/scanservjs";

export const dynamic = "force-dynamic";
// Ein ADF-Stapel kann dauern; scanservjs selbst wartet bis zu 600 s.
export const maxDuration = 600;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ScanRequest;
    if (!body?.params?.deviceId) {
      return Response.json({ error: "Es wurde kein Scanner gewählt." }, { status: 400 });
    }

    const response = await scanner().scan(body);
    if (!response.file) {
      // Tritt nur bei mehrstufigen Batch-Modi auf, die diese App nicht nutzt.
      return Response.json(
        { error: "scanservjs hat keine fertige Datei geliefert." },
        { status: 502 },
      );
    }

    return Response.json(response.file);
  } catch (error) {
    return errorResponse(error);
  }
}
