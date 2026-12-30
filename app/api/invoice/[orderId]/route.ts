// app/api/invoice/[orderId]/route.ts

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
} from "@/lib/seo";
import { resolveRequestUser } from "@/lib/auth/resolveRequestUser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ================= Supabase Service Client ================= */

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: { persistSession: false },
  }
);

/* ================= GET ================= */

export async function GET(
  request: Request,
  { params: routeParams }: { params: Promise<{ orderId: string }> }
) {
  const params = await routeParams;
  try {
    const { orderId } = params;
    const user = await resolveRequestUser(request);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const lang = searchParams.get("lang") ?? "ar";

    /* ================= Fetch Order ================= */

    const { data: order, error } = await supabase
      .from("orders")
      .select(
        `
        id,
        created_at,
        currency,
        subtotal,
        shipping_fee,
        shipping_status,
        discount,
        total,
        customer_snapshot,
        items_snapshot
      `
      )
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404 }
      );
    }

    /* ================= Build Invoice Contract ================= */

    const invoiceData = {
      invoice: {
        invoice_id: order.id,
        order_id: order.id,
        issued_at: new Date().toISOString(),
        currency: order.currency ?? "EGP",
        lang,
      },

      company: {
        name: "Cesar Store",
        logo_url: "/logo.png", // placeholder – يتعدل لاحقًا
        phone: CONTACT_PHONE_DISPLAY,
        address: "Egypt",
        email: CONTACT_EMAIL,
      },

      customer: {
        name: order.customer_snapshot?.name ?? "",
        phone: order.customer_snapshot?.phone ?? "",
        address: order.customer_snapshot?.address ?? "",
      },

      items: (order.items_snapshot ?? []).map((item: any) => ({
        product_id: item.product_id ?? null,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        line_total: item.price * item.quantity,
      })),

      totals: {
        subtotal: order.subtotal,
        shipping: Number(order.shipping_fee || 0),
        shipping_status: order.shipping_status || "pending",
        discount: Number(order.discount || 0),
        total: order.total,
      },

      footer: {
        note: "شكرًا لتسوقك من Cesar Store",
        printed_at: new Date().toISOString(),
      },
    };

    return NextResponse.json(invoiceData, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("Invoice API error:", err);
    return NextResponse.json(
      { error: "Unexpected server error" },
      { status: 500 }
    );
  }
}
