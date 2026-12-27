// ترتیب و عنوان فیلدها، مطابق عکس
const FIELDS = [
  ["serial", "سریال نوبت"],
  ["border", "نام مرز"],
  ["queueType", "نوع صف"],
  ["plate", "شماره پلاک"],
  ["turnType", "نوع نوبت"],
  ["receivedAt", "زمان دریافت نوبت"],
  ["status", "وضعیت"],
  ["tirpark", "تیرپارک"],
  ["serviceNumber", "شماره سرویس"],
  ["tirparkEntry", "زمان ورود به تیرپارک"],
  ["calledAt", "زمان فراخوان"],
  ["tirparkExit", "زمان خروج از تیرپارک"],
  ["customsAllowedAt", "زمان مجاز ورود به گمرک"],
  ["customsAcceptedAt", "زمان پذیرش گمرک"],
];

const form = document.getElementById("search");
const input = document.getElementById("serial");
const message = document.getElementById("message");
const result = document.getElementById("result");
const register = document.getElementById("register");
const registerMessage = document.getElementById("register-message");
const saveButton = document.getElementById("save");
const title = document.getElementById("title");

const REGISTER_ROUTE = "#/new";
const STORAGE_KEY = "nobat-records";
const REQUIRED = ["serial", "border", "plate"];
const DATES = ["receivedAt", "tirparkEntry", "calledAt", "tirparkExit", "customsAllowedAt", "customsAcceptedAt"];
const DATE_PATTERN = /^1[34]\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d$/;

function latinDigits(text) {
  return text
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660);
}

// ارقام فارسی/عربی به انگلیسی، حذف فاصله‌ها، حروف بزرگ
function normalize(text) {
  return latinDigits(text).replace(/[\s\u200c-\u200f]/g, "").toUpperCase();
}

// نوبت‌های ثبت‌شده در همین مرورگر، با کلید سریال
function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
}

function findRecord(serial) {
  const saved = loadSaved();
  if (Object.hasOwn(saved, serial)) return saved[serial];
  return RECORDS.find((r) => normalize(r.serial) === serial);
}

// ساخت فیلدهای فرم ثبت
document.getElementById("fields").append(
  ...FIELDS.map(([key, label]) => {
    const box = document.createElement("label");
    box.className = key === "serial" ? "box serial" : "box";
    const field = document.createElement("input");
    field.name = key;
    field.autocomplete = "off";
    if (key === "serial") field.dir = "ltr";
    if (DATES.includes(key)) {
      field.dir = "ltr";
      field.placeholder = "1405-06-11 15:59";
    }
    box.append(span("label", REQUIRED.includes(key) ? label + " *" : label), field);
    return box;
  })
);

function updateSaveButton() {
  const exists = findRecord(normalize(register.elements.serial.value));
  saveButton.textContent = exists ? "ذخیره تغییرات" : "ثبت نوبت";
  return exists;
}

function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

// فیلدهای خالی در استعلام نمایش داده نمی‌شوند
function show(record) {
  result.replaceChildren(
    ...FIELDS.filter(([key]) => record[key]).map(([key, label]) => {
      const box = document.createElement("div");
      box.className = key === "serial" ? "box serial" : "box";
      box.append(span("label", label), span("value", record[key]));
      return box;
    })
  );
}

// اطلاعات نوبت داخل خود لینک QR قرار می‌گیرد، چون گوشی به حافظه این مرورگر دسترسی ندارد
const SHARE_PREFIX = "#q=";
const sharedNote = document.getElementById("shared-note");
const qr = document.getElementById("qr");
const qrOutput = document.getElementById("qr-output");
const qrCanvas = document.getElementById("qr-canvas");
const qrDownload = document.getElementById("qr-download");
const qrMessage = document.getElementById("qr-message");
let currentRecord = null;

function encodeRecord(record) {
  const bytes = new TextEncoder().encode(JSON.stringify(FIELDS.map(([key]) => record[key] || "")));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeRecord(text) {
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const values = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
    const record = Object.fromEntries(FIELDS.map(([key], i) => [key, String(values[i] || "")]));
    return record.serial ? record : null;
  } catch { return null; }
}

function drawQr(text) {
  const code = qrcode(0, "L");
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  const cell = 8;
  const margin = 4 * cell;
  qrCanvas.width = qrCanvas.height = count * cell + 2 * margin;
  const ctx = qrCanvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, qrCanvas.width, qrCanvas.height);
  ctx.fillStyle = "#000";
  for (let row = 0; row < count; row++)
    for (let col = 0; col < count; col++)
      if (code.isDark(row, col)) ctx.fillRect(margin + col * cell, margin + row * cell, cell, cell);
}

