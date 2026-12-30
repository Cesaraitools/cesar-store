// =====================================================
// Admin Order Details API (Secure & Clean)
// Cesar Store
// Path: /app/api/admin/orders/[orderId]/route.ts
// =====================================================

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdminRole } from "@/lib/admin/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const STATUS_RANK: Record<string, number> = {
  requested: 1,
  confirmed: 2,
  preparing: 3,
  shipped: 4,
  delivered: 5,
  canceled: 6,
};

function resolveOrderStatus(orderStatus?: string | null, trackingStatus?: string | null) {
  if (orderStatus === "canceled" || trackingStatus === "canceled") {
    return "canceled";
  }

  const orderRank = STATUS_RANK[orderStatus || ""] ?? 0;
  const trackingRank = STATUS_RANK[trackingStatus || ""] ?? 0;

  if (orderRank >= trackingRank && orderStatus) {
    return orderStatus;
  }

  return trackingStatus || orderStatus || "requested";
}

export async function GET(
  req: Request,
  { params: routeParams }: { params: Promise<{ orderId: string }> }
) {
  const params = await routeParams;
  try {
    /* 🔒 Security */
    const guard = await requireAdminRole(["full", "orders"]);
    if (guard.response) return guard.response;

    const { orderId } = params;

    /* -------- Order -------- */
    const { data: order, error } = await supabase
      .from("orders")
      .select(`
        id,
        status,
        subtotal,
        shipping_fee,
        shipping_status,
        discount,
        discount_reason,
        total,
        pricing_version,
        pricing_updated_at,
        pricing_updated_by,
        currency,
        created_at,
        customer_snapshot,
        items_snapshot
      `)
      .eq("id", orderId)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404 }
      );
    }

    /* -------- Safe Items -------- */
    const items = (order.items_snapshot || []).map((item: any) => ({
      product_id: item?.product_id || null,
      name:
  item?.name ||
  item?.name_ar ||
  item?.name_en ||
  item?.product?.name_ar ||
  item?.product?.name_en ||
  item?.product?.name ||
  "—",
      price: Number(item?.price || 0),
      quantity: Number(item?.quantity || 0),
      image: item?.image || null,
      variant_key: item?.variant_key || item?.variant?.key || "",
      variant: item?.variant || null,
    }));

    /* -------- Tracking -------- */
    const { data: tracking } = await supabase
      .from("order_tracking_events")
      .select("status, created_at, actor")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });

    const { data: pricingHistory, error: pricingHistoryError } = await supabase
      .from("admin_audit_logs")
      .select("admin_email, created_at, payload")
      .eq("entity", "order")
      .eq("entity_id", orderId)
      .eq("action", "order_pricing_updated")
      .order("created_at", { ascending: false })
      .limit(20);

    if (pricingHistoryError) {
      console.warn("Failed to load order pricing history", pricingHistoryError);
    }

    const { data: itemHistory, error: itemHistoryError } = await supabase
      .from("admin_audit_logs")
      .select("admin_email, created_at, payload")
      .eq("entity", "order")
      .eq("entity_id", orderId)
      .eq("action", "order_items_updated")
      .order("created_at", { ascending: false })
      .limit(20);

    if (itemHistoryError) {
      console.warn("Failed to load order item history", itemHistoryError);
    }

    /* -------- Latest Status -------- */
    const latestStatus =
      resolveOrderStatus(
        order.status,
        tracking && tracking.length ? tracking[tracking.length - 1].status : null
      );

    return NextResponse.json(
      {
        order: {
        id: order.id,
        subtotal: Number(order.subtotal || 0),
        shipping_fee: Number(order.shipping_fee || 0),
        shipping_status: order.shipping_status || "pending",
        discount: Number(order.discount || 0),
        discount_reason: order.discount_reason || "",
        total: order.total,
        pricing_version: Number(order.pricing_version || 0),
        pricing_updated_at: order.pricing_updated_at,
        pricing_updated_by: order.pricing_updated_by,
        currency: order.currency,
        created_at: order.created_at,
        customer_snapshot: order.customer_snapshot,
        items,
        tracking: tracking || [],
        pricing_history: pricingHistory || [],
        item_history: itemHistory || [],
        status: latestStatus,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );

  } catch (err: any) {
    console.error("Admin Order Details Crash:", err);

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
