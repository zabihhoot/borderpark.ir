// GET: استعلام یک نوبت (عمومی) — PUT: ثبت یا ویرایش (با رمز)
const KEYS = [
  "serial", "border", "queueType", "plate", "turnType", "receivedAt", "status", "tirpark",
  "serviceNumber", "tirparkEntry", "calledAt", "tirparkExit", "customsAllowedAt", "customsAcceptedAt",
];
const REQUIRED = ["serial", "border", "plate"];
const DATES = ["receivedAt", "tirparkEntry", "calledAt", "tirparkExit", "customsAllowedAt", "customsAcceptedAt"];
const DATE_PATTERN = /^1[34]\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d$/;
const SERIAL_PATTERN = /^[A-Z0-9-]{1,40}$/;

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function samePassword(given, expected) {
  if (!expected || typeof given !== "string") return false;
  const hash = (text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return crypto.subtle.timingSafeEqual(await hash(given), await hash(expected));
}

export async function onRequestGet({ params, env }) {
  if (!SERIAL_PATTERN.test(params.serial)) return json({ error: "not_found" }, 404);
  const row = await env.DB.prepare("SELECT data FROM records WHERE serial = ?").bind(params.serial).first();
  return row ? json(JSON.parse(row.data)) : json({ error: "not_found" }, 404);
}

export async function onRequestPut({ request, params, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid" }, 400); }
  if (!(await samePassword(body?.password, env.ADMIN_PASSWORD))) return json({ error: "password" }, 401);

  const record = {};
  for (const key of KEYS) {
    const value = body.record?.[key] ?? "";
    if (typeof value !== "string" || value.length > 200) return json({ error: "invalid" }, 400);
    if (!value && REQUIRED.includes(key)) return json({ error: "invalid" }, 400);
    if (value && DATES.includes(key) && !DATE_PATTERN.test(value)) return json({ error: "invalid" }, 400);
    record[key] = value;
  }
  if (record.serial !== params.serial || !SERIAL_PATTERN.test(record.serial)) return json({ error: "invalid" }, 400);

  // بدون replace، نوبت موجود بازنویسی نمی‌شود
  const conflict = body.replace === true
    ? "DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP"
    : "DO NOTHING";
  const { meta } = await env.DB
    .prepare(`INSERT INTO records (serial, data) VALUES (?, ?) ON CONFLICT (serial) ${conflict}`)
    .bind(record.serial, JSON.stringify(record)).run();
  return meta.changes ? json({ ok: true }) : json({ error: "exists" }, 409);
}
