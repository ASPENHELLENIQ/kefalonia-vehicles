// Έλεγχος υπεύθυνων δηλώσεων κτηνοτρόφων (gov.gr) και καταχώριση αίτησης.
//
// Λειτουργίες (POST):
//  - multipart "check":  file (PDF) + expected (JSON)  → έλεγχος μιας δήλωσης πριν την υποβολή (χωρίς εγγραφή στη βάση)
//  - JSON {action:"submit", request:{...}}            → έλεγχος όλων των δηλώσεων από το Storage και καταχώριση της αίτησης
//  - JSON {action:"recheck", code}                    → (διαχειριστής) επανέλεγχος των δηλώσεων μιας αίτησης
//
// Τι ελέγχεται σε κάθε δήλωση:
//  1. Είναι PDF με αναγνώσιμο κείμενο (όχι φωτογραφία/σάρωση) και περιέχει κωδικό επαλήθευσης gov.gr.
//  2. Ο κωδικός επαληθεύεται στην υπηρεσία «Επαλήθευση εγγράφου» του gov.gr (dilosi.services.gov.gr).
//  3. Το κείμενο της δήλωσης ταυτίζεται με τη δήλωση του εμπόρου: ΑΦΜ/επωνυμία εμπόρου, κωδικός εκτροφής,
//     όνομα κτηνοτρόφου (δηλών), πινακίδα, αριθμός ζώων, ημερομηνία.
//  4. Η ίδια δήλωση (κωδικός ή αποτύπωμα αρχείου) δεν έχει χρησιμοποιηθεί σε άλλη ενεργή αίτηση.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { extractText } from "npm:unpdf@3.1.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const GOVGR_VALIDATE = "https://dilosi.services.gov.gr/api/validation/document/";
const ACTIVE = ["submitted", "approved", "completed"];

// ---------- κείμενο ----------
function norm(s: string) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/[^A-Z0-9\u0391-\u03A9\s]/g, " ").replace(/\s+/g, " ").trim();
}
const compact = (s: string) => norm(s).replace(/\s+/g, "");
const latinToGreekPlate = (s: string) => compact(s).replace(/[ABEZHIKMNOPTYX]/g, (c) =>
  ({ A: "Α", B: "Β", E: "Ε", Z: "Ζ", H: "Η", I: "Ι", K: "Κ", M: "Μ", N: "Ν", O: "Ο", P: "Ρ", T: "Τ", Y: "Υ", X: "Χ" } as Record<string, string>)[c] || c);

