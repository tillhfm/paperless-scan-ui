import { errorResponse, paperlessFor, requireAccount } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Tags, Dokumententypen und Korrespondenten des gewählten Kontos. */
export async function GET(request: Request) {
  try {
    const accountId = new URL(request.url).searchParams.get("account");
    const account = requireAccount(accountId);
    return Response.json(await paperlessFor(account).metadata());
  } catch (error) {
    return errorResponse(error);
  }
}
