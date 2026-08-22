import { errorResponse, scanner } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Vorschaubild durchreichen — der Browser sieht scanservjs nie direkt. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  try {
    const { name } = await params;
    const blob = await scanner().thumbnail(decodeURIComponent(name));

    return new Response(blob, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