async function sha256Hex(u: Uint8Array) {
  const h = await crypto.subtle.digest("SHA-256", u);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function pdfText(u: Uint8Array): Promise<{ text: string; pages: number }> {
  const { text, totalPages } = await extractText(new Uint8Array(u), { mergePages: true });
  return { text: String(text || ""), pages: Number(totalPages) || 0 };
}

// Κωδικός επαλήθευσης gov.gr: αλφαριθμητικός, συνήθως 20 χαρακτήρες, κοντά στις λέξεις «κωδικός» / «επαλήθευση».
function findGovCode(text: string): string {
  const t = text.replace(/\s+/g, " ");
  const near = /(?:[Κκ]ωδ(?:ικ[οό]ς)?\.?|[Εε]παλ[ηή]θευσ[ηε]ς?|[Vv]erification|[Cc]ode)[^A-Za-z0-9]{0,40}([A-Za-z0-9][A-Za-z0-9-]{14,40})/g;
  let m: RegExpExecArray | null; const cands: string[] = [];
  while ((m = near.exec(t))) cands.push(m[1]);
  const any = t.match(/\b[A-Za-z0-9]{18,24}\b/g) || [];
  const pick = [...cands, ...any].map((c) => c.replace(/-/g, "")).find((c) => /^[A-Za-z0-9]{16,32}$/.test(c) && /[A-Za-z]/.test(c) && /\d/.test(c));
  return pick ? pick.toUpperCase() : "";
}

// Επαλήθευση στο gov.gr
async function govgrValidate(code: string): Promise<{ status: "verified" | "not_found" | "unreachable"; http?: number; data?: unknown }> {
  const variants = [code, code.replace(/(.{4})(?=.)/g, "$1-")];
  let last: { status: "verified" | "not_found" | "unreachable"; http?: number; data?: unknown } = { status: "unreachable" };
  for (const v of variants) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
      const res = await fetch(GOVGR_VALIDATE, {
        method: "POST", signal: ctl.signal,
        headers: { "Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Mozilla/5.0 (compatible; KefaloniaVehicles/1.0)" },
        body: JSON.stringify({ "document-id": v, "context": "govgr" }),
      });
      clearTimeout(t);
      const txt = await res.text();
      let data: unknown = txt.slice(0, 4000); try { data = JSON.parse(txt); } catch { /* κείμενο */ }
      if (res.ok) return { status: "verified", http: res.status, data: trim(data) };
      if (res.status === 404) { last = { status: "not_found", http: 404 }; continue; }
      last = { status: "unreachable", http: res.status, data: trim(data) };
    } catch (e) { last = { status: "unreachable", data: String(e).slice(0, 200) }; }
  }
  return last;
}
function trim(data: unknown) { try { const s = JSON.stringify(data); return s.length > 3000 ? s.slice(0, 3000) : data; } catch { return String(data).slice(0, 1000); } }

type Expected = { traderAfm: string; traderName: string; farmerName: string; farmCode: string; plate: string; sheepGoats: number; lambsKids: number; date: string };
type Verify = {
  status: "verified" | "partial" | "failed" | "unverified";
  ok: boolean; code: string; sha256: string; pages: number; checkedAt: string;
  govgr: { status: string; http?: number };
  match: Record<string, boolean>; problems: string[]; warnings: string[]; snippet: string;
};

const GENERIC = new Set(["ΕΜΠΟΡΙΑ", "ΕΜΠΟΡΙΟ", "ΕΜΠΟΡΟΣ", "ΖΩΩΝ", "ΖΩΑ", "ΚΤΗΝΟΤΡΟΦΙΚΑ", "ΚΤΗΝΟΤΡΟΦΙΚΗ", "ΕΤΑΙΡΕΙΑ", "ΕΤΑΙΡΙΑ", "ΜΟΝΟΠΡΟΣΩΠΗ", "ΑΝΩΝΥΜΗ", "ΑΝΩΝΥΜΟΣ", "ΜΕΤΑΦΟΡΕΣ", "ΜΕΤΑΦΟΡΙΚΗ", "ΚΡΕΑΤΩΝ", "ΚΡΕΑΣ", "ΑΓΡΟΤΙΚΗ", "ΑΓΡΟΤΙΚΑ", "ΠΡΟΒΑΤΑ", "ΑΙΓΕΣ", "ΑΡΝΙΑ", "ΕΡΙΦΙΑ", "ΕΤΕΡΟΡΡΥΘΜΗ", "ΟΜΟΡΡΥΘΜΗ", "ΚΟΙΝΟΠΡΑΞΙΑ", "ΑΦΟΙ", "ΥΙΟΙ", "ΣΙΑ"]);
function compare(text: string, e: Expected) {
  const T = norm(text); const C = compact(text);
  const head = T.includes("ΔΗΛΩΝΩ") ? T.slice(0, T.indexOf("ΔΗΛΩΝΩ")) : T;  // στοιχεία δηλούντος πριν το «δηλώνω ότι»
  const words = (s: string) => norm(s).split(" ").filter((w) => w.length >= 4 && !GENERIC.has(w));
  const stem = (w: string) => w.length > 5 ? w.slice(0, w.length - 2) : w;
  const afm = !!e.traderAfm && C.includes(String(e.traderAfm).replace(/\D/g, ""));
  const tw = words(e.traderName); const traderName = tw.length > 0 && tw.every((w) => T.includes(stem(w)));
  const fw = words(e.farmerName); const farmer = fw.length > 0 && fw.some((w) => head.includes(stem(w)) || T.includes(stem(w) + " "));
  const farmCode = !!e.farmCode && C.includes(compact(e.farmCode));
  const plate = !!e.plate && (C.includes(compact(e.plate)) || latinToGreekPlate(C).includes(latinToGreekPlate(e.plate)));
  const num = (n: number) => new RegExp("(^|[^0-9])" + n + "([^0-9]|$)").test(T);
  const animals = num(Number(e.sheepGoats) || 0) && num(Number(e.lambsKids) || 0);
  let date = false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) {
    const [y, m, d] = e.date.split("-"); const forms = [`${d}/${m}/${y}`, `${+d}/${+m}/${y}`, `${d}-${m}-${y}`, `${d}.${m}.${y}`, `${+d}.${+m}.${y}`];
    const raw = text.replace(/\s+/g, " ");
    date = forms.some((f) => raw.includes(f));
  }
  return { afm, traderName, farmer, farmCode, plate, animals, date };
}

