import { NextRequest, NextResponse } from "next/server";
import { buildLetyToolsSchema } from "@/lib/lety";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const baseUrl =
    process.env.APP_BASE_URL ||
    `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  return NextResponse.json(buildLetyToolsSchema(baseUrl));
}
