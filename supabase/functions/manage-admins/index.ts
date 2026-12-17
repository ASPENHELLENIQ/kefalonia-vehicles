// Διαχείριση λογαριασμών διαχειριστών (δημιουργία, αλλαγή κωδικού, διαγραφή).
// Μόνο συνδεδεμένος διαχειριστής (γραμμή στον πίνακα admin_profiles) μπορεί να καλέσει.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!bearer || bearer.split(".").length !== 3) return json({ error: "UNAUTHORIZED" }, 401);
    const { data: { user }, error: uErr } = await admin.auth.getUser(bearer);
    if (uErr || !user) return json({ error: "UNAUTHORIZED" }, 401);
    const { data: me } = await admin.from("admin_profiles").select("*").eq("user_id", user.id).maybeSingle();
    if (!me) return json({ error: "FORBIDDEN" }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "list") {
      const { data, error } = await admin.from("admin_profiles").select("user_id,email,name,created_at,created_by").order("created_at");
      if (error) return json({ error: error.message }, 500);
      return json({ admins: data });
    }

    if (action === "create") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const name = String(body.name || "").trim();
      if (!validEmail(email)) return json({ error: "BAD_EMAIL" }, 400);
      if (password.length < 8) return json({ error: "WEAK_PASSWORD" }, 400);
      const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (error || !created?.user) return json({ error: error?.message || "CREATE_FAILED" }, 400);
      const { error: pErr } = await admin.from("admin_profiles").insert({ user_id: created.user.id, email, name: name || email, created_by: me.email });
      if (pErr) return json({ error: pErr.message }, 500);
      return json({ ok: true, user_id: created.user.id });
    }

    if (action === "set_password") {
      const userId = String(body.user_id || "");
      const password = String(body.password || "");
      if (!userId) return json({ error: "BAD_USER" }, 400);
      if (password.length < 8) return json({ error: "WEAK_PASSWORD" }, 400);
      const { data: target } = await admin.from("admin_profiles").select("user_id").eq("user_id", userId).maybeSingle();
      if (!target) return json({ error: "NOT_ADMIN" }, 404);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === "delete") {
      const userId = String(body.user_id || "");
      if (!userId) return json({ error: "BAD_USER" }, 400);
      if (userId === user.id) return json({ error: "SELF" }, 400);
      const { count } = await admin.from("admin_profiles").select("user_id", { count: "exact", head: true });
      if ((count ?? 0) <= 1) return json({ error: "LAST_ADMIN" }, 400);
      const { data: target } = await admin.from("admin_profiles").select("user_id").eq("user_id", userId).maybeSingle();
      if (!target) return json({ error: "NOT_ADMIN" }, 404);
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) return json({ error: error.message }, 400);
      await admin.from("admin_profiles").delete().eq("user_id", userId);
      return json({ ok: true });
    }

    return json({ error: "BAD_ACTION" }, 400);
  } catch (e) {
    return json({ error: "UNEXPECTED", detail: String(e).slice(0, 300) }, 500);
  }
});
