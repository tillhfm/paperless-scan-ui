import { errorResponse, scanner } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  try {
    const { name } = await params;
    await scanner().deleteFile(decodeURIComponent(name));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
