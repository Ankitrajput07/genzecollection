import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const hasServiceRoleKey = Boolean(supabaseUrl && serviceRoleKey);

let warnedMissingServiceRole = false;

function buildAdminClient(): SupabaseClient {
  if (!serviceRoleKey && !warnedMissingServiceRole) {
    warnedMissingServiceRole = true;
    console.warn(
      "[supabaseAdmin] SUPABASE_SERVICE_ROLE_KEY is not set in .env.local. Falling back to anon key. Add SUPABASE_SERVICE_ROLE_KEY before locking down RLS in production."
    );
  }

  return createClient(
    supabaseUrl || "https://placeholder.supabase.co",
    serviceRoleKey || anonKey || "placeholder-key",
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}

export const supabaseAdmin = buildAdminClient();

export async function logAdminAudit(
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown> = {}
) {
  try {
    await supabaseAdmin.from("ydwc_audit_logs").insert({
      actor: "admin",
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    });
  } catch {
    // Non-blocking audit log
  }
}
