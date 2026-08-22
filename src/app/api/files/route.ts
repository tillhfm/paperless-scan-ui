import { errorResponse, scanner } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Noch nicht gesendete Scans. */
export async function GET() {
  try {
    return Response.json(await scanner().files());
  } catch (error) {
    return errorResponse(error);
  }
}