async function verifyPdf(u: Uint8Array, e: Expected, admin: ReturnType<typeof createClient>, exclude: { code?: string; reveal?: boolean }): Promise<Verify> {
  const out: Verify = { status: "failed", ok: false, code: "", sha256: await sha256Hex(u), pages: 0, checkedAt: new Date().toISOString(), govgr: { status: "skipped" }, match: {}, problems: [], warnings: [], snippet: "" };
  if (!(u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44 && u[3] === 0x46)) { out.problems.push("Το αρχείο δεν είναι PDF. Ανεβάστε το PDF που εκδόθηκε από το gov.gr."); return out; }
  let text = "";
  try { const r = await pdfText(u); text = r.text; out.pages = r.pages; } catch { out.problems.push("Το PDF δεν μπόρεσε να διαβαστεί."); return out; }
  const T = norm(text);
  out.snippet = text.replace(/\s+/g, " ").slice(0, 600);
  if (T.replace(/\s/g, "").length < 80) { out.problems.push("Το PDF δεν περιέχει αναγνώσιμο κείμενο (σαρωμένο ή φωτογραφία). Χρειάζεται το πρωτότυπο PDF του gov.gr."); return out; }
  if (!/ΥΠΕΥΘΥΝΗ ΔΗΛΩΣΗ|ΥΠΕΥΘΥΝΗΣ ΔΗΛΩΣΗΣ|1599/.test(T)) out.warnings.push("Δεν αναγνωρίστηκε ο τίτλος «Υπεύθυνη Δήλωση» στο έγγραφο.");
  out.code = findGovCode(text);
  if (!out.code) { out.problems.push("Δεν βρέθηκε κωδικός επαλήθευσης gov.gr στο έγγραφο. Δεκτές μόνο υπεύθυνες δηλώσεις που εκδόθηκαν μέσω gov.gr."); }
  // ταύτιση στοιχείων
  out.match = compare(text, e);
  const m = out.match;
  if (!m.afm && !m.traderName) out.problems.push("Η δήλωση δεν αναφέρει τον έμπορο (ΑΦΜ ή επωνυμία) της αίτησης.");
  if (!m.farmCode) out.problems.push(`Η δήλωση δεν αναφέρει τον κωδικό εκτροφής ${e.farmCode}.`);
  if (!m.farmer) out.problems.push(`Ο δηλών δεν ταυτίζεται με τον κτηνοτρόφο «${e.farmerName}».`);
  if (!m.plate) out.warnings.push("Δεν βρέθηκε ο αριθμός κυκλοφορίας του οχήματος στη δήλωση.");
  if (!m.animals) out.warnings.push("Ο αριθμός ζώων στη δήλωση δεν ταυτίζεται με την αίτηση.");
  if (!m.date) out.warnings.push("Η ημερομηνία άφιξης δεν αναφέρεται στη δήλωση.");
  // επαναχρησιμοποίηση
  if (out.code || out.sha256) {
    const q = admin.from("requests").select("code,status,vehicles").in("status", ACTIVE);
    const { data } = await q;
    for (const r of (data || []) as { code: string; vehicles: { declaration?: { govCode?: string; sha256?: string } }[] }[]) {
      if (exclude.code && r.code === exclude.code) continue;
      for (const v of r.vehicles || []) {
        const d = v.declaration || {};
        if ((out.code && d.govCode && d.govCode === out.code) || (d.sha256 && d.sha256 === out.sha256)) { out.problems.push(exclude.reveal ? `Η ίδια υπεύθυνη δήλωση έχει ήδη χρησιμοποιηθεί στην αίτηση ${r.code}.` : "Η ίδια υπεύθυνη δήλωση έχει ήδη χρησιμοποιηθεί σε άλλη αίτηση."); break; }
      }
    }
  }
  // gov.gr
  if (out.code) {
    const g = await govgrValidate(out.code);
    out.govgr = { status: g.status, http: g.http };
    if (g.status === "not_found") out.problems.push("Ο κωδικός επαλήθευσης δεν βρέθηκε στο gov.gr. Το έγγραφο δεν είναι έγκυρο.");
    if (g.status === "unreachable") out.warnings.push("Η υπηρεσία επαλήθευσης του gov.gr δεν απάντησε· θα ελεγχθεί από την Υπηρεσία.");
  }
  out.ok = out.problems.length === 0;
  out.status = !out.ok ? "failed" : out.govgr.status === "verified" ? (out.warnings.length ? "partial" : "verified") : "unverified";
  return out;
}

