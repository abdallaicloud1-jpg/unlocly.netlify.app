import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm";

const SUPABASE_URL = "https://ezhfzllmmahcuyyysgzh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5Uw_vDKlVG99fqT6WPmy1g_JTWEVVBO";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = (id) => document.getElementById(id);
const backdrop = $("authBackdrop");
const authForm = $("authForm");
const authMessage = $("authMessage");
const authTabs = [...document.querySelectorAll(".auth-tab")];
let authMode = "login";
let currentUser = null;
let serviceCache = [];

function message(text, type = "") {
  authMessage.textContent = text;
  authMessage.className = "auth-message" + (type ? " " + type : "");
}
function openAuth(mode = "login") {
  setAuthMode(mode);
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  if (!currentUser) setTimeout(() => $("authEmail").focus(), 50);
}
function closeAuth() {
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}
function setAuthMode(mode) {
  authMode = mode;
  authTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === mode));
  $("authNameRow").hidden = mode !== "signup";
  $("authPhoneRow").hidden = mode !== "signup";
  $("authTitle").textContent = mode === "signup" ? "إنشاء حساب جديد" : "تسجيل الدخول";
  $("authSubmitBtn").textContent = mode === "signup" ? "إنشاء الحساب" : "دخول";
  $("authPassword").autocomplete = mode === "signup" ? "new-password" : "current-password";
  $("accountPanel").hidden = true;
  $("authForm").hidden = false;
  message("");
}

$("authOpenBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("authCloseBtn")?.addEventListener("click", closeAuth);
backdrop?.addEventListener("click", (event) => { if (event.target === backdrop) closeAuth(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && backdrop.classList.contains("open")) closeAuth(); });
authTabs.forEach((tab) => tab.addEventListener("click", () => setAuthMode(tab.dataset.mode)));
$("accountOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));

function statusLabel(status) {
  return ({
    pending: "بانتظار المراجعة",
    confirmed: "تم التأكيد",
    in_progress: "قيد التنفيذ",
    waiting_customer: "بانتظار ردك",
    completed: "مكتمل",
    rejected: "مرفوض",
    cancelled: "ملغي"
  })[status] || "قيد المراجعة";
}

async function loadServices() {
  const grid = $("servicesGrid");
  const select = $("f_service");
  const { data, error } = await supabase
    .from("services")
    .select("id,name_ar,description_ar,price,currency,estimated_hours,requirements,service_type")
    .eq("status", "active")
    .order("name_ar", { ascending: true });
  if (error) {
    grid.textContent = "تعذر تحميل الخدمات حاليًا. حاول مرة أخرى لاحقًا.";
    select.innerHTML = '<option value="">تعذر تحميل الخدمات</option>';
    console.error("catalog load failed", error.message);
    return;
  }
  serviceCache = data || [];
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "اختر الخدمة المطلوبة";
  select.append(empty);
  grid.replaceChildren();
  if (!serviceCache.length) {
    grid.textContent = "سيتم إضافة الخدمات المعتمدة إلى الكتالوج قريبًا.";
    return;
  }
  serviceCache.forEach((service) => {
    const option = document.createElement("option");
    option.value = service.id;
    option.textContent = service.name_ar;
    select.append(option);

    const card = document.createElement("article");
    card.className = "svc-card";
    card.dataset.search = (service.name_ar + " " + (service.description_ar || "")).toLocaleLowerCase("ar");
    const icon = document.createElement("div");
    icon.className = "emoji";
    icon.textContent = service.service_type === "diagnostics" ? "🔎" :
      service.service_type === "repair" ? "🛠️" :
      service.service_type === "network_eligibility" ? "📶" :
      service.service_type === "account_recovery" ? "🧾" :
      service.service_type === "software_support" ? "💻" : "🎓";
    const title = document.createElement("h3");
    title.textContent = service.name_ar;
    const price = document.createElement("div");
    price.className = "price";
    price.textContent = service.price == null ? "السعر بعد مراجعة تفاصيل الطلب" : new Intl.NumberFormat("ar-EG").format(service.price) + " " + service.currency;
    const note = document.createElement("div");
    note.className = "note";
    note.textContent = service.description_ar || "تفاصيل الخدمة متاحة عند تقديم الطلب";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = "اطلب الخدمة";
    button.addEventListener("click", () => {
      select.value = service.id;
      $("submit").scrollIntoView({ behavior: "smooth", block: "start" });
      if (!currentUser) openAuth("login");
    });
    card.append(icon, title, price, note, button);
    grid.append(card);
  });
}

const searchInput = document.querySelector(".search-box input");
searchInput?.addEventListener("input", () => {
  const term = searchInput.value.trim().toLocaleLowerCase("ar");
  document.querySelectorAll("#servicesGrid .svc-card").forEach((card) => {
    card.hidden = !!term && !card.dataset.search.includes(term);
  });
});

async function showAccount() {
  openAuth("login");
  $("authForm").hidden = true;
  $("accountPanel").hidden = false;
  $("authTitle").textContent = "حسابي";
  $("accountName").textContent = currentUser.user_metadata?.display_name || "حساب العميل";
  $("accountEmail").textContent = currentUser.email || "";
  const orders = $("myOrders");
  orders.textContent = "جاري تحميل طلباتك...";
  const { data, error } = await supabase
    .from("orders")
    .select("id,order_number,service_name_snapshot,device_model,status,created_at")
    .eq("customer_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(30);
  orders.replaceChildren();
  if (error) {
    orders.textContent = "تعذر تحميل الطلبات. أعد المحاولة.";
    return;
  }
  if (!data?.length) {
    orders.textContent = "لا توجد طلبات حتى الآن.";
    return;
  }
  data.forEach((order) => {
    const row = document.createElement("div");
    row.className = "my-order";
    const title = document.createElement("b");
    title.textContent = "طلب #" + order.order_number + " · " + order.service_name_snapshot;
    const detail = document.createElement("small");
    detail.textContent = (order.device_model || "جهاز غير محدد") + " · " + statusLabel(order.status) + " · " + new Date(order.created_at).toLocaleDateString("ar-EG");
    row.append(title, detail);
    orders.append(row);
  });
}
$("signOutBtn")?.addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) message("تعذر تسجيل الخروج. حاول مرة أخرى.", "error");
  else { currentUser = null; closeAuth(); updateAuthButton(); }
});

