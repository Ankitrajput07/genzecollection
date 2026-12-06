import { NextResponse } from "next/server";
import { createCashfreeOrder, getCashfreeConfig } from "@/lib/cashfree";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

interface CheckoutItemInput {
  productHandle?: string;
  variantTitle?: string;
  quantity?: number;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawItems: CheckoutItemInput[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
    }

    const customerName = String(body.customer_name || "").trim();
    const customerPhone = String(body.customer_phone || "").replace(/[^0-9+]/g, "").trim();
    const customerEmail = String(body.customer_email || "").trim().toLowerCase();
    const shippingAddress = String(body.shipping_address || "").trim();
    const customerCity = String(body.customer_city || "").trim();
    const shippingState = String(body.shipping_state || "").trim();
    const shippingPincode = String(body.shipping_pincode || "").replace(/\D/g, "").trim();
    const paymentMethod = String(body.payment_method || "WHATSAPP").toUpperCase();
    const discountCode = String(body.discount_code || "").trim().toUpperCase();
    const notes = String(body.notes || "").trim();

    if (!customerName || customerPhone.length < 10 || !shippingAddress || !customerCity) {
      return NextResponse.json(
        { error: "Please fill in your name, 10-digit phone number, address, and city." },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(shippingPincode)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit Indian pincode." },
        { status: 400 }
      );
    }