const expectedOf = (r: Record<string, unknown>, v: Record<string, unknown>): Expected => {
  const t = (r.trader || {}) as Record<string, string>;
  return { traderAfm: t.afm || "", traderName: t.name || "", farmerName: String(v.farmerName || ""), farmCode: String(v.farmCode || ""), plate: String(v.plate || ""), sheepGoats: Number(v.sheepGoats) || 0, lambsKids: Number(v.lambsKids) || 0, date: String(r.arrival_date || r.arrivalDate || "") };
};
const pub = (v: Verify) => ({ status: v.status, ok: v.ok, code: v.code, checkedAt: v.checkedAt, govgr: v.govgr, match: v.match, problems: v.problems, warnings: v.warnings, pages: v.pages });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const ctype = req.headers.get("content-type") || "";

    // ---- check: μία δήλωση, πριν την υποβολή ----
    if (ctype.includes("multipart/form-data")) {
      const fd = await req.formData();
      const file = fd.get("file"); const exp = fd.get("expected");
      if (!(file instanceof File)) return json({ error: "NO_FILE" }, 400);
      if (file.size > 8 * 1024 * 1024) return json({ error: "TOO_LARGE" }, 413);
      let e: Expected; try { e = JSON.parse(String(exp || "{}")); } catch { return json({ error: "BAD_EXPECTED" }, 400); }
      const u = new Uint8Array(await file.arrayBuffer());
      const v = await verifyPdf(u, e, admin, {});
      return json({ action: "check", ...pub(v) });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // ---- recheck: διαχειριστής ----
    if (action === "recheck") {
      const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
      let isAdmin = false;
      if (bearer && bearer.split(".").length === 3) {
        const { data: { user } } = await admin.auth.getUser(bearer);
        if (user) { const { data: p } = await admin.from("admin_profiles").select("user_id").eq("user_id", user.id).maybeSingle(); isAdmin = !!p; }
      }
      if (!isAdmin) return json({ error: "NOT_ALLOWED" }, 403);
      const code = String(body.code || "").toUpperCase();
      const { data: r } = await admin.from("requests").select("*").eq("code", code).maybeSingle();
      if (!r) return json({ error: "NOT_FOUND" }, 404);
      const vehicles = [...(r.vehicles || [])];
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i]; const p = v?.declaration?.path; if (!p) continue;
        const { data: blob, error } = await admin.storage.from("attachments").download(p);
        if (error || !blob) { vehicles[i] = { ...v, declaration: { ...v.declaration, verify: { status: "failed", ok: false, problems: ["Το αρχείο δεν βρέθηκε στον αποθηκευτικό χώρο."], warnings: [], match: {}, govgr: { status: "skipped" }, checkedAt: new Date().toISOString() } } }; continue; }
        const u = new Uint8Array(await blob.arrayBuffer());
        const ver = await verifyPdf(u, expectedOf(r, v), admin, { code, reveal: true });
        vehicles[i] = { ...v, declaration: { ...v.declaration, govCode: ver.code || v.declaration.govCode || "", sha256: ver.sha256, verify: pub(ver) } };
      }
      const { error: uErr } = await admin.from("requests").update({ vehicles }).eq("code", code);
      if (uErr) return json({ error: "DB", detail: uErr.message }, 500);
      return json({ action: "recheck", vehicles: vehicles.map((v) => v.declaration?.verify || null) });
    }

    // ---- submit: έλεγχος όλων των δηλώσεων από το Storage και καταχώριση ----
    if (action === "submit") {
      const row = body.request || {};
      if (!/^KEF-\d{6}-[A-Z0-9]{4}$/.test(String(row.code || ""))) return json({ error: "BAD_CODE" }, 400);
      const vehicles = Array.isArray(row.vehicles) ? [...row.vehicles] : [];
      if (!vehicles.length || vehicles.length > 10) return json({ error: "BAD_VEHICLES" }, 400);
      const problems: { vehicle: number; problems: string[]; warnings: string[] }[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i]; const p = v?.declaration?.path;
        if (!p || !String(p).startsWith(row.code + "/")) { problems.push({ vehicle: i, problems: ["Λείπει η υπεύθυνη δήλωση κτηνοτρόφου."], warnings: [] }); continue; }
        const { data: blob, error } = await admin.storage.from("attachments").download(p);
        if (error || !blob) { problems.push({ vehicle: i, problems: ["Το αρχείο της δήλωσης δεν βρέθηκε. Ανεβάστε το ξανά."], warnings: [] }); continue; }
        const u = new Uint8Array(await blob.arrayBuffer());
        const ver = await verifyPdf(u, expectedOf(row, v), admin, {});
        const key = ver.code || ver.sha256;
        if (seen.has(key)) ver.problems.push("Η ίδια δήλωση χρησιμοποιήθηκε για δύο οχήματα της αίτησης.");
        seen.add(key);
        ver.ok = ver.problems.length === 0;
        if (!ver.ok) { ver.status = "failed"; problems.push({ vehicle: i, problems: ver.problems, warnings: ver.warnings }); }
        vehicles[i] = { ...v, declaration: { ...v.declaration, govCode: ver.code, sha256: ver.sha256, verify: pub(ver) } };
      }
      if (problems.length) return json({ error: "DECLARATION", problems }, 422);
      const { error: iErr } = await admin.from("requests").insert({ ...row, vehicles });
      if (iErr) return json({ error: "DB", detail: iErr.message, code: (iErr.message.match(/[A-Z_]{6,}/) || [])[0] || "" }, 400);
      const { data: saved } = await admin.from("requests").select("*").eq("code", row.code).maybeSingle();
      return json({ action: "submit", row: saved });
    }
    return json({ error: "BAD_ACTION" }, 400);
  } catch (e) {
    return json({ error: "UNEXPECTED", detail: String(e).slice(0, 300) }, 500);
  }
});
