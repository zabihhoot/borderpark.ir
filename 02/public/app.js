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

const recordUrl = (serial) => "/api/records/" + encodeURIComponent(serial);

// نوبت را از دیتابیس می‌خواند؛ اگر نبود null
async function findRecord(serial) {
  const response = await fetch(recordUrl(serial));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

const OFFLINE = "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.";
let renderId = 0; // پاسخ‌های دیررسیده‌ی صفحه قبلی نادیده گرفته می‌شوند
let editing = ""; // سریال نوبت موجودی که برای ویرایش بارگذاری شده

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

function setEditing(serial) {
  editing = serial;
  saveButton.textContent = serial ? "ذخیره تغییرات" : "ثبت نوبت";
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

// نشانی صفحه (#ZN...) مشخص می‌کند چه چیزی نمایش داده شود
async function render() {
  const id = ++renderId;
  const registering = location.hash === REGISTER_ROUTE;
  title.textContent = registering ? "ثبت نوبت" : "استعلام نوبت";
  register.hidden = !registering;
  if (registering) {
    form.hidden = result.hidden = true;
    register.reset();
    registerMessage.textContent = "";
    setEditing("");
    window.scrollTo(0, 0);
    return;
  }

  let serial = location.hash.slice(1);
  try { serial = decodeURIComponent(serial); } catch { /* نشانی نامعتبر */ }
  serial = normalize(serial);

  message.className = "";
  message.textContent = serial ? "در حال استعلام..." : "";
  input.value = serial;
  form.hidden = false;
  result.hidden = true;
  if (!serial) return;

  let record;
  try {
    record = await findRecord(serial);
  } catch {
    if (id === renderId) message.textContent = OFFLINE;
    return;
  }
  if (id !== renderId) return;
  message.textContent = record ? "" : "نوبتی با این شماره یافت نشد.";
  form.hidden = Boolean(record);
  result.hidden = !record;
  if (record) show(record);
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
async function loadForEdit(serial) {
  const id = renderId;
  setEditing("");
  registerMessage.textContent = "";
  if (!serial) return;
  let record;
  try { record = await findRecord(serial); } catch { return; } // سرور هنگام ثبت دوباره بررسی می‌کند
  if (!record || id !== renderId || normalize(register.elements.serial.value) !== serial) return;
  for (const [key] of FIELDS) register.elements[key].value = record[key] || "";
  setEditing(serial);
  registerMessage.textContent = "این نوبت قبلا ثبت شده است؛ می‌توانید آن را ویرایش کنید.";
}
register.elements.serial.addEventListener("change", () => loadForEdit(normalize(register.elements.serial.value)));

register.addEventListener("submit", async (event) => {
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

  const password = register.elements.password;
  if (!password.value) {
    registerMessage.textContent = "رمز ثبت را وارد کنید.";
    password.focus();
    return;
  }

  const id = renderId;
  saveButton.disabled = true;
  registerMessage.textContent = "در حال ثبت...";
  let status = 0;
  try {
    const response = await fetch(recordUrl(record.serial), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password.value, record, replace: editing === record.serial }),
    });
    status = response.status;
  } catch { /* status صفر می‌ماند */ }
  saveButton.disabled = false;
  if (id !== renderId) return;
  if (status === 409) {
    await loadForEdit(record.serial);
    return;
  }
  if (status !== 200) {
    registerMessage.textContent = status === 401 ? "رمز اشتباه است."
      : status === 400 ? "اطلاعات واردشده معتبر نیست." : OFFLINE;
    if (status === 401) password.focus();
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