function updateAuthButton() {
  const button = $("authOpenBtn");
  if (button) button.textContent = currentUser ? "حسابي" : "دخول / حساب جديد";
}
supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateAuthButton();
  if (currentUser && backdrop.classList.contains("open")) {
    queueMicrotask(() => showAccount());
  }
});
const { data: initialAuth } = await supabase.auth.getUser();
currentUser = initialAuth?.user || null;
updateAuthButton();

authForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;
  const submit = $("authSubmitBtn");
  submit.disabled = true;
  message(authMode === "signup" ? "جاري إنشاء الحساب..." : "جاري تسجيل الدخول...");
  try {
    if (authMode === "signup") {
      const displayName = $("authName").value.trim();
      const phone = $("authPhone").value.trim();
      if (!displayName) throw new Error("اكتب اسمك أولًا.");
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { display_name: displayName, phone } }
      });
      if (error) throw error;
      if (data.session) {
        message("تم إنشاء الحساب وتسجيل الدخول بنجاح.", "success");
      } else {
        message("تم إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني، ثم ارجع وسجّل الدخول.", "success");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      message("تم تسجيل الدخول بنجاح.", "success");
    }
  } catch (error) {
    message(error.message || "حدث خطأ غير متوقع. حاول مرة أخرى.", "error");
  } finally {
    submit.disabled = false;
  }
});

$("submitBtn")?.addEventListener("click", async () => {
  if (!currentUser) {
    openAuth("login");
    message("سجّل الدخول أولًا، وبعدها أرسل طلبك.", "error");
    return;
  }
  const serviceId = $("f_service").value;
  const model = $("f_model").value.trim();
  const last4 = $("f_last4").value.trim();
  const customerName = $("f_name").value.trim();
  const customerPhone = $("f_phone").value.trim();
  if (!customerName || !customerPhone) {
    alert("اكتب اسمك ورقم التواصل.");
    return;
  }
  const notes = "اسم العميل: " + customerName + "\\n" +
    "رقم التواصل: " + customerPhone + "\\n" +
    "نوع الجهاز: " + $("f_device").value + "\\n";
  if (!serviceId || !model) {
    alert("اختر الخدمة واكتب موديل الجهاز.");
    return;
  }
  if (!$("f_owner").checked) {
    alert("يجب تأكيد أنك مالك الجهاز أو مفوض من مالكه.");
    return;
  }
  if (last4 && !/^\d{4}$/.test(last4)) {
    alert("اكتب آخر أربعة أرقام فقط أو اترك الحقل فارغًا.");
    return;
  }
  const extraNotes = notes + "\n" + "تفاصيل إضافية: " + (document.getElementById("f_customer_notes")?.value || "");
  const button = $("submitBtn");
  button.disabled = true;
  button.textContent = "جاري حفظ الطلب...";
  const { data, error } = await supabase.rpc("create_customer_order", {
    p_service_id: serviceId,
    p_device_brand: $("f_device").value,
    p_device_model: model,
    p_identifier_last4: last4 || null,
    p_customer_notes: extraNotes.slice(0, 1900)
  });
  button.disabled = false;
  button.textContent = "إرسال الطلب إلى حسابي";
  if (error) {
    alert("لم يتم حفظ الطلب: " + error.message);
    return;
  }
  const result = $("orderResult");
  result.style.display = "block";
  result.textContent = "تم حفظ طلبك بنجاح. رقم الطلب الداخلي: " + String(data).slice(0, 8).toUpperCase() + ". يمكنك متابعة الحالة من حسابك.";
  $("f_name").value = "";
  $("f_phone").value = "";
  $("f_model").value = "";
  $("f_last4").value = "";
  $("f_owner").checked = false;
  showAccount();
});

await loadServices();
