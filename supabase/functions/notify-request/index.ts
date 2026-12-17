// Αποστολή email για μια αίτηση: στο πρωτόκολλο της Π.Ε. (+ κοινοποιήσεις) και επιβεβαίωση στον έμπορο.
// Καλείται από τη σελίδα αμέσως μετά την υποβολή (χωρίς σύνδεση) ή από διαχειριστή (με σύνδεση) για επανάληψη.
// Χρειάζεται τα secrets RESEND_API_KEY και MAIL_FROM (π.χ. "Σταθμοί Απολύμανσης <noreply@aspen.gr>").
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const VERIFY: Record<string, string> = { verified: "επαληθεύτηκε στο gov.gr", partial: "επαληθεύτηκε στο gov.gr, με παρατηρήσεις", unverified: "δεν επαληθεύτηκε ακόμη", failed: "δεν έγινε δεκτή" };
const STATUS: Record<string, string> = { submitted: "Υποβλήθηκε", approved: "Εγκρίθηκε", rejected: "Απορρίφθηκε", cancelled: "Ακυρώθηκε", completed: "Ολοκληρώθηκε" };
const fmtD = (iso: string) => { const [y, m, d] = String(iso || "").slice(0, 10).split("-"); return d && m && y ? `${d}/${m}/${y}` : "—"; };
const fmtDT = (ts: string) => ts ? new Date(ts).toLocaleString("el-GR", { timeZone: "Europe/Athens", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const fmtDL = (iso: string) => iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("el-GR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
const n = (v: unknown) => { const x = parseInt(String(v ?? ""), 10); return Number.isFinite(x) ? x : 0; };

// deno-lint-ignore no-explicit-any
function protocolText(r: any) {
  const t = r.trader || {}; const L: string[] = [];
  L.push("ΠΡΟΣ: Πρωτόκολλο Π.Ε. Κεφαλληνίας & Ιθάκης", "ΘΕΜΑ: Δήλωση άφιξης οχήματος μεταφοράς ζώντων ζώων", "");
  L.push(`Αριθμός αίτησης: ${r.code}`, `Κατάσταση: ${STATUS[r.status] || r.status}`, `Ημερομηνία άφιξης στο νησί: ${fmtD(r.arrival_date)} (${fmtDL(r.arrival_date)})`, "");
  L.push("ΣΤΟΙΧΕΙΑ ΕΜΠΟΡΟΥ", `Επωνυμία: ${t.name || ""}`, `ΑΦΜ: ${t.afm || ""}`, `Email: ${t.email || ""}`, `Τηλέφωνο: ${t.phone || ""}`, "");
  const vs = Array.isArray(r.vehicles) ? r.vehicles : [];
  L.push(`ΟΧΗΜΑΤΑ (${vs.length})`);
  // deno-lint-ignore no-explicit-any
  vs.forEach((v: any, i: number) => {
    L.push(`${i + 1}. Αρ. κυκλοφορίας: ${v.plate || "—"}${v.trailer && v.trailerPlate ? ` | Ρυμουλκούμενο: ${v.trailerPlate}` : ""} | Κωδικός μεταφορέα: ${v.transporterCode || "—"}`,
      `   Οδηγός: ${v.driverName || "—"} (κιν. ${v.driverPhone || "—"})`,
      `   Κωδικός σφαγείου: ${v.slaughterhouseCode || "—"}`,
      `   Κτηνοτρόφος παραλαβής: ${v.farmerName || "—"} | Κωδικός εκτροφής: ${v.farmCode || "—"}`,
      `   Ζώα: πρόβατα/αίγες ${n(v.sheepGoats)}, αρνιά/ερίφια ${n(v.lambsKids)}, σύνολο ${n(v.sheepGoats) + n(v.lambsKids)}`,
      `   Άφιξη: ${v.arrRoute || "—"} ${v.arrTime || ""}`.trimEnd(),
      `   Αναχώρηση: ${fmtD(v.depDate)} ${v.depRoute || "—"} ${v.depTime || ""}`.trimEnd(),
      `   Υπεύθυνη δήλωση κτηνοτρόφου: ${v.declaration ? (VERIFY[v.declaration.verify?.status] || "επισυνάπτεται") + (v.declaration.govCode ? ` (κωδ. gov.gr ${v.declaration.govCode})` : "") : "—"}`);
  });
  const tt = r.totals || {};
  L.push("", `ΣΥΝΟΛΟ ΖΩΩΝ: ${tt.animals ?? 0} (πρόβατα/αίγες ${tt.sheepGoats ?? 0}, αρνιά/ερίφια ${tt.lambsKids ?? 0})`);
  const att = attachmentsOf(r);
  if (att.length) L.push("", `ΣΥΝΗΜΜΕΝΑ (${att.length}): ` + att.map((a) => a.label).join(", "));
  L.push("", `Υποβλήθηκε: ${fmtDT(r.created_at)} μέσω της ηλεκτρονικής υπηρεσίας δήλωσης οχημάτων.`);
  return L.join("\n");
}

type Att = { kind: string; label: string; path: string; filename: string };
// deno-lint-ignore no-explicit-any
function attachmentsOf(r: any): Att[] {
  const out: Att[] = []; const vs = Array.isArray(r.vehicles) ? r.vehicles : [];
  const ext = (p: string) => (p.match(/\.([a-z0-9]+)$/i) || [, "bin"])[1];
  // deno-lint-ignore no-explicit-any
  vs.forEach((v: any, i: number) => { const p = v?.declaration?.path; if (p) out.push({ kind: "declaration", label: `Υπεύθυνη δήλωση κτηνοτρόφου – όχημα ${i + 1} (${v.plate || ""})`, path: p, filename: `${r.code}-oxima-${i + 1}-ypeythyni-dilosi.${ext(p)}` }); });
  const f = r.files || {};
  if (f.signature?.path) out.push({ kind: "signature", label: "Υπογραφή εμπόρου", path: f.signature.path, filename: `${r.code}-ypografi.${ext(f.signature.path)}` });
  if (f.stamp?.path) out.push({ kind: "stamp", label: "Σφραγίδα εμπόρου", path: f.stamp.path, filename: `${r.code}-sfragida.${ext(f.stamp.path)}` });
  return out;
}
function b64(u: Uint8Array) { let s = ""; const CH = 0x8000; for (let i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + CH))); return btoa(s); }
// Κατεβάζει τα συνημμένα από το Storage για να επισυναφθούν στο email (έως ~20 MB συνολικά)
// deno-lint-ignore no-explicit-any
async function loadAttachments(admin: any, r: any) {
  const files: { filename: string; content: string }[] = []; const skipped: string[] = []; let total = 0;
  for (const a of attachmentsOf(r)) {
    try {
      const { data, error } = await admin.storage.from("attachments").download(a.path);
      if (error || !data) { skipped.push(a.label); continue; }
      const u = new Uint8Array(await data.arrayBuffer());
      if (total + u.length > 20 * 1024 * 1024) { skipped.push(a.label); continue; }
      total += u.length; files.push({ filename: a.filename, content: b64(u) });
    } catch { skipped.push(a.label); }
  }
  return { files, skipped };
}

// deno-lint-ignore no-explicit-any
function traderText(r: any, protocolEmail: string, contact: string) {
  const vs = Array.isArray(r.vehicles) ? r.vehicles : [];
  return [
    `Η αίτησή σας ${r.code} καταχωρήθηκε.`, "",
    `Ημερομηνία άφιξης: ${fmtD(r.arrival_date)} (${fmtDL(r.arrival_date)})`,
    `Οχήματα: ${vs.length} · Ζώα: ${r.totals?.animals ?? 0}`,
    `Κατάσταση: ${STATUS[r.status] || r.status}`, "",
    // deno-lint-ignore no-explicit-any
    ...vs.map((v: any, i: number) => `Όχημα ${i + 1}: ${v.plate || "—"}${v.trailer && v.trailerPlate ? ` + ρυμουλκούμενο ${v.trailerPlate}` : ""} · άφιξη ${v.arrRoute || "—"} ${v.arrTime || ""} · αναχώρηση ${fmtD(v.depDate)} ${v.depRoute || "—"} ${v.depTime || ""}`.replace(/\s+/g, " ").trim()),
    "",
    "Τι ακολουθεί:",
    r.status === "approved" ? "- Η αίτηση εγκρίθηκε αυτόματα γιατί υπήρχαν διαθέσιμες θέσεις." : "- Η Υπηρεσία θα ελέγξει την αίτηση και θα την εγκρίνει.",
    "- Κατά την άφιξη στο νησί, το όχημα περνά πρώτα από τον σταθμό απολύμανσης για απολύμανση και βεβαίωση.",
    "- Μετά τη φόρτωση των ζώων γίνεται δεύτερη απολύμανση και σφράγιση από την Κτηνιατρική Υπηρεσία.", "",
    protocolEmail ? `Αντίγραφο της δήλωσης διαβιβάστηκε στο πρωτόκολλο της Π.Ε. Κεφαλληνίας & Ιθάκης (${protocolEmail}).` : "",
    "Μπορείτε να παρακολουθείτε την πορεία της αίτησης με τον κωδικό και τον ΑΦΜ σας στην ηλεκτρονική υπηρεσία.",
    contact ? `Επικοινωνία: ${contact}` : "",
    "", "Περιφέρεια Ιονίων Νήσων · Π.Ε. Κεφαλληνίας & Ιθάκης",
  ].filter((l) => l !== "").join("\n");
}

async function sendMail(key: string, payload: Record<string, unknown>) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text: text.slice(0, 500) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

    const body = await req.json().catch(() => ({}));
    const code = String(body.code || "").trim().toUpperCase();
    if (!/^KEF-\d{6}-[A-Z0-9]{4}$/.test(code)) return json({ error: "BAD_CODE" }, 400);

    // Ποιος καλεί; Συνδεδεμένος διαχειριστής ή ανώνυμη σελίδα.
    let isAdmin = false; let adminName = "";
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (bearer && bearer.split(".").length === 3) {
      const { data: { user } } = await admin.auth.getUser(bearer);
      if (user) {
        const { data: p } = await admin.from("admin_profiles").select("name,email").eq("user_id", user.id).maybeSingle();
        if (p) { isAdmin = true; adminName = p.name || p.email; }
      }
    }

    const { data: r, error: rErr } = await admin.from("requests").select("*").eq("code", code).maybeSingle();
    if (rErr) return json({ error: "DB", detail: rErr.message }, 500);
    if (!r) return json({ error: "NOT_FOUND" }, 404);

    const pe = (r.protocol_email && typeof r.protocol_email === "object") ? r.protocol_email : { status: "pending" };
    const ageMin = (Date.now() - new Date(r.created_at).getTime()) / 60000;
    if (!isAdmin && (pe.status === "sent" || ageMin > 30)) return json({ error: "NOT_ALLOWED" }, 403);

    const { data: s } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
    const settings = (s?.data || {}) as Record<string, string>;
    const key = Deno.env.get("RESEND_API_KEY") || "";
    const from = Deno.env.get("MAIL_FROM") || "";
    const to = String(settings.protocolEmail || "").trim();
    if (!key || !from || !to) {
      await admin.from("requests").update({ protocol_email: { ...pe, status: "pending", error: !to ? "no_protocol_email" : "no_mail_config" } }).eq("code", code);
      return json({ sent: false, reason: !to ? "no_protocol_email" : "no_mail_config" });
    }
    const cc = String(settings.ccEmails || "").split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /.+@.+\..+/.test(x));
    const subject = `Δήλωση άφιξης οχήματος μεταφοράς ζώντων ζώων – ${code} – ${fmtD(r.arrival_date)}`;
    const att = await loadAttachments(admin, r);
    let text = protocolText(r);
    if (att.skipped.length) text += `\n\nΔεν επισυνάφθηκαν (μέγεθος/σφάλμα): ${att.skipped.join(", ")} – διαθέσιμα στην εφαρμογή διαχείρισης.`;
    const first = await sendMail(key, { from, to: [to], cc, subject, text, reply_to: r.trader?.email || undefined, attachments: att.files.length ? att.files : undefined });
    if (!first.ok) {
      await admin.from("requests").update({ protocol_email: { ...pe, status: "pending", error: `${first.status}: ${first.text}` } }).eq("code", code);
      return json({ sent: false, reason: "send_failed", detail: first.text }, 502);
    }
    let traderSent = false;
    const traderEmail = String(r.trader?.email || "").trim();
    if (/.+@.+\..+/.test(traderEmail)) {
      const contact = [settings.contactPhone ? "τηλ. " + settings.contactPhone : "", settings.contactNote || ""].filter(Boolean).join(", ");
      const t = await sendMail(key, { from, to: [traderEmail], subject: `Επιβεβαίωση δήλωσης ${code} – άφιξη ${fmtD(r.arrival_date)}`, text: traderText(r, to, contact) });
      traderSent = t.ok;
    }
    const now = new Date().toISOString();
    const history = Array.isArray(r.history) ? r.history : [];
    await admin.from("requests").update({
      protocol_email: { status: "sent", sentAt: now, by: isAdmin ? adminName : "σύστημα", traderSent },
      history: [...history, { at: now, by: "σύστημα", action: "Διαβίβαση στο πρωτόκολλο (email)", note: to + (cc.length ? " · κοιν. " + cc.join(", ") : "") }],
    }).eq("code", code);
    return json({ sent: true, traderSent });
  } catch (e) {
    return json({ error: "UNEXPECTED", detail: String(e).slice(0, 300) }, 500);
  }
});