    // 1. Fetch store settings
    const { data: settings } = await supabaseAdmin
      .from("ydwc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    // 2. Verify every product & variant directly from Supabase (never trust client prices)
    const handles = Array.from(
      new Set(rawItems.map((i) => String(i.productHandle || "").trim()).filter(Boolean))
    );

    const { data: dbProducts, error: prodErr } = await supabaseAdmin
      .from("ydwc_products")
      .select("id, handle, title, price, available, status, inventory_qty, image_url")
      .in("handle", handles);

    if (prodErr || !dbProducts || dbProducts.length === 0) {
      return NextResponse.json(
        { error: "Could not verify products in your cart." },
        { status: 400 }
      );
    }

    const prodByHandle = new Map(dbProducts.map((p) => [p.handle, p]));
    const productIds = dbProducts.map((p) => p.id);

    const { data: dbVariants } = await supabaseAdmin
      .from("ydwc_product_variants")
      .select("*")
      .in("product_id", productIds);

    const verifiedItems: Array<{
      productId: number;
      productHandle: string;
      title: string;
      variantTitle: string;
      quantity: number;
      price: number;
      image: string;
    }> = [];

    for (const item of rawItems) {
      const handle = String(item.productHandle || "").trim();
      const prod = prodByHandle.get(handle);
      if (!prod || prod.status !== "ACTIVE" || !prod.available) {
        return NextResponse.json(
          { error: `Sorry, "${handle || "an item"}" is currently unavailable.` },
          { status: 400 }
        );
      }

      const qty = Math.max(1, Math.min(10, Math.floor(Number(item.quantity) || 1)));
      const size = String(item.variantTitle || "M").trim();
      const variant = (dbVariants ?? []).find(
        (v) => v.product_id === prod.id && String(v.size).toUpperCase() === size.toUpperCase()
      );

      if (variant && variant.stock_qty < qty) {
        return NextResponse.json(
          {
            error: `Only ${variant.stock_qty} left for ${prod.title} (Size ${size}).`,
          },
          { status: 400 }
        );
      }

      const unitPrice = Number(variant?.price ?? prod.price) || 0;
      verifiedItems.push({
        productId: prod.id,
        productHandle: prod.handle,
        title: prod.title,
        variantTitle: size,
        quantity: qty,
        price: unitPrice,
        image: prod.image_url || "",
      });
    }

    const subtotal = verifiedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

    // 3. Server-side coupon validation
    let discountAmount = 0;
    let appliedDiscountId: string | null = null;
    let appliedDiscountCode = "";

    if (discountCode) {
      const { data: disc } = await supabaseAdmin
        .from("ydwc_discounts")
        .select("*")
        .eq("code", discountCode)
        .eq("active", true)
        .maybeSingle();

      if (disc) {
        const notExpired = !disc.expires_at || new Date(disc.expires_at).getTime() >= Date.now();
        const underLimit = !disc.usage_limit || Number(disc.usage_count) < Number(disc.usage_limit);
        const meetsMin = subtotal >= (Number(disc.min_order_value) || 0);

        if (notExpired && underLimit && meetsMin) {
          discountAmount =
            disc.type === "FIXED"
              ? Math.min(subtotal, Number(disc.value) || 0)
              : Math.round((subtotal * (Number(disc.value) || 0)) / 100);
          if (disc.max_discount) {
            discountAmount = Math.min(discountAmount, Number(disc.max_discount));
          }
          appliedDiscountId = disc.id;
          appliedDiscountCode = disc.code;
        }
      }
    }

    // 4. Shipping / COD fee & GST calculation
    const codEnabled = settings?.cod_enabled !== false;
    const codFee = Number(settings?.cod_fee ?? 99);
    const codMaxAmount = Number(settings?.cod_max_amount ?? 5000);
    const gstPercent = Number(settings?.gst_percent ?? 0);

    const shippingFee = paymentMethod === "COD" ? codFee : 0;
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const taxAmount = gstPercent > 0 ? Math.round((taxableBase * gstPercent) / 100) : 0;
    const total = Math.max(0, taxableBase + taxAmount + shippingFee);

    if (paymentMethod === "COD") {
      if (!codEnabled) {
        return NextResponse.json({ error: "Cash on Delivery is currently disabled." }, { status: 400 });
      }
      if (total > codMaxAmount) {
        return NextResponse.json(
          { error: `COD is available up to ₹${codMaxAmount}. Please use Prepaid UPI/Card.` },
          { status: 400 }
        );
      }
    }

    // 5. Upsert customer profile
    let customerId: string | null = null;
    const normalizedPhone = customerPhone.slice(-10);
    const { data: customerRow } = await supabaseAdmin
      .from("ydwc_customers")
      .upsert(
        {
          phone: normalizedPhone,
          email: customerEmail,
          full_name: customerName,
          default_address: {
            address: shippingAddress,
            city: customerCity,
            state: shippingState,
            pincode: shippingPincode,
          },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "phone" }
      )
      .select("id")
      .single();

    if (customerRow?.id) customerId = customerRow.id;

    // 6. Generate unique order number
    const rand = Math.floor(100 + Math.random() * 900);
    const orderNumber = `GENZ-E-${Date.now().toString().slice(-6)}${rand}`;

    // If PREPAID, verify Cashfree credentials exist before creating order
    const cfConfig = getCashfreeConfig();
    if (paymentMethod === "PREPAID" && !cfConfig.configured) {
      return NextResponse.json(
        {
          error:
            "Online payment (Cashfree) is coming soon. Please use Order via WhatsApp.",
        },
        { status: 503 }
      );
    }

    const dbPaymentMethod =
      paymentMethod === "WHATSAPP" ? "WHATSAPP" : paymentMethod === "COD" ? "COD" : "PREPAID";
    const dbPaymentGateway =
      paymentMethod === "WHATSAPP" ? "WHATSAPP" : paymentMethod === "COD" ? "COD" : "CASHFREE";

    // 7. Create Order in Supabase
    const { data: order, error: orderErr } = await supabaseAdmin
      .from("ydwc_orders")
      .insert({
        order_number: orderNumber,
        customer_id: customerId,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        customer_city: customerCity,
        shipping_address: shippingAddress,
        shipping_state: shippingState,
        shipping_pincode: shippingPincode,
        payment_method: dbPaymentMethod,
        payment_gateway: dbPaymentGateway,
        payment_status: "PENDING",
        fulfillment_status: "UNFULFILLED",
        items: verifiedItems,
        subtotal,
        discount_code: appliedDiscountCode,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        shipping_fee: shippingFee,
        total,
        status: paymentMethod === "PREPAID" ? "PAYMENT_PENDING" : "PENDING",
        notes,
      })
      .select()
      .single();

    if (orderErr || !order) {
      return NextResponse.json(
        { error: orderErr?.message || "Failed to create order." },
        { status: 500 }
      );
    }

    // Increment discount usage if applied
    if (appliedDiscountId) {
      const { data: d } = await supabaseAdmin
        .from("ydwc_discounts")
        .select("usage_count")
        .eq("id", appliedDiscountId)
        .single();
      if (d) {
        await supabaseAdmin
          .from("ydwc_discounts")
          .update({ usage_count: (Number(d.usage_count) || 0) + 1 })
          .eq("id", appliedDiscountId);
      }
    }

    // 8A. WhatsApp Order Flow: atomically decrement stock & return store WhatsApp number
    if (paymentMethod === "WHATSAPP") {
      for (const item of verifiedItems) {
        await supabaseAdmin.rpc("ydwc_decrement_variant_stock", {
          p_product_id: item.productId,
          p_size: item.variantTitle,
          p_qty: item.quantity,
        });
      }

      await supabaseAdmin.from("ydwc_payments").insert({
        order_id: order.id,
        gateway: "WHATSAPP",
        gateway_order_id: orderNumber,
        amount: total,
        currency: "INR",
        status: "PENDING",
        payment_method_detail: "WhatsApp Order & Payment",
      });

      return NextResponse.json(
        {
          mode: "WHATSAPP",
          order,
          whatsappNumber: String(settings?.whatsapp || "919978656723").replace(/\D/g, ""),
        },
        { status: 201 }
      );
    }

    // 8B. COD Flow: atomically decrement stock & record COD payment row
    if (paymentMethod === "COD") {
      for (const item of verifiedItems) {
        await supabaseAdmin.rpc("ydwc_decrement_variant_stock", {
          p_product_id: item.productId,
          p_size: item.variantTitle,
          p_qty: item.quantity,
        });
      }

      await supabaseAdmin.from("ydwc_payments").insert({
        order_id: order.id,
        gateway: "COD",
        gateway_order_id: orderNumber,
        amount: total,
        currency: "INR",
        status: "PENDING",
        payment_method_detail: "Cash on Delivery",
      });

      return NextResponse.json(
        {
          mode: "COD",
          order,
        },
        { status: 201 }
      );
    }

    // 8B. Cashfree Prepaid Flow: create Cashfree PG Order & return payment_session_id
    try {
      const cfOrder = await createCashfreeOrder({
        orderId: orderNumber,
        amount: total,
        customerId: customerId || normalizedPhone,
        customerName,
        customerEmail: customerEmail || `${normalizedPhone}@genze.store`,
        customerPhone: normalizedPhone,
      });

      await supabaseAdmin
        .from("ydwc_orders")
        .update({
          gateway_order_id: String(cfOrder.cf_order_id || orderNumber),
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.id);

      await supabaseAdmin.from("ydwc_payments").insert({
        order_id: order.id,
        gateway: "CASHFREE",
        gateway_order_id: orderNumber,
        payment_session_id: cfOrder.payment_session_id,
        amount: total,
        currency: "INR",
        status: "CREATED",
      });

      return NextResponse.json(
        {
          mode: "CASHFREE",
          order,
          paymentSessionId: cfOrder.payment_session_id,
          cashfreeEnv: cfConfig.env,
        },
        { status: 201 }
      );
    } catch (cfErr) {
      // Mark order as failed if Cashfree session could not be created
      await supabaseAdmin
        .from("ydwc_orders")
        .update({ status: "CANCELLED", payment_status: "FAILED" })
        .eq("id", order.id);

      return NextResponse.json(
        {
          error:
            cfErr instanceof Error ? cfErr.message : "Unable to initialize Cashfree payment.",
        },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }
}
