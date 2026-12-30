import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params: routeParams }: { params: Promise<{ orderId: string }> }
) {
  const params = await routeParams;
  const url = new URL(req.url);

  url.pathname = `/api/invoice-pdf/${params.orderId}`;

  return NextResponse.redirect(url);
}