document.getElementById("qr-make").addEventListener("click", async () => {
  const record = currentRecord;
  qrMessage.textContent = "";
  let origin = null;
  try { origin = (await (await fetch("/lan")).json()).origin; } catch { /* سرور اجرا نیست */ }
  if (record !== currentRecord) return;
  if (!origin) {
    qrMessage.textContent = "آدرس شبکه پیدا نشد. سایت را با server.js اجرا کنید و به وای‌فای وصل باشید.";
    return;
  }
  try {
    drawQr(origin + "/" + SHARE_PREFIX + encodeRecord(record));
  } catch {
    qrMessage.textContent = "اطلاعات این نوبت برای QR بیش از حد طولانی است.";
    return;
  }
  qrDownload.href = qrCanvas.toDataURL("image/png");
  qrDownload.download = "qr-" + record.serial + ".png";
  qrOutput.hidden = false;
  qrOutput.scrollIntoView({ block: "nearest" });
});

// نشانی صفحه (#ZN...) مشخص می‌کند چه چیزی نمایش داده شود
function render() {
  const registering = location.hash === REGISTER_ROUTE;
  title.textContent = registering ? "ثبت نوبت" : "استعلام نوبت";
  register.hidden = !registering;
  sharedNote.hidden = qr.hidden = qrOutput.hidden = true;
  qrMessage.textContent = "";
  currentRecord = null;
  if (registering) {
    form.hidden = result.hidden = true;
    register.reset();
    registerMessage.textContent = "";
    updateSaveButton();
    window.scrollTo(0, 0);
    return;
  }

  if (location.hash.startsWith(SHARE_PREFIX)) {
    const shared = decodeRecord(location.hash.slice(SHARE_PREFIX.length));
    message.className = "";
    message.textContent = shared ? "" : "این QR معتبر نیست.";
    input.value = "";
    form.hidden = Boolean(shared);
    result.hidden = sharedNote.hidden = !shared;
    if (shared) show(shared);
    window.scrollTo(0, 0);
    return;
  }

  let serial = location.hash.slice(1);
  try { serial = decodeURIComponent(serial); } catch { /* نشانی نامعتبر */ }
  serial = normalize(serial);

  const record = serial && findRecord(serial);
  message.className = "";
  message.textContent = serial && !record ? "نوبتی با این شماره یافت نشد." : "";
  input.value = serial;
  form.hidden = Boolean(record);
  result.hidden = !record;
  qr.hidden = !record;
  if (record) {
    currentRecord = record;
    show(record);
  }
  window.scrollTo(0, 0);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const serial = normalize(input.value);
  if (!serial) {
    message.className = "";
    message.textContent = "لطفا شماره قبض را وارد کنید.";
    input.focus();
    return;
  }
  const hash = "#" + encodeURIComponent(serial);
  if (location.hash === hash) render();
  else location.hash = hash;
});

// با وارد کردن سریالِ موجود، اطلاعاتش برای ویرایش بارگذاری می‌شود
register.elements.serial.addEventListener("change", () => {
  const record = updateSaveButton();
  registerMessage.textContent = "";
  if (!record) return;
  for (const [key] of FIELDS) register.elements[key].value = record[key] || "";
  registerMessage.textContent = "این نوبت قبلا ثبت شده است؛ می‌توانید آن را ویرایش کنید.";
});

register.addEventListener("submit", (event) => {
  event.preventDefault();
  const record = {};
  for (const [key, label] of FIELDS) {
    const field = register.elements[key];
    const value = key === "serial"
      ? normalize(field.value)
      : latinDigits(field.value).trim().replace(/\s+/g, " ");
    let error = "";
    if (!value && REQUIRED.includes(key)) error = `«${label}» را وارد کنید.`;
    else if (key === "serial" && !/^[A-Z0-9-]+$/.test(value)) error = "سریال فقط می‌تواند حرف انگلیسی و عدد باشد.";
    else if (value && DATES.includes(key) && !DATE_PATTERN.test(value)) error = `«${label}» باید مانند 1405-06-11 15:59 باشد.`;
    if (error) {
      registerMessage.textContent = error;
      field.focus();
      return;
    }
    record[key] = value;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadSaved(), [record.serial]: record }));
  } catch {
    registerMessage.textContent = "ذخیره انجام نشد؛ حافظه مرورگر در دسترس نیست.";
    return;
  }

  // بازگشت به صفحه استعلام با سریال آماده
  history.pushState(null, "", "#");
  render();
  input.value = record.serial;
  message.className = "success";
  message.textContent = "نوبت ثبت شد. برای مشاهده، «استعلام» را بزنید.";
});

window.addEventListener("hashchange", render);
render();
