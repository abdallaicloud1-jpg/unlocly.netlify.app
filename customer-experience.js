import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm";

const supabase = createClient(
  "https://ezhfzllmmahcuyyysgzh.supabase.co",
  "sb_publishable_5Uw_vDKlVG99fqT6WPmy1g_JTWEVVBO",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);

const $ = (id) => document.getElementById(id);
let activeUser = null;
let servicesCache = [];
let deviceLoadInFlight = false;
let editingDeviceId = null;

const statusLabels = {
  pending: "بانتظار المراجعة",
  confirmed: "تم التأكيد",
  in_progress: "قيد التنفيذ",
  waiting_customer: "بانتظار بياناتك",
  completed: "مكتمل",
  rejected: "مرفوض",
  cancelled: "ملغي"
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function addStyles() {
  if ($("unlocly-experience-styles")) return;
  const style = el("style");
  style.id = "unlocly-experience-styles";
  style.textContent = `
    .ux-batch-studio{margin:12px 0;padding:15px;border:1px solid var(--border);border-radius:13px;background:var(--panel)}
    .ux-batch-studio h3{margin:5px 0;font-size:1rem}
    .ux-batch-studio p{margin:4px 0 10px}
    .ux-batch-tools{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
    .ux-batch-file{display:inline-flex;gap:8px;align-items:center;border:1px solid var(--border);border-radius:9px;padding:8px 11px;font-size:.82rem;cursor:pointer}
    .ux-batch-file input{max-width:190px;font-size:.75rem}
    .ux-batch-preview{margin-top:10px;display:grid;gap:7px}
    .ux-batch-summary{display:flex;gap:7px;flex-wrap:wrap}
    .ux-smartdesk{margin:18px 0 22px;padding:20px;border:1px solid var(--border);border-radius:16px;background:linear-gradient(135deg,var(--panel),var(--panel-2));}
    .ux-eyebrow{font-size:.72rem;font-weight:800;letter-spacing:1px;color:var(--text-dim)}
    .ux-smartdesk h3,.ux-device-panel h3{margin:5px 0 7px;font-size:1.12rem}
    .ux-smartdesk p,.ux-device-panel p{color:var(--text-dim);font-size:.84rem;margin:0 0 12px}
    .ux-smart-input{display:flex;gap:9px;align-items:stretch}
    .ux-smart-input textarea{flex:1;min-height:48px;max-height:120px;resize:vertical;border:1px solid var(--border);border-radius:10px;background:var(--bg);color:var(--text);padding:11px;font:inherit}
    .ux-smart-results{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:13px}
    .ux-smart-card,.ux-device-card,.ux-rescue-card{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:13px;min-width:0}
    .ux-smart-card h4,.ux-device-card h4{margin:0 0 5px;font-size:.9rem}
    .ux-smart-meta{display:flex;gap:7px;flex-wrap:wrap;margin:8px 0;color:var(--text-dim);font-size:.72rem}
    .ux-chip{display:inline-flex;align-items:center;padding:3px 8px;border-radius:999px;background:var(--panel-2);border:1px solid var(--border)}
    .ux-smart-card .btn{margin-top:6px}
    .ux-device-panel{display:grid;gap:14px}
    .ux-device-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .ux-device-form label{display:grid;gap:5px;font-size:.8rem;color:var(--text-dim)}
    .ux-device-form input,.ux-device-form select,.ux-device-form textarea{width:100%;min-width:0;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text);padding:9px;font:inherit}
    .ux-device-form .wide{grid-column:1/-1}
    .ux-device-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
    .ux-device-card small{display:block;color:var(--text-dim);font-size:.75rem}
    .ux-device-card .ux-device-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}
    .ux-rescue-wrap{display:grid;gap:9px;margin:12px 0}
    .ux-rescue-card{border-color:#d8a64b;background:color-mix(in srgb,var(--panel) 90%,#d8a64b 10%)}
    .ux-rescue-card strong{display:block;margin-bottom:4px}
    .ux-muted{color:var(--text-dim);font-size:.78rem}
    .ux-empty{padding:13px;border:1px dashed var(--border);border-radius:10px;color:var(--text-dim);font-size:.82rem}
    @media(max-width:560px){.ux-smart-input{flex-direction:column}.ux-device-form{grid-template-columns:1fr}.ux-device-form .wide{grid-column:auto}}
  `;
  document.head.append(style);
}


function parseBatchValues(raw) {
  const source = String(raw || "").replace(/^\uFEFF/, "").trim();
  const lines = source.split(/\r?\n/).filter(line => line.trim());
  const splitRow = line => line.split(/[,;\t]/).map(cell => cell.trim().replace(/^["']|["']$/g, "").trim());
  let rawValues = [];
  if (lines.length > 1) {
    const header = splitRow(lines[0]);
    const identifierColumn = header.findIndex(cell => /^(imei|imei number|serial|serial number|identifier|device identifier|device id|device_id|sn|number|imei\/serial)$/i.test(cell));
    if (identifierColumn >= 0) {
      rawValues = lines.slice(1).map(line => splitRow(line)[identifierColumn] || "");
    } else {
      rawValues = lines.flatMap(line => splitRow(line));
    }
  } else {
    rawValues = source.split(/[,;\t]/);
  }
  const headerWords = new Set(["imei","serial","serial number","identifier","device id","device_id","sn","number"]);
  const values = rawValues.map(value => value.trim().replace(/^["']|["']$/g, "").trim())
    .filter(value => value && !headerWords.has(value.toLowerCase()));
  const normalized = [];
  const seen = new Set();
  let duplicates = 0;
  for (const value of values) {
    const key = value.toLocaleUpperCase("en-US");
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key); normalized.push(value);
  }
  return { values: normalized, total: values.length, duplicates, invalid: normalized.filter(v => v.length < 4 || v.length > 120).length };
}

function csvCell(value) {
  const text = String(value ?? "");
  return '"' + text.replace(/"/g, '""') + '"';
}

function downloadCsv(filename, rows) {
  const csv = "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = el("a");
  anchor.href = url; anchor.download = filename; anchor.hidden = true;
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportQuickCheckReport() {
  if (!activeUser) { const message = $("quickCheckMessage"); if (message) message.textContent = "سجّل الدخول أولًا لتصدير سجل الفحوصات الخاص بحسابك."; return; }
  const buttons = [...document.querySelectorAll("[data-ux-export-checks]")];
  buttons.forEach(button => { button.disabled = true; button.textContent = "جاري تجهيز التقرير..."; });
  try {
    const { data, error } = await supabase.from("quick_check_items")
      .select("identifier_type,identifier_value,status,result_text,created_at,completed_at,services(name_ar)")
      .eq("user_id", activeUser.id).order("created_at", { ascending: false }).limit(1000);
    if (error) throw error;
    const rows = [["نوع الرقم","الرقم","الخدمة","الحالة","النتيجة","تاريخ الإنشاء","تاريخ الاكتمال"]];
    for (const item of data || []) rows.push([
      item.identifier_type, item.identifier_value, item.services?.name_ar || "فحص",
      statusLabels[item.status] || item.status, item.result_text || "",
      new Date(item.created_at).toLocaleString("en-GB"),
      item.completed_at ? new Date(item.completed_at).toLocaleString("en-GB") : ""
    ]);
    downloadCsv("Unlocly-Quick-Checks.csv", rows);
    buttons.forEach(button => button.textContent = "تصدير سجل الفحوصات");
  } catch (error) {
    buttons.forEach(button => button.textContent = "تعذر التصدير — حاول مجددًا");
    console.error("Unlocly report export:", error);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

function initBatchStudio() {
  const textarea = $("quickCheckIdentifiers"), submit = $("quickCheckSubmitBtn");
  const card = document.querySelector(".quick-check-card");
  if (!textarea || !submit || !card || $("uxBatchStudio")) return;
  const panel = el("section", "ux-batch-studio");
  panel.id = "uxBatchStudio";
  panel.append(el("span","ux-eyebrow","UNLOCLY BATCH STUDIO"));
  panel.append(el("h3","","إدارة الفحص الجماعي"));
  panel.append(el("p","ux-muted","الصق الأرقام أو استورد ملف CSV / TXT. هنراجع التكرار والتنسيق قبل إنشاء الطلب. الحد الحالي 25 رقمًا لكل طلب."));
  const tools = el("div","ux-batch-tools");
  const fileLabel = el("label","ux-batch-file","استيراد ملف CSV أو TXT");
  const file = el("input"); file.type = "file"; file.accept = ".csv,.txt,text/csv,text/plain"; file.id = "uxBatchFile";
  fileLabel.append(file);
  const normalize = el("button","btn btn-ghost","تنظيم القائمة"); normalize.type = "button";
  tools.append(fileLabel,normalize);
  const preview = el("div","ux-batch-preview"); preview.id = "uxBatchPreview"; preview.setAttribute("aria-live","polite");
  preview.append(el("div","ux-empty","أضف الأرقام لعرض ملخص القائمة."));
  panel.append(tools,preview);
  const actions = card.querySelector(".quick-check-actions");
  if (actions) actions.insertAdjacentElement("beforebegin",panel);
  else card.append(panel);
  const update = () => {
    const parsed = parseBatchValues(textarea.value);
    preview.replaceChildren();
    const summary = el("div","ux-batch-summary");
    summary.append(el("span","ux-chip","الإجمالي: "+parsed.total));
    summary.append(el("span","ux-chip","أرقام فريدة: "+parsed.values.length));
    summary.append(el("span","ux-chip","مكرر تم اكتشافه: "+parsed.duplicates));
    summary.append(el("span","ux-chip","تنسيق غير صالح: "+parsed.invalid));
    preview.append(summary);
    if (parsed.values.length > 25) preview.append(el("div","ux-empty","القائمة أكبر من الحد المسموح. قسّمها إلى طلبات منفصلة لا تتجاوز 25 رقمًا."));
    else if (parsed.invalid) preview.append(el("div","ux-empty","راجع الأرقام التي يقل طولها عن 4 أو يزيد عن 120 حرفًا."));
    else if (parsed.values.length) preview.append(el("div","ux-muted","القائمة جاهزة للمراجعة النهائية قبل إرسال الطلب."));
    else preview.append(el("div","ux-empty","أضف رقمًا واحدًا على الأقل."));
  };
  textarea.addEventListener("input",update);
  normalize.addEventListener("click",() => {
    const parsed = parseBatchValues(textarea.value);
    textarea.value = parsed.values.join("\n");
    update();
    textarea.focus();
  });
  file.addEventListener("change",async() => {
    const selected = file.files?.[0]; if (!selected) return;
    if (selected.size > 1024 * 1024) { preview.replaceChildren(el("div","ux-empty","الملف أكبر من 1 ميجابايت.")); file.value=""; return; }
    try {
      const content = await selected.text();
      const parsed = parseBatchValues(content);
      textarea.value = parsed.values.join("\n");
      update();
      if (parsed.duplicates) preview.append(el("div","ux-muted","تم استبعاد "+parsed.duplicates+" رقم مكرر من الملف."));
    } catch (_) { preview.replaceChildren(el("div","ux-empty","تعذر قراءة الملف. استخدم CSV أو TXT بترميز UTF-8.")); }
  });
  submit.addEventListener("click",event => {
    const parsed = parseBatchValues(textarea.value);
    if (parsed.values.length > 25 || !parsed.values.length || parsed.invalid) {
      event.preventDefault(); event.stopImmediatePropagation();
      update();
      $("quickCheckMessage").textContent = parsed.values.length > 25
        ? "الحد الأقصى 25 رقمًا في الطلب الواحد. قسّم القائمة أولًا."
        : parsed.invalid ? "راجع تنسيق الأرقام؛ الطول المقبول من 4 إلى 120 حرفًا." : "أدخل رقمًا واحدًا على الأقل.";
      return;
    }
    textarea.value = parsed.values.join("\n");
    if (parsed.duplicates) $("quickCheckMessage").textContent = "تم استبعاد "+parsed.duplicates+" رقم مكرر. راجع القائمة ثم أكمل الطلب.";
  }, true);
  window.UnloclyBatchStudio = { getValues: () => parseBatchValues(textarea.value).values };
  const exportButtons = [];
  const addExport = root => {
    if (!root || root.dataset.uxExportAdded === "1") return;
    root.dataset.uxExportAdded = "1";
    const button = el("button","btn btn-ghost","تصدير سجل الفحوصات");
    button.type = "button"; button.dataset.uxExportChecks = "1";
    button.addEventListener("click",exportQuickCheckReport);
    root.insertAdjacentElement("beforebegin",button);
    exportButtons.push(button);
  };
  addExport($("quickCheckHistory"));
  addExport($("customerQuickChecks"));
  const observer = new MutationObserver(() => {
    addExport($("quickCheckHistory")); addExport($("customerQuickChecks"));
  });
  observer.observe(card,{childList:true,subtree:true});
  if ($("accountPanel")) observer.observe($("accountPanel"),{childList:true,subtree:true});
  update();
}

function renderSmartDesk() {
  const catalog = $("servicesGrid");
  if (!catalog || $("unloclySmartDesk")) return;
  const root = el("section", "ux-smartdesk");
  root.id = "unloclySmartDesk";
  root.setAttribute("aria-labelledby", "unloclySmartDeskTitle");
  root.append(el("span", "ux-eyebrow", "UNLOCLY SMART DESK"));
  const smartTitle = el("h3", "", "مش عارف تختار الخدمة المناسبة؟");
  smartTitle.id = "unloclySmartDeskTitle";
  root.append(smartTitle);
  const intro = el("p", "", "اكتب نوع جهازك والمشكلة أو الخدمة اللي بتدور عليها، وهنرشح لك الخدمات الأقرب من الكتالوج الفعلي.");
  root.append(intro);
  const inputWrap = el("div", "ux-smart-input");
  const input = el("textarea");
  input.id = "uxSmartQuery";
  input.maxLength = 240;
  input.placeholder = "مثال: عايز أفحص iPhone أو أتابع مشكلة في جهاز Samsung...";
  input.setAttribute("aria-label", "اكتب نوع الجهاز أو الخدمة المطلوبة");
  const button = el("button", "btn", "اعرض الترشيحات");
  button.type = "button";
  inputWrap.append(input, button);
  root.append(inputWrap);
  const results = el("div", "ux-smart-results");
  results.id = "uxSmartResults";
  results.setAttribute("aria-live", "polite");
  results.append(el("div", "ux-empty", "ابدأ بوصف احتياجك علشان نعرض الخدمات الأقرب."));
  root.append(results);
  catalog.parentNode.insertBefore(root, catalog);
  button.addEventListener("click", () => recommendServices(input.value, results));
  input.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") recommendServices(input.value, results);
  });
}

function normalizeText(value) {
  return String(value || "").toLocaleLowerCase("ar")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function serviceRequirements(service) {
  const value = service.requirements;
  if (Array.isArray(value)) return value.map(item => typeof item === "string" ? item : item?.label || item?.name || "").filter(Boolean).join("، ");
  if (value && typeof value === "object") return Object.values(value).map(item => typeof item === "string" ? item : item?.label || "").filter(Boolean).join("، ");
  return typeof value === "string" ? value : "";
}

async function loadSmartServices() {
  const { data, error } = await supabase
    .from("services")
    .select("id,category_id,name_ar,name_en,description_ar,description_en,price,currency,estimated_hours,requirements,service_type,status,provider_id,archived_at")
    .eq("status", "active")
    .is("archived_at", null)
    .order("name_ar")
    .limit(500);
  if (error) throw error;
  servicesCache = data || [];
  const ids = [...new Set(servicesCache.map(s => s.category_id).filter(Boolean))];
  let categories = [];
  if (ids.length) {
    const result = await supabase.from("service_categories").select("id,name_ar,name_en").in("id", ids);
    if (!result.error) categories = result.data || [];
  }
  const byId = new Map(categories.map(c => [c.id, c]));
  servicesCache = servicesCache.map(s => ({ ...s, category: byId.get(s.category_id) || null }));
}

function enhanceCatalogCards() {
  if (!servicesCache.length) return;
  const grid = $("servicesGrid");
  if (!grid) return;
  for (const card of grid.querySelectorAll(".catalog-service-card")) {
    if (card.dataset.uxTruth === "1") continue;
    const title = card.querySelector("h3")?.textContent || "";
    const service = servicesCache.find(item => normalizeText(item.name_ar) === normalizeText(title));
    if (!service) continue;
    const truth = el("div","ux-smart-meta");
    truth.append(el("span","ux-chip",service.estimated_hours ? "مدة تقديرية: "+service.estimated_hours+" ساعة" : "المدة بعد مراجعة الطلب"));
    truth.append(el("span","ux-chip",service.provider_id ? "مزود مرتبط — التحقق من الجاهزية قبل التنفيذ" : "مراجعة وتنفيذ بواسطة فريق Unlocly"));
    const requirements = serviceRequirements(service);
    if (requirements) truth.append(el("span","ux-chip","المطلوب: "+requirements));
    const state = card.querySelector(".service-status");
    if (state) state.insertAdjacentElement("afterend",truth);
    else card.append(truth);
    card.dataset.uxTruth = "1";
  }
}

function scoreService(service, tokens, fullQuery) {
  const haystack = normalizeText([
    service.name_ar, service.name_en, service.description_ar, service.description_en,
    service.category?.name_ar, service.category?.name_en, service.service_type,
    serviceRequirements(service)
  ].join(" "));
  let score = 0;
  for (const token of tokens) {
    if (token.length < 2) continue;
    if (normalizeText(service.name_ar + " " + service.name_en).includes(token)) score += 5;
    else if (normalizeText(service.category?.name_ar + " " + service.category?.name_en).includes(token)) score += 3;
    else if (haystack.includes(token)) score += 2;
  }
  const normalizedQuery = normalizeText(fullQuery);
  if (normalizedQuery && haystack.includes(normalizedQuery)) score += 8;
  return score;
}

function focusService(service) {
  const grid = $("servicesGrid");
  if (!grid) return;
  const cards = [...grid.querySelectorAll(".catalog-service-card")];
  const card = cards.find(item => normalizeText(item.querySelector("h3")?.textContent) === normalizeText(service.name_ar));
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.style.outline = "3px solid var(--gold)";
    setTimeout(() => { card.style.outline = ""; }, 2400);
    const actions = [...card.querySelectorAll("button.btn:not(:disabled)")];
    const action = card.matches("button") ? card : actions[actions.length - 1];
    action?.click();
    return;
  }
  $("submit")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const msg = $("uxSmartResults");
  if (msg) msg.prepend(el("div", "ux-empty", "الخدمة ضمن الكتالوج، افتح القسم المناسب لعرض تفاصيلها."));
}

async function recommendServices(query, results) {
  const normalized = normalizeText(query);
  if (!normalized) {
    results.replaceChildren(el("div", "ux-empty", "اكتب وصفًا بسيطًا لاحتياجك أولًا."));
    return;
  }
  results.replaceChildren(el("div", "ux-empty", "بنراجع الخدمات المتاحة في الكتالوج..."));
  try {
    if (!servicesCache.length) await loadSmartServices();
    const tokens = normalized.split(/\s+/).filter(Boolean);
    const matches = servicesCache
      .map(service => ({ service, score: scoreService(service, tokens, query) }))
      .filter(item => item.score > 0)
      .sort((a,b) => b.score - a.score || (a.service.price ?? Number.MAX_SAFE_INTEGER) - (b.service.price ?? Number.MAX_SAFE_INTEGER))
      .slice(0, 6);
    results.replaceChildren();
    if (!matches.length) {
      results.append(el("div", "ux-empty", "ملقيناش تطابق واضح. جرّب تكتب اسم الجهاز أو كلمة من اسم الخدمة، أو افتح الدعم الفني لمساعدتك في الاختيار."));
      return;
    }
    for (const { service } of matches) {
      const card = el("article", "ux-smart-card");
      card.append(el("h4", "", service.name_ar));
      if (service.category?.name_ar) card.append(el("div", "ux-muted", service.category.name_ar));
      const meta = el("div", "ux-smart-meta");
      meta.append(el("span", "ux-chip", service.price == null ? "السعر بعد مراجعة الطلب" : new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(service.price))+" "+(service.currency || "EGP")));
      meta.append(el("span", "ux-chip", service.estimated_hours ? "تقدير: "+service.estimated_hours+" ساعة" : "المدة بعد المراجعة"));
      meta.append(el("span", "ux-chip", service.provider_id ? "مزود مرتبط — يلزم التحقق من جاهزيته" : "مراجعة فريق Unlocly"));
      card.append(meta);
      const req = serviceRequirements(service);
      if (req) card.append(el("p", "ux-muted", "المتطلبات: "+req));
      if (service.description_ar) card.append(el("p", "ux-muted", service.description_ar));
      const action = el("button", "btn", "افتح الخدمة");
      action.type = "button";
      action.addEventListener("click", () => focusService(service));
      card.append(action);
      results.append(card);
    }
    results.prepend(el("div", "ux-muted", "ترشيحات مبنية على الخدمات النشطة المسجلة في قاعدة البيانات. راجع السعر والمتطلبات قبل إرسال الطلب."));
  } catch (error) {
    results.replaceChildren(el("div", "ux-empty", "تعذر تحميل الترشيحات الآن. افتح الكتالوج مباشرة أو حاول مرة أخرى."));
    console.error("Unlocly Smart Desk:", error);
  }
}

function ensureDevicePassport() {
  const panel = $("accountPanel");
  const tabs = panel?.querySelector(".customer-account-tabs");
  if (!panel || !tabs || $("customerDevicePassportPanel")) return;
  const tab = el("button", "customer-tab", "مركز أجهزتي");
  tab.type = "button";
  tab.dataset.customerTab = "devices";
  tabs.append(tab);
  const section = el("section", "customer-settings-panel ux-device-panel");
  section.id = "customerDevicePassportPanel";
  section.hidden = true;
  section.append(el("span", "ux-eyebrow", "UNLOCLY DEVICE PASSPORT"));
  section.append(el("h3", "", "سجل أجهزتك في مكان واحد"));
  section.append(el("p", "", "احفظ اسم الجهاز وموديله وآخر 4 خانات فقط من الرقم التعريفي. لا تدخل IMEI أو Serial كاملًا هنا."));
  const form = el("form", "ux-device-form");
  form.id = "uxDeviceForm";
  const fields = [
    ["uxDeviceNickname","اسم مميز للجهاز","text","مثال: iPhone الشخصي"],
    ["uxDeviceBrand","الشركة","text","Apple / Samsung / Xiaomi"],
    ["uxDeviceModel","الموديل","text","iPhone 15 Pro"],
    ["uxDeviceIdentifierType","نوع الرقم","select",""],
    ["uxDeviceLast4","آخر 4 خانات فقط","text","1234"]
  ];
  for (const [id,label,type,placeholder] of fields) {
    const wrap = el("label");
    wrap.append(el("span","",label));
    let input;
    if (type === "select") {
      input = el("select"); input.innerHTML = '<option value="serial_last4">Serial — آخر 4 خانات</option><option value="imei_last4">IMEI — آخر 4 خانات</option><option value="none">بدون رقم تعريفي</option>';
    } else {
      input = el("input"); input.type = type; input.placeholder = placeholder; input.maxLength = id === "uxDeviceModel" ? 100 : 60;
      if (id === "uxDeviceLast4") { input.maxLength = 4; input.inputMode = "text"; }
    }
    input.id = id;
    if (id !== "uxDeviceLast4") input.required = true;
    wrap.append(input);
    if (id === "uxDeviceLast4") wrap.classList.add("wide");
    form.append(wrap);
  }
  const noteWrap = el("label","wide");
  noteWrap.append(el("span","","ملاحظات اختيارية"));
  const note = el("textarea"); note.id = "uxDeviceNotes"; note.rows = 2; note.maxLength = 1000; note.placeholder = "لون الجهاز أو ملحوظة تساعدك تميّزه...";
  noteWrap.append(note); form.append(noteWrap);
  const submit = el("button","btn","حفظ الجهاز في جواز أجهزتي"); submit.type = "submit"; submit.id = "uxDeviceSubmit"; form.append(submit);
  const cancel = el("button","btn btn-ghost","إلغاء التعديل"); cancel.type = "button"; cancel.id = "uxDeviceCancelEdit"; cancel.hidden = true; form.append(cancel);
  cancel.addEventListener("click", () => { editingDeviceId = null; form.reset(); submit.textContent = "حفظ الجهاز في جواز أجهزتي"; cancel.hidden = true; feedback.textContent = ""; $("uxDeviceLast4").disabled = false; });
  const feedback = el("div","ux-muted"); feedback.id = "uxDeviceFeedback"; feedback.setAttribute("role","status");
  const list = el("div","ux-device-list"); list.id = "uxDeviceList";
  section.append(form,feedback,el("h3","","أجهزتي المحفوظة"),list);
  const quickChecks = $("customerQuickChecksPanel");
  if (quickChecks) quickChecks.insertAdjacentElement("afterend",section);
  else panel.append(section);
  tab.addEventListener("click", () => {
    panel.querySelectorAll("[data-customer-tab]").forEach(button => button.classList.toggle("active", button === tab));
    panel.querySelectorAll(".customer-settings-panel").forEach(item => item.hidden = item !== section);
    $("myOrders").hidden = true; $("myNotifications").hidden = true;
    $("myOrders").previousElementSibling.hidden = true; $("myNotifications").previousElementSibling.hidden = true;
    $("myWallet").closest(".account-wallet").hidden = true;
    void loadDevices();
  });
  form.addEventListener("submit", saveDevice);
  $("uxDeviceIdentifierType").addEventListener("change", () => {
    const none = $("uxDeviceIdentifierType").value === "none";
    $("uxDeviceLast4").disabled = none;
    $("uxDeviceLast4").required = !none;
    $("uxDeviceLast4").placeholder = none ? "غير مطلوب" : "1234";
  });
}

async function saveDevice(event) {
  event.preventDefault();
  if (!activeUser) return;
  const feedback = $("uxDeviceFeedback"), button = $("uxDeviceForm")?.querySelector('button[type="submit"]');
  const type = $("uxDeviceIdentifierType").value;
  const last4 = $("uxDeviceLast4").value.trim();
  if (type !== "none" && !/^[0-9A-Za-z]{4}$/.test(last4)) {
    feedback.textContent = "اكتب آخر 4 خانات فقط من الرقم التعريفي.";
    return;
  }
  button.disabled = true; feedback.textContent = "جاري حفظ الجهاز...";
  try {
    const payload = {
      user_id: activeUser.id,
      nickname: $("uxDeviceNickname").value.trim(),
      brand: $("uxDeviceBrand").value.trim(),
      model: $("uxDeviceModel").value.trim(),
      identifier_type: type,
      identifier_last4: type === "none" ? null : last4,
      notes: $("uxDeviceNotes").value.trim() || null
    };
    const result = editingDeviceId
      ? await supabase.from("customer_devices").update(payload).eq("id",editingDeviceId).eq("user_id",activeUser.id)
      : await supabase.from("customer_devices").insert(payload);
    if (result.error) throw result.error;
    editingDeviceId = null;
    $("uxDeviceForm").reset();
    $("uxDeviceSubmit").textContent = "حفظ الجهاز في جواز أجهزتي";
    $("uxDeviceCancelEdit").hidden = true;
    feedback.textContent = "تم حفظ بيانات الجهاز.";
    await loadDevices();
  } catch (error) {
    feedback.textContent = "تعذر حفظ الجهاز: " + (error.message || "خطأ غير معروف");
  } finally { button.disabled = false; }
}

async function loadDevices() {
  if (!activeUser || deviceLoadInFlight) return;
  deviceLoadInFlight = true;
  const list = $("uxDeviceList");
  if (!list) { deviceLoadInFlight = false; return; }
  list.replaceChildren(el("div","ux-empty","جاري تحميل أجهزتك..."));
  try {
    const { data, error } = await supabase.from("customer_devices")
      .select("id,nickname,brand,model,identifier_type,identifier_last4,notes,created_at,updated_at")
      .eq("user_id",activeUser.id).order("updated_at",{ascending:false}).limit(50);
    if (error) throw error;
    list.replaceChildren();
    if (!data?.length) { list.append(el("div","ux-empty","لسه مفيش أجهزة محفوظة. أضف أول جهاز علشان تبدأ سجل أجهزتك.")); return; }
    for (const device of data) {
      const card = el("article","ux-device-card");
      card.append(el("h4","",device.nickname));
      card.append(el("div","",device.brand+" · "+device.model));
      card.append(el("small","",device.identifier_type === "none" ? "بدون رقم تعريفي" : (device.identifier_type === "imei_last4" ? "IMEI" : "Serial")+" · ••••"+device.identifier_last4));
      if (device.notes) card.append(el("p","ux-muted",device.notes));
      const history = el("div","ux-muted","جاري ربط سجل الطلبات...");
      card.append(history);
      const actions = el("div","ux-device-actions");
      const refresh = el("button","btn btn-ghost","عرض سجل الطلبات"); refresh.type = "button";
      refresh.addEventListener("click", async () => {
        history.textContent = "جاري تحميل السجل...";
        await loadDeviceHistory(device, history);
      });
      const edit = el("button","btn btn-ghost","تعديل"); edit.type = "button";
      edit.addEventListener("click", () => {
        editingDeviceId = device.id;
        $("uxDeviceNickname").value = device.nickname; $("uxDeviceBrand").value = device.brand; $("uxDeviceModel").value = device.model;
        $("uxDeviceIdentifierType").value = device.identifier_type; $("uxDeviceLast4").value = device.identifier_last4 || "";
        $("uxDeviceLast4").disabled = device.identifier_type === "none"; $("uxDeviceNotes").value = device.notes || "";
        $("uxDeviceSubmit").textContent = "حفظ التعديلات"; $("uxDeviceCancelEdit").hidden = false;
        $("uxDeviceFeedback").textContent = "أنت تعدّل الآن: "+device.nickname;
        $("uxDeviceForm").scrollIntoView({behavior:"smooth",block:"center"});
      });
      const remove = el("button","btn btn-ghost","حذف الجهاز"); remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!window.confirm("هل تريد حذف هذا الجهاز من جواز أجهزتك؟ لن يتم حذف أي طلبات قديمة.")) return;
        remove.disabled = true;
        const result = await supabase.from("customer_devices").delete().eq("id",device.id).eq("user_id",activeUser.id);
        if (result.error) { remove.disabled = false; $("uxDeviceFeedback").textContent = "تعذر حذف الجهاز."; return; }
        await loadDevices();
      });
      actions.append(refresh,edit,remove);
      card.append(actions);
      list.append(card);
      void loadDeviceHistory(device, history);
    }
  } catch (error) {
    list.replaceChildren(el("div","ux-empty","تعذر تحميل الأجهزة: "+(error.message || "خطأ غير معروف")));
  } finally { deviceLoadInFlight = false; }
}

async function loadDeviceHistory(device, root) {
  if (!activeUser) return;
  let query = supabase.from("orders")
    .select("id,order_number,service_name_snapshot,status,created_at,device_brand,device_model,device_identifier_last4")
    .eq("customer_id",activeUser.id)
    .eq("device_brand",device.brand).eq("device_model",device.model)
    .order("created_at",{ascending:false}).limit(12);
  if (device.identifier_last4) query = query.eq("device_identifier_last4",device.identifier_last4);
  const { data, error } = await query;
  root.replaceChildren();
  if (error) { root.textContent = "تعذر تحميل سجل الطلبات."; return; }
  let guestRows = [];
  const guestResult = await supabase.from("guest_orders").select("id,order_number,service_name_snapshot,status,created_at,device_brand,device_model,device_identifier_last4").eq("customer_id",activeUser.id).eq("device_brand",device.brand).eq("device_model",device.model).order("created_at",{ascending:false}).limit(12);
  if (!guestResult.error) guestRows = guestResult.data || [];
  const rows = [...(data || []).map(row=>({...row,source:"حساب"})),...guestRows.filter(row=>!device.identifier_last4 || row.device_identifier_last4===device.identifier_last4).map(row=>({...row,source:"طلب زائر مرتبط"}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,12);
  if (!rows.length) { root.textContent = "لا توجد طلبات مرتبطة بهذا الجهاز حتى الآن."; return; }
  root.append(el("strong","","سجل الطلبات"));
  for (const order of rows) {
    const line = el("small","", "#"+order.order_number+" · "+order.service_name_snapshot+" · "+(statusLabels[order.status] || order.status)+" · "+order.source+" · "+new Date(order.created_at).toLocaleDateString("ar-EG"));
    root.append(line);
  }
}

async function loadRescuePanel() {
  const panel = $("accountPanel");
  if (!panel || !activeUser) return;
  const featureFlag=await supabase.from("site_feature_flags").select("is_enabled").eq("key","service_sla").maybeSingle();
  if(featureFlag.data?.is_enabled===false){const existing=$("uxRescuePanel");if(existing)existing.hidden=true;return;}
  let root = $("uxRescuePanel");
  if (!root) { root = el("div","ux-rescue-wrap"); root.id = "uxRescuePanel"; panel.insertBefore(root,panel.querySelector(".customer-account-tabs")); }
  root.replaceChildren();
  try {
    const { data, error } = await supabase.from("orders")
      .select("id,order_number,service_id,service_name_snapshot,status,created_at,services(estimated_hours)")
      .eq("customer_id",activeUser.id)
      .in("status",["confirmed","in_progress"])
      .order("created_at",{ascending:true}).limit(30);
    if (error) throw error;
    const serviceIds=[...new Set((data||[]).map(order=>order.service_id).filter(Boolean))];
    const slaResult=serviceIds.length?await supabase.from("service_sla_targets").select("service_id,target_hours,warning_percent,is_enabled").in("service_id",serviceIds):{data:[]};
    const slaByService=new Map((slaResult.data||[]).filter(x=>x.is_enabled).map(x=>[x.service_id,{hours:Number(x.target_hours),warning:Number(x.warning_percent||80)}]));
    const now = Date.now();
    const delayed = (data || []).map(order=>{const sla=slaByService.get(order.service_id);const hours=sla?.hours||Number(order.services?.estimated_hours||0);const warning=sla?.warning||80;const elapsed=now-new Date(order.created_at).getTime();return {...order,_slaHours:hours,_slaWarning:warning,_slaOverdue:hours>0&&elapsed>hours*3600000,_slaAlert:hours>0&&elapsed>hours*warning/100*3600000};}).filter(order=>order._slaAlert);
    if (!delayed.length) { root.hidden = true; return; }
    root.hidden = false;
    root.append(el("div","ux-muted","UNLOCLY RESCUE · متابعة استباقية"));
    for (const order of delayed.slice(0,5)) {
      const card = el("article","ux-rescue-card");
      card.append(el("strong","", "طلب #"+order.order_number+(order._slaOverdue?" تجاوز مدة التنفيذ المستهدفة":" اقترب من تجاوز مدة التنفيذ")));
      card.append(el("div","","الخدمة: "+order.service_name_snapshot));
      card.append(el("p","ux-muted",order._slaOverdue?"تجاوز الطلب مدة التنفيذ المستهدفة. المدة تقديرية وليست ضمانًا؛ فريق الدعم يمكنه مراجعة الحالة.":"وصل الطلب إلى حد التنبيه المحدد في إعدادات مدة التنفيذ. المدة تقديرية وليست ضمانًا."));
      const action = el("button","btn","اطلب متابعة من الدعم"); action.type = "button";
      action.addEventListener("click", () => {
        const tab = panel.querySelector('[data-customer-tab="support"]');
        tab?.click();
        if ($("supportSubject")) $("supportSubject").value = "متابعة الطلب #"+order.order_number;
        if ($("supportMessage")) $("supportMessage").value = "أرجو مراجعة حالة الطلب #"+order.order_number+" الخاص بخدمة "+order.service_name_snapshot+".";
        $("customerSupportPanel")?.scrollIntoView({behavior:"smooth",block:"start"});
      });
      card.append(action); root.append(card);
    }
  } catch (error) {
    console.warn("Unlocly Rescue:",error);
    root.hidden = true;
  }
}

function onSession(user) {
  activeUser = user || null;
  if (!activeUser) {
    $("uxRescuePanel")?.remove();
    return;
  }
  ensureDevicePassport();
  void loadRescuePanel();
}

async function init() {
  addStyles();
  initBatchStudio();
  renderSmartDesk();
  try {
    const { data } = await supabase.auth.getSession();
    onSession(data?.session?.user || null);
  } catch (_) {}
  supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(() => onSession(session?.user || null));
  });
  window.addEventListener("unlocly:catalog-ready", () => {
    servicesCache = [];
    void loadSmartServices().then(enhanceCatalogCards).catch(() => {});
  });
  void loadSmartServices().then(enhanceCatalogCards).catch(() => {});
  const catalogGrid = $("servicesGrid");
  if (catalogGrid && window.MutationObserver) {
    const observer = new MutationObserver(() => enhanceCatalogCards());
    observer.observe(catalogGrid,{childList:true,subtree:true});
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",init,{once:true});
else init();


// Unlocly Service Compare, Care reports, and customer Rental/Activation Passport.
function initCompareAndCare() {
  const catalog = $("servicesGrid");
  if (catalog && !$("uxServiceCompare")) {
    const root = el("section","ux-smartdesk"); root.id="uxServiceCompare";
    root.append(el("span","ux-eyebrow","UNLOCLY SERVICE COMPARE"));
    root.append(el("h3","","قارن الخدمات قبل ما تطلب"));
    root.append(el("p","","اختار خدمات من نفس القسم لمقارنة السعر والمتطلبات والمدة وطريقة التنفيذ."));
    const controls=el("div","ux-smart-input");
    const category=el("select"); category.id="uxCompareCategory";
    category.style.cssText="flex:1;min-width:180px;padding:10px;border:1px solid var(--border);border-radius:9px;background:var(--bg);color:var(--text);font:inherit";
    const go=el("button","btn","عرض المقارنة");go.type="button";
    controls.append(category,go);root.append(controls);
    const choices=el("div","ux-smart-results");choices.id="uxCompareChoices";root.append(choices);
    const result=el("div","ux-smart-results");result.id="uxCompareResult";root.append(result);
    catalog.parentNode.insertBefore(root,catalog);
    const render=()=>{
      if(!servicesCache.length){choices.replaceChildren(el("div","ux-empty","جاري تحميل الخدمات النشطة..."));return;}
      const categories=[...new Map(servicesCache.filter(s=>s.category).map(s=>[s.category.id,s.category])).values()];
      const previous=category.value;
      category.replaceChildren(new Option("اختر القسم",""));
      categories.forEach(c=>category.add(new Option(c.name_ar,c.id)));
      if(categories.some(c=>c.id===previous))category.value=previous;
      choices.replaceChildren();
      const selected=category.value;
      const list=servicesCache.filter(s=>!selected||s.category_id===selected);
      if(!list.length){choices.append(el("div","ux-empty","لا توجد خدمات نشطة في هذا القسم حاليًا."));return;}
      for(const service of list){
        const label=el("label","ux-smart-card");
        const check=el("input");check.type="checkbox";check.value=service.id;check.style.marginInlineEnd="8px";
        label.append(check,el("strong","",service.name_ar));
        label.append(el("div","ux-muted",service.price==null?"السعر بعد مراجعة الطلب":Number(service.price).toLocaleString("ar-EG")+" "+(service.currency||"EGP")));
        choices.append(label);
      }
    };
    category.addEventListener("change",render);
    go.addEventListener("click",()=>{
      const ids=[...choices.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
      result.replaceChildren();
      if(ids.length<2||ids.length>4){result.append(el("div","ux-empty","اختار خدمتين إلى أربع خدمات للمقارنة."));return;}
      for(const s of servicesCache.filter(item=>ids.includes(item.id))){
        const card=el("article","ux-smart-card");
        card.append(el("h4","",s.name_ar));
        card.append(el("div","ux-smart-meta",s.price==null?"السعر غير محدد":Number(s.price).toLocaleString("ar-EG")+" "+(s.currency||"EGP")));
        card.append(el("p","ux-muted",s.estimated_hours?("المدة التقديرية: "+s.estimated_hours+" ساعة"):"المدة تحدد بعد المراجعة"));
        card.append(el("p","ux-muted","التنفيذ: "+(s.provider_id?"مزود مرتبط؛ الجاهزية تحتاج تحقق":"مراجعة فريق Unlocly")));
        const req=serviceRequirements(s);if(req)card.append(el("p","ux-muted","المتطلبات: "+req));
        if(s.description_ar)card.append(el("p","ux-muted",s.description_ar));
        result.append(card);
      }
      result.prepend(el("div","ux-muted","المقارنة مبنية على بيانات الكتالوج الحالية؛ السعر والمدة النهائيان يخضعان لتأكيد الطلب."));
    });
    if(servicesCache.length)render();
    else void loadSmartServices().then(render).catch(()=>choices.replaceChildren(el("div","ux-empty","تعذر تحميل الخدمات للمقارنة.")));
  }
}

function ensurePassportAndCare() {
  const panel=$("accountPanel"),tabs=panel?.querySelector(".customer-account-tabs");
  if(!panel||!tabs||$("uxPassportCarePanel"))return;
  const tab=el("button","customer-tab","التأجيرات والتفعيلات");tab.type="button";tab.dataset.customerTab="passports";tabs.append(tab);
  const section=el("section","customer-settings-panel ux-device-panel");section.id="uxPassportCarePanel";section.hidden=true;
  section.append(el("span","ux-eyebrow","UNLOCLY PASSPORT"));
  section.append(el("h3","","سجل التأجيرات والتفعيلات"));
  section.append(el("p","","هنا هتلاقي السجلات التي أضافها فريق Unlocly لحسابك، مع الحالة وتاريخ البداية والانتهاء."));
  const list=el("div","ux-device-list");list.id="uxPassportList";section.append(list);
  const loyalty=el("div","ux-device-panel");loyalty.style.marginTop="18px";
  loyalty.append(el("h3","","Unlocly Loyalty — نقاطك"));
  const loyaltySummary=el("div","ux-device-card");loyaltySummary.id="uxCustomerLoyaltySummary";loyaltySummary.textContent="جاري تحميل رصيد النقاط...";loyalty.append(loyaltySummary);
  section.append(loyalty);
  async function loadCustomerLoyalty(){
    loyaltySummary.textContent="جاري تحميل رصيد النقاط...";
    try{
      const {data,error}=await supabase.rpc("customer_loyalty_summary");if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      loyaltySummary.replaceChildren();
      if(!row||!row.is_enabled){loyaltySummary.append(el("p","ux-muted","برنامج الولاء غير مفعّل حاليًا."));return;}
      loyaltySummary.append(el("h4","","رصيدك: "+Number(row.points_balance||0).toLocaleString("ar-EG")+" نقطة"));
      loyaltySummary.append(el("p","ux-muted","إجمالي النقاط المكتسبة: "+Number(row.earned_points||0).toLocaleString("ar-EG")));
      loyaltySummary.append(el("p","ux-muted","النقاط تُحتسب وفق قواعد البرنامج على الطلبات المؤهلة المكتملة بالجنيه المصري. النقاط ليست رصيدًا نقديًا."));
    }catch(e){loyaltySummary.textContent="تعذر تحميل نقاط الولاء حاليًا.";}
  }
  void loadCustomerLoyalty();
  const care=el("div","ux-device-panel");care.style.marginTop="18px";
  care.append(el("h3","","Unlocly Care — تقرير خدماتك"));
  care.append(el("p","","صدّر سجل طلباتك ونتائج الردود المسجلة على حسابك في ملف CSV."));
  const exportBtn=el("button","btn","تصدير تقرير خدماتي");exportBtn.type="button";
  const status=el("div","ux-muted");status.id="uxCareStatus";
  care.append(exportBtn,status);section.append(care);
  const anchor=$("customerQuickChecksPanel")||panel.querySelector(".customer-account-tabs");
  anchor.insertAdjacentElement("afterend",section);
  tab.addEventListener("click",()=>{
    panel.querySelectorAll("[data-customer-tab]").forEach(b=>b.classList.toggle("active",b===tab));
    panel.querySelectorAll(".customer-settings-panel").forEach(p=>p.hidden=p!==section);
    ["myOrders","myNotifications"].forEach(id=>{if($(id)){$(id).hidden=true;$(id).previousElementSibling && ($ (id).previousElementSibling.hidden=true);}});
    $("myWallet")?.closest(".account-wallet")?.setAttribute("hidden","");
    void loadCustomerPassports();
  });
  async function loadCustomerPassports(){
    list.replaceChildren(el("div","ux-empty","جاري تحميل سجلاتك..."));
    const {data,error}=await supabase.from("customer_service_passports")
      .select("id,service_kind,title,reference_code,status,started_at,expires_at,customer_note,created_at")
      .eq("customer_id",activeUser.id).order("created_at",{ascending:false}).limit(100);
    list.replaceChildren();
    if(error){list.append(el("div","ux-empty","تعذر تحميل السجلات حاليًا."));return;}
    if(!data?.length){list.append(el("div","ux-empty","لا توجد تأجيرات أو تفعيلات مسجلة على حسابك حتى الآن."));return;}
    for(const item of data){
      const card=el("article","ux-device-card");
      const kind=item.service_kind==="rental"?"تأجير":item.service_kind==="activation"?"تفعيل":"خدمة";
      card.append(el("h4","",item.title));
      card.append(el("div","ux-muted",kind+" · "+({active:"نشط",expired:"منتهي",revoked:"ملغي",completed:"مكتمل",pending:"قيد المراجعة"}[item.status]||item.status)));
      if(item.reference_code)card.append(el("small","","المرجع: "+item.reference_code));
      if(item.started_at)card.append(el("small","","البداية: "+new Date(item.started_at).toLocaleString("ar-EG")));
      if(item.expires_at)card.append(el("small","","الانتهاء: "+new Date(item.expires_at).toLocaleString("ar-EG")));
      if(item.customer_note)card.append(el("p","ux-muted",item.customer_note));
      list.append(card);
    }
  }
  exportBtn.addEventListener("click",async()=>{
    exportBtn.disabled=true;status.textContent="جاري تجهيز التقرير...";
    try{
      const {data,error}=await supabase.from("orders")
        .select("order_number,service_name_snapshot,status,payment_status,quoted_amount,currency,created_at,response_code,response_message,responded_at")
        .eq("customer_id",activeUser.id).order("created_at",{ascending:false}).limit(1000);
      if(error)throw error;
      const rows=[["رقم الطلب","الخدمة","الحالة","حالة الدفع","المبلغ","العملة","تاريخ الطلب","كود الرد","النتيجة المسجلة","تاريخ الرد"]];
      for(const o of data||[])rows.push([o.order_number,o.service_name_snapshot,statusLabels[o.status]||o.status,o.payment_status,o.quoted_amount??"",o.currency,o.created_at,o.response_code||"",o.response_message||"",o.responded_at||""]);
      downloadCsv("Unlocly-Care-Orders.csv",rows);status.textContent="تم تجهيز التقرير من سجلات حسابك.";
    }catch(e){status.textContent="تعذر إنشاء التقرير. حاول مرة أخرى.";}
    finally{exportBtn.disabled=false;}
  });
}

const previousInit=init;
async function initExtendedExperience(){
  initCompareAndCare();
  const account=$("accountPanel");
  if(account){
    const {data}=await supabase.auth.getSession();
    activeUser=data?.session?.user||activeUser;
    if(activeUser)ensurePassportAndCare();
    supabase.auth.onAuthStateChange((_event,session)=>{activeUser=session?.user||null;if(activeUser)ensurePassportAndCare();});
  }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>void initExtendedExperience(),{once:true});
else void initExtendedExperience();
