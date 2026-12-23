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
let selectedOrderService = null;
let selectedOrderPayment = null;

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
$("homeOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("homeWalletBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("mobileOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("mobileAccountBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));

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



async function loadOrderPaymentOptions() {
  const root = $("orderPaymentOptions");
  const detail = $("orderPaymentDetail");
  if (!root) return;
  root.replaceChildren();
  detail.hidden = true;
  selectedOrderPayment = null;
  if (!currentUser) { root.textContent = "سجّل الدخول لعرض وسائل الدفع ورصيد محفظتك."; return; }
  const [{data: methods, error: methodsError},{data: wallets, error: walletError}] = await Promise.all([
    supabase.from("payment_methods").select("id,name,instructions,currency").eq("is_enabled",true).order("sort_order"),
    supabase.from("wallet_accounts").select("currency,balance").eq("customer_id",currentUser.id)
  ]);
  if (methodsError || walletError) { root.textContent = "تعذر تحميل وسائل الدفع أو رصيد المحفظة. حاول إعادة فتح الطلب."; return; }
  const options = [];
  (methods || []).forEach(method => options.push({type:"method",id:method.id,name:method.name,currency:method.currency,instructions:method.instructions || "لا توجد تعليمات إضافية لهذه الوسيلة."}));
  (wallets || []).forEach(wallet => options.push({type:"wallet",id:"wallet:"+wallet.currency,name:"رصيد المحفظة",currency:wallet.currency,balance:Number(wallet.balance || 0),instructions:"سيتم التحقق من الرصيد وخصم قيمة الطلب فقط بعد اعتماد السعر النهائي وموافقتك."}));
  options.push({type:"later",id:"later",name:"تحديد وسيلة الدفع لاحقًا",currency:"",instructions:"سيتم التواصل معك لتحديد وسيلة الدفع قبل بدء التنفيذ."});
  options.forEach((option,index) => {
    const label=document.createElement("label"); label.className="order-payment-option";
    const radio=document.createElement("input"); radio.type="radio"; radio.name="orderPaymentChoice"; radio.value=option.id;
    if(index===options.length-1 && options.length===1) radio.checked=true;
    const copy=document.createElement("span"); const title=document.createElement("b"); title.textContent=option.type==="wallet" ? "المحفظة · "+option.currency : option.name;
    const sub=document.createElement("small");
    sub.textContent=option.type==="wallet" ? "الرصيد المتاح: "+new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(option.balance)+" "+option.currency : option.currency ? "العملة: "+option.currency : "بدون اختيار وسيلة الآن";
    copy.append(title,sub); label.append(radio,copy); root.append(label);
    radio.addEventListener("change",()=>{selectedOrderPayment=option;detail.textContent=(option.currency ? "العملة: "+option.currency+"\n" : "")+option.instructions;detail.hidden=false;});
    if(radio.checked){selectedOrderPayment=option;detail.textContent=option.instructions;detail.hidden=false;}
  });
}

function openServiceOrder(service) {
  selectedOrderService = service;
  $("serviceOrderTitle").textContent = service.name_ar || "تفاصيل الخدمة";
  $("orderServiceIcon").textContent = service.service_type === "diagnostics" ? "🔎" : service.service_type === "repair" ? "🛠️" : "📱";
  $("orderServicePrice").textContent = service.price == null ? "يحدد بعد مراجعة الطلب" : new Intl.NumberFormat("ar-EG").format(service.price) + " " + (service.currency || "EGP");
  const hours = service.estimated_hours ? "المدة التقديرية: " + service.estimated_hours + " ساعة" : "المدة تحدد بعد المراجعة";
  $("orderServiceTime").textContent = hours;
  $("orderSideTime").textContent = hours;
  $("orderModel").value = "";
  $("orderIdentifier").value = "";
  $("orderNotes").value = service.requirements || "";
  $("orderError").textContent = "";
  $("orderOwnerConfirm").checked = false;
  $("orderCustomerName").value = $("f_name").value || currentUser?.user_metadata?.display_name || "";
  $("orderCustomerPhone").value = $("f_phone").value || currentUser?.user_metadata?.phone || "";
  $("serviceOrderBackdrop").classList.add("open");
  $("serviceOrderBackdrop").setAttribute("aria-hidden","false");
  document.body.style.overflow = "hidden";
  loadOrderPaymentOptions();
}
function closeServiceOrder() {
  $("serviceOrderBackdrop").classList.remove("open");
  $("serviceOrderBackdrop").setAttribute("aria-hidden","true");
  document.body.style.overflow = "";
}
$("serviceOrderClose")?.addEventListener("click", closeServiceOrder);
$("orderCancelBtn")?.addEventListener("click", closeServiceOrder);
$("serviceOrderBackdrop")?.addEventListener("click", (event) => {
  if (event.target === $("serviceOrderBackdrop")) closeServiceOrder();
});
$("orderContinueBtn")?.addEventListener("click", async () => {
  if (!selectedOrderService) return;
  if (!currentUser) {
    closeServiceOrder();
    openAuth("login");
    message("سجّل الدخول أولًا، ثم افتح الخدمة وأرسل الطلب.", "error");
    return;
  }
  const model = $("orderModel").value.trim();
  const name = $("orderCustomerName").value.trim();
  const phone = $("orderCustomerPhone").value.trim();
  const last4 = $("orderIdentifier").value.trim();
  if (!model || !name || !phone) {
    $("orderError").textContent = "أكمل الاسم ورقم التواصل وموديل الجهاز.";
    return;
  }
  if (last4 && !/^\d{4}$/.test(last4)) {
    $("orderError").textContent = "اكتب آخر أربعة أرقام فقط أو اترك الحقل فارغًا.";
    return;
  }
  if (!$("orderOwnerConfirm").checked) {
    $("orderError").textContent = "يرجى تأكيد ملكية الجهاز أو التفويض من مالكه.";
    return;
  }
  const button = $("orderContinueBtn");
  button.disabled = true;
  button.textContent = "جاري إرسال الطلب...";
  $("orderError").textContent = "";
  try {
    const paymentLabel = selectedOrderPayment ? (selectedOrderPayment.type === "wallet" ? "المحفظة " + selectedOrderPayment.currency : selectedOrderPayment.name) : "سيتم تحديدها لاحقًا";
    const paymentInfo = selectedOrderPayment?.instructions || "";
    const details = "اسم العميل: " + name + "\nرقم التواصل: " + phone + "\nوسيلة الدفع المختارة: " + paymentLabel + "\nتعليمات الدفع: " + paymentInfo + "\nتفاصيل إضافية: " + $("orderNotes").value.trim();
    const { data, error } = await supabase.rpc("create_customer_order", {
      p_service_id: selectedOrderService.id,
      p_device_brand: $("orderBrand").value,
      p_device_model: model,
      p_identifier_last4: last4 || null,
      p_customer_notes: details.slice(0,1900)
    });
    if (error) throw error;
    closeServiceOrder();
    $("orderResult").style.display = "block";
    $("orderResult").textContent = "تم إرسال طلبك بنجاح. رقم الطلب: " + String(data).slice(0,8).toUpperCase() + ". يمكنك متابعة الحالة من حسابك.";
    showAccount();
  } catch (error) {
    $("orderError").textContent = error.message || "تعذر إرسال الطلب. حاول مرة أخرى.";
  } finally {
    button.disabled = false;
    button.textContent = "متابعة وإرسال الطلب";
  }
});

let catalogCategories=[];
let catalogSelectedCategory=null;
let catalogAppleView=0;
let catalogServices=[];
function brandForCategory(category){
 const slug=(category.slug||"").toLowerCase();
 if(slug.includes("apple")) return "apple";
 if(slug.includes("xiaomi")) return "xiaomi";
 if(slug.includes("samsung")) return "samsung";
 if(slug.includes("honor")) return "honor";
 if(slug.includes("huawei")) return "huawei";
 if(slug.includes("remote")||slug.includes("technician")) return "remote";
 if(slug.includes("rental")) return "rental";
 if(slug.includes("software-activations")) return "activation";
 if(slug.includes("software-boxes")) return "boxes";
 if(slug.includes("credit-topup")) return "credit";
 return "other";
}
function serviceBrand(service){
 const category=catalogCategories.find(c=>c.id===service.category_id);
 const brand=category?brandForCategory(category):"other";
 if(brand!=="other") return brand;
 if(category) return "other";
 if(["consultation"].includes(service.service_type)) return "remote";
 return "other";
}
function categoryServices(category){
 const brand=brandForCategory(category);
 return catalogServices.filter(s=>s.category_id===category.id || (brand!=="other" && serviceBrand(s)===brand));
}
function renderCatalogCategories(){
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent="الأقسام الرئيسية";
 $("catalogStepHint").textContent="اختر القسم لعرض الخدمات المتاحة داخله";
 $("catalogBackBtn").hidden=true;
 $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> الأقسام";
 const brands=["apple","xiaomi","samsung","huawei","honor","remote","rental","activation","boxes","credit"];
 const labels={apple:["خدمات Apple","","تشخيص وصيانة ودعم أجهزة iPhone وiPad وMac وغيرها"],xiaomi:["خدمات Xiaomi","●","خدمات Xiaomi وRedmi وPOCO والدعم الفني"],samsung:["خدمات Samsung","S","خدمات أجهزة Galaxy والتشخيص والصيانة"],huawei:["خدمات Huawei","H","خدمات أجهزة Huawei والتشخيص والصيانة والدعم الفني"],honor:["خدمات HONOR","H","خدمات أجهزة HONOR والدعم الفني"],remote:["الصيانة والدعم عن بُعد","🌐","تشخيص واستشارات فنية عن بُعد للأجهزة ومراكز الصيانة"],rental:["أدوات للإيجار","🧰","استأجر أدوات ومعدات الفنيين حسب مدة الإيجار والتوفر"],activation:["تفعيلات البرامج","⚡","تفعيلات البرامج والخدمات البرمجية المرخصة"],boxes:["بوكسات السوفت وير","🧩","أدوات وبوكسات السوفت وير ودعمها الفني"],credit:["شحن الكريديت","💳","شحن أرصدة الخدمات ومزودي البرامج"]};
 const rootSlugs={apple:"apple-services",xiaomi:"xiaomi-services",samsung:"samsung-services",huawei:"huawei-services",honor:"honor-services",remote:"remote-support",rental:"tools-rental",activation:"software-activations",boxes:"software-boxes",credit:"credit-topup"};
 const roots=brands.map(brand=>catalogCategories.find(c=>c.slug===rootSlugs[brand])).filter(Boolean);
 roots.forEach(category=>{
  const brand=brandForCategory(category),meta=labels[brand],count=categoryServices(category).length;
  const tile=document.createElement("button");tile.type="button";tile.className="category-tile";tile.dataset.brand=brand;
  const icon=document.createElement("span");icon.className="tile-icon";
   const logoUrls={apple:"https://cdn.simpleicons.org/apple/FFFFFF",xiaomi:"https://cdn.simpleicons.org/xiaomi/FF6900",samsung:"https://cdn.simpleicons.org/samsung/1428A0",huawei:"https://cdn.simpleicons.org/huawei/CF0A2C"};
   if(logoUrls[brand]){const logo=document.createElement("img");logo.src=logoUrls[brand];logo.alt=brand+" logo";logo.loading="lazy";logo.decoding="async";icon.append(logo);}
   else if(brand==="rental"){icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 13l-3-3 3.7-3.7Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
   else icon.textContent=meta[1];
  const title=document.createElement("h3");title.textContent=meta[0];
  const desc=document.createElement("p");desc.textContent=meta[2];
  const bottom=document.createElement("div");bottom.className="tile-bottom";
  const qty=document.createElement("span");qty.className="tile-count";qty.textContent=count+" خدمة";
  const go=document.createElement("span");go.textContent="استعرض الخدمات ←";
  bottom.append(qty,go);tile.append(icon,title,desc,bottom);
  tile.addEventListener("click",()=>{if(brand==="rental"){renderRentalTools(category);document.body.classList.add("rental-explorer-open");}else if(brand==="apple"){catalogAppleView=1;renderCatalogServices(category);}else renderCatalogServices(category);});
  grid.append(tile);
 });
 if(!grid.children.length){const empty=document.createElement("div");empty.className="catalog-empty";empty.textContent="لا توجد أقسام متاحة حاليًا.";grid.append(empty);}
}
const RENTAL_TOOL_CATEGORIES = [
 {name:"UnlockTool",icon:"🔓",services:[
  ["UnlockTool | إيجار 6 ساعات (4 Source)",51.33],
  ["UnlockTool | إيجار 6 ساعات (4 Source) (24x7)",51.92],
  ["UnlockTool | إيجار 6 ساعات (1 Source)",48.38],
  ["UnlockTool | إيجار 6 ساعات | Api 2 (4 Source)",54.28],
  ["UnlockTool | إيجار حساب 6 ساعات (3 Source)",45.43],
  ["UnlockTool | إيجار حساب 6 ساعات (2 Source)",70.80],
  ["UnlockTool | إيجار 12 ساعة (1 Source)",96.17],
  ["UnlockTool | إيجار حساب 12 ساعة (3 Source)",76.11],
  ["UnlockTool | إيجار حساب 24 ساعة (3 Source)",92.04]
 ]},
 {name:"DFT PRO Tool",icon:"🧰",services:[
  ["DFT PRO Tool | حساب 40 ساعة (2 Source)",162.25],
  ["DFT PRO Tool | حساب 40 ساعة (1 Source)",118.00],
  ["Dft Pro Tool Rent 48 Hour",129.80],
  ["Dft Pro Tool Rent [48 Hours]",122.13],
  ["Dft Pro Tool Rent 48 Hour [Emergency]",128.62]
 ]},
 {name:"TSM-Tool-PRO",icon:"🧰",services:[
  ["Tsm tool [12H]",92.63],
  ["Tsm tool [24H]",124.49],
  ["TSM-Tools Rent [5 hours] | Source #2",76.70],
  ["Tsm tool [6H]",66.67],
  ["TSM Tool Pro/TSM Pro Edition Rent (5 Hours) - [instant-Auto API 24x7]",61.95],
  ["TSM-Tools Rent [Time: 6 Hours] | Source #2",73.75],
  ["TSM-Tools Rent [5 hours] V1",64.31],
  ["TSM TOOL RENT 5 Hour V2 (Emergency)",64.90],
  ["TSM Tool | حساب 5 ساعات (1 Source)",70.80],
  ["TSM Tools | حساب 5 ساعات (2 Source)",88.50]
 ]},
 {name:"TFM Tool",icon:"🧰",services:[
  ["TFM Tool | حساب 6 ساعات (2 Source)",103.25],
  ["TFM Tool | إيجار 5 ساعات (1 Source)",59.00],
  ["TFM Tool | إيجار 6 ساعات (4 Source)",62.54]
 ]},
 {name:"EFT PRO",icon:"🧰",services:[
  ["EFT_Pro Digital Tool Login | (6 Hours) #1",79.06],
  ["EFT_Pro Digital Tool Login | (12 Hours) #2",96.76],
  ["إعادة فتح البوكس والدونجل للطلبات الخاصة بـ EFT فقط (1 Source)",0.00],
  ["EFT_Pro Digital Tool Login | (24 Hours) #3",113.87],
  ["EFT PRO | إيجار حساب 60 دقيقة (1 Source)",123.90],
  ["EFT PRO | إيجار دونجل 30 دقيقة (3 Source)",85.55]
 ]},
 {name:"SK Unlocker",icon:"🧰",services:[
  ["SK Unlocker PRO+Tablet | إيجار حساب 12 ساعة (3 Source)",86.73],
  ["SK Unlocker PRO+Tablet | إيجار حساب 24 ساعة (3 Source)",107.38],
  ["SK Unlocker PRO+Tablet | إيجار حساب 6 ساعات (3 Source)",65.49]
 ]}
];
const RENTAL_TOOL_NAMES = [
 "UnlockTool","DFT PRO Tool","Octoplus","TSM-Tool-PRO","TFM Tool","CM2 Dongle",
 "AMT Android Multi Tool","AndroidWinTool (AWT)","CP-Tools","MDM FIX Tool",
 "CF Tools","SK Unlocker","Pandora Tool","SIGMA PLUS","UMT BOX","EFT PRO",
 "Samsung Tool CellTool","MST MobileSea","Hydra Tool","KG Killer Tool",
 "Griffin-Unlocker","AnonySHU Tool","Z3X -- SamS Tool","TR-TOOLS",
 "RENT TOOLS","TMT Pro","RENT TOOLS 2"
];
let selectedRentalTool=null;
function renderRentalTools(category){
 document.body.classList.add("rental-explorer-open");
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent="أدوات للإيجار";
 $("catalogStepHint").textContent="اختر الأداة لعرض الخدمات المتاحة وأسعار الإيجار";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> أدوات للإيجار";
 RENTAL_TOOL_NAMES.forEach(name=>{
  const data=RENTAL_TOOL_CATEGORIES.find(item=>item.name===name);
  const card=document.createElement("button");card.type="button";card.className="catalog-service-card rental-tool-card rental-tool-button";
  const icon=document.createElement("div");icon.className="emoji rental-tool-icon";icon.textContent=data?.icon||"🧰";
  const title=document.createElement("h3");title.textContent=name;
  const note=document.createElement("div");note.className="note";note.textContent=data?data.services.length+" خدمات متاحة":"الخدمات والتفاصيل ستُضاف لاحقًا";
  card.append(icon,title,note);
  if(data) card.addEventListener("click",()=>renderRentalServices(data));
  else card.disabled=true;
  grid.append(card);
 });
}
function renderRentalServices(tool){
 selectedRentalTool=tool;
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent=tool.name;
 $("catalogStepHint").textContent="الخدمات والأسعار كما وردت في الصور المرسلة";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> أدوات للإيجار <span>›</span> "+tool.name;
 tool.services.forEach(([name,price])=>{
  const card=document.createElement("article");card.className="catalog-service-card rental-service-card";
  const icon=document.createElement("div");icon.className="emoji rental-tool-icon";icon.textContent=tool.icon;
  const title=document.createElement("h3");title.textContent=name;
  const amount=document.createElement("div");amount.className="price";amount.textContent=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(price)+" ج.م";
  const note=document.createElement("div");note.className="note";note.textContent="راجع تفاصيل الخدمة قبل تقديم الطلب";
  const button=document.createElement("button");button.type="button";button.className="btn rental-request-btn";button.textContent="طلب الخدمة";button.addEventListener("click",()=>openRentalRequest(tool,name,price));
  card.append(icon,title,amount,note,button);grid.append(card);
 });
}
let selectedRentalRequest=null;
let rentalRequestStep=1;
function rentalFormatPrice(price){return new Intl.NumberFormat("ar-EG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(price)+" ج.م";}
function setRentalStep(step){
 rentalRequestStep=step;
 const screens=[...document.querySelectorAll(".rental-step-screen")];
 screens.forEach(el=>el.hidden=Number(el.dataset.step)!==step);
 document.querySelectorAll(".rental-progress div").forEach((el,index)=>{
  el.classList.toggle("active",index+1===step);
  el.classList.toggle("done",index+1<step);
  const b=el.querySelector("b");if(b)b.textContent=index+1<step?"✓":String(index+1);
 });
 $("rentalRequestHeading").textContent=step===1?"بيانات الخدمة":step===2?"الدفع":step===3?"تأكيد الطلب":"استلام الطلب";
 $("rentalRequestSubtitle").textContent=step===1?"راجع وصف الخدمة ومدتها وسعرها قبل المتابعة":step===2?"اختر وسيلة الدفع وراجع بيانات التحويل":step===3?"راجع ملخص الطلب قبل التأكيد":"تفاصيل الخطوة التالية";
}
function openRentalRequest(tool,serviceName,price){
 selectedRentalRequest={tool:tool.name,serviceName,price};
 $("rentalRequestTool").textContent=tool.name;
 $("rentalRequestService").textContent=serviceName;
 $("rentalRequestPrice").textContent=rentalFormatPrice(price);
 $("rentalRequestPriceCopy").textContent=rentalFormatPrice(price);
 $("rentalPaymentAmount").textContent=rentalFormatPrice(price);
 $("rentalConfirmAmount").textContent=rentalFormatPrice(price);
 const sixHours=/6 ساعات/i.test(serviceName);
 $("rentalServiceDuration").textContent=sixHours?"مدة الإيجار: 6 ساعات":"مدة الإيجار موضحة في اسم الخدمة";
 $("rentalServiceAccess").textContent=/Source/i.test(serviceName)?(serviceName.match(/\d+\s*Source/i)||["عدد المصادر كما هو موضح باسم الخدمة"])[0]:"تفاصيل الوصول حسب باقة الخدمة";
 $("rentalServiceDescription").textContent=tool.name==="UnlockTool"?"خدمة إيجار وصول مؤقت إلى خدمة UnlockTool حسب الباقة المختارة. راجع مدة الإيجار وعدد المصادر الموضحين في اسم الخدمة.":"خدمة إيجار مؤقتة حسب الباقة والمدة الموضحتين في اسم الخدمة.";
 $("rentalPaymentMethod").value="";
 $("rentalPayerPhone").value="";
 $("rentalPaymentMessage").textContent="";
 $("rentalRequestMessage").textContent="";
 $("rentalRequestBackdrop").classList.add("open");
 $("rentalRequestBackdrop").setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";
 setRentalStep(1);
}
function closeRentalRequest(){
 $("rentalRequestBackdrop").classList.remove("open");
 $("rentalRequestBackdrop").setAttribute("aria-hidden","true");
 document.body.style.overflow="";
}
$("rentalRequestClose")?.addEventListener("click",closeRentalRequest);
$("rentalRequestCancel")?.addEventListener("click",closeRentalRequest);
$("rentalRequestBackdrop")?.addEventListener("click",e=>{if(e.target===$("rentalRequestBackdrop"))closeRentalRequest();});
$("rentalRequestContinue")?.addEventListener("click",()=>setRentalStep(2));
$("rentalPaymentBack")?.addEventListener("click",()=>setRentalStep(1));
$("rentalPaymentContinue")?.addEventListener("click",()=>{
 const method=$("rentalPaymentMethod").value;
 if(!method){$("rentalPaymentMessage").textContent="اختر وسيلة الدفع أولًا.";return;}
 $("rentalConfirmMethod").textContent=$("rentalPaymentMethod").selectedOptions[0].textContent;
 $("rentalConfirmAmount").textContent=rentalFormatPrice(selectedRentalRequest.price);
 $("rentalConfirmService").textContent=selectedRentalRequest.serviceName;
 setRentalStep(3);
});
$("rentalConfirmBack")?.addEventListener("click",()=>setRentalStep(2));
$("rentalRequestDone")?.addEventListener("click",closeRentalRequest);
$("rentalConfirmOrder")?.addEventListener("click",()=>{
 $("rentalRequestMessage").textContent="هذه معاينة لتصميم الطلب فقط. لن يتم إرسال طلب أو تنفيذ دفع حتى ربط النظام واعتماد بيانات الدفع الرسمية.";
 setRentalStep(4);
});
const APPLE_CHECK_SERVICES = [{"name":"اتشك كلين-لوست ايفون - iCloud Clean/Lost Status ✔️","price":1.77},{"name":"✅ اتشيك iCloud كامل | كلين + لوست + الشبكة | iPhone iPad Check | Clean Lost Carrier (1)","price":5.9},{"name":"✅ اتشيك iCloud كامل | كلين + لوست + الشبكة | iPhone iPad Check | Clean Lost Carrier (2)","price":14.75},{"name":"اتشك سولد صغير فقط - Sold By mini Info","price":59},{"name":"اتشك سولد فقط - Sold By Info","price":73.75},{"name":"اتشك كامل للجهاز سولد وكيز - Full GSX ⚡","price":88.5},{"name":"iPHONE MODEL COLOR & CAPACITY","price":1.18},{"name":"XIAOMI | REDMI | POCO WARRANTY INFO","price":4.72},{"name":"APPLE WARRANTY STATUS - BY SERIAL","price":1.18},{"name":"iPHONE CARRIER & CHIMAERA DETECT","price":5.9},{"name":"iPHONE CARRIER & FMI & BLACKLIST - S2","price":12.39},{"name":"APPLE GSX PREMIUM - PROMO","price":34.22},{"name":"BRAZIL BLACKLIST STATUS","price":4.72},{"name":"APPLE ACTIVATION STATUS - PRO","price":1.77},{"name":"UNITY CELLECOR INFO","price":0.59},{"name":"SPARX INFO","price":0.59},{"name":"NOTHING PHONE INFO","price":1.18},{"name":"VERIZON USA STATUS - PRO","price":3.54},{"name":"CSPIRE USA STATUS - PRO","price":4.13},{"name":"TRACFONE USA STATUS - PRO","price":2.95},{"name":"XFINITY USA STATUS - PRO","price":4.13},{"name":"APPLE PART NUMBER - MPN","price":7.08},{"name":"SAMSUNG KNOX GUARD INFO","price":13.57},{"name":"SAMSUNG INFO","price":3.54},{"name":"APPLE GSX REPAIR ELIGIBILITY","price":8.26},{"name":"VIVO | IQOO INFO","price":0.59},{"name":"APPLE CARRIER + MDM & iCLOUD & GSX STATUS","price":17.11},{"name":"APPLE GSX CASES & REPAIRS","price":61.36},{"name":"iPHONE & MAC iCLOUD CLEAN/LOST STATUS","price":9.44},{"name":"AT&T USA STATUS & UNLOCK","price":20.65},{"name":"APPLE GSX PREMIUM DETAILS","price":94.99},{"name":"iPHONE CARRIER & FMI & BLACKLIST","price":5.9},{"name":"APPLE iCLOUD ID HINT","price":23.6},{"name":"DOOGEE INFO","price":2.95},{"name":"WW BLACKLIST STATUS","price":1.77},{"name":"APPLE MDM STATUS","price":10.62},{"name":"KYOCERA INFO","price":2.95},{"name":"APPLE MDM & iCLOUD STATUS","price":11.8},{"name":"OPPO | ONEPLUS | REALME - EUROPE INFO","price":12.39},{"name":"SIM ICCID | IMSI INFO","price":0},{"name":"ASUS INFO","price":3.54},{"name":"iPHONE CARRIER","price":3.54},{"name":"XIAOMI | REDMI | POCO MI LOCK ON/OFF INFO","price":5.31},{"name":"APPLE REPLACEMENTS HISTORY","price":40.71},{"name":"APPLE SERIAL INFO","price":0.59},{"name":"T-MOBILE USA STATUS - PRO","price":2.95},{"name":"MACBOOK & iMAC iCLOUD ON/OFF STATUS","price":8.26},{"name":"BRAND & MODEL INFO","price":0.59},{"name":"APPLE ACTIVATION STATUS","price":1.77},{"name":"GOOGLE PIXEL INFO","price":7.08},{"name":"JAPAN BLACKLIST STATUS","price":3.54},{"name":"AUSTRALIA BLACKLIST STATUS","price":0.59},{"name":"ZTE | NUBIA | REDMAGIC INFO","price":2.95},{"name":"ACER INFO","price":3.54},{"name":"LENOVO INFO","price":3.54},{"name":"CRICKET USA STATUS - PRO","price":8.26},{"name":"KOREA BLACKLIST STATUS","price":1.18},{"name":"ALCATEL INFO","price":3.54},{"name":"HUAWEI INFO","price":5.31},{"name":"MOTOROLA INFO","price":3.54},{"name":"IMEI ⇄ SN CONVERT","price":1.77},{"name":"WW BLACKLIST STATUS - PRO","price":7.08},{"name":"iCLOUD ON/OFF","price":1.18},{"name":"SAMSUNG INFO - PRO","price":5.9},{"name":"APPLE SOLD BY & COUNTRY INFO","price":94.99},{"name":"Full GSX Report - Promo [IMEI/SN]","price":42.48},{"name":"Part Number / MPN (All Models) [IMEI/SN]","price":8.26},{"name":"JP - Rakuten Finance Check 🇯🇵 [IMEI]","price":0.59},{"name":"JP - Mineo Finance Check 🇯🇵 [IMEI]","price":0.59},{"name":"JP - All-in-one Finance Check 🇯🇵 [IMEI]","price":2.36},{"name":"Honor Info [IMEI]","price":3.54},{"name":"Chimaera Blacklist Status 🚫🆕 [IMEI/SN]","price":5.9},{"name":"Apple IMEI/Serial Validator [IMEI/SN]","price":0.59},{"name":"ZTE Info [IMEI/SN]","price":2.36},{"name":"فحص شامل ايفون ايباد - All-in-one (SIM-Lock-Carrier-EID-GSX Enhanced-MDM)","price":14.75},{"name":"اتشك كامل ايفون ايباد All-in-one SIM-Lock-Carrier","price":5.9},{"name":"اتشك كامل ايفون ايباد مصغر All-in-one Mini SIM-Lock","price":2.36},{"name":"فحص التفعيل – Activation Check","price":0.59},{"name":"اتشك شاومي - Xiaomi Info","price":2.36},{"name":"US - NEW - T-Mobile Pro Check 🇺🇸 [IMEI]","price":2.36},{"name":"Samsung Info S2 [IMEI/SN]","price":2.95},{"name":"فحص اجهزه اوبو - OPPO Info [IMEI]","price":11.21},{"name":"اتشك كامل ايفون ايباد All-in-one- SIM-Lock","price":4.72},{"name":"Samsung Info S1 [IMEI/SN]","price":7.67},{"name":"USA Blacklist/Barred Check 🇺🇸 [IMEI]","price":2.36},{"name":"Motorola Info [IMEI/SN]","price":3.54},{"name":"US - TracFone / StraightTalk Status Check 🇺🇸 [IMEI]","price":3.54},{"name":"فحص الضمان ايفون ايباد - Warranty Check","price":0.59},{"name":"OnePlus Info [IMEI]","price":2.95},{"name":"USA ESN Status [IMEI]","price":4.72},{"name":"Huawei Info S2 [IMEI/SN]","price":3.54},{"name":"Samsung Knox Status [IMEI/SN]","price":6.49},{"name":"iTel / Tecno / Infinix Info [IMEI]","price":0.59},{"name":"فحص الضمان برو - Warranty Check Pro","price":1.77},{"name":"Huawei Info S1 [IMEI]","price":5.9},{"name":"US - OLD - Verizon Clean/Lost Check 🇺🇸 [IMEI]","price":2.36},{"name":"Google Pixel Info [IMEI]","price":5.9},{"name":"اتشك هونر كامل - HONOR INFO BY SN OR IMEI","price":4.72},{"name":"US - NEW - Verizon Finance Check 🇺🇸 [IMEI]","price":1.77},{"name":"Purchase Date Check [IMEI/SN]","price":1.77},{"name":"SIM-Lock Status [IMEI/SN]","price":1.18},{"name":"Part Number / MPN [IMEI/SN]","price":5.9},{"name":"US - NEW - AT&T Status Check 🇺🇸 [IMEI]","price":2.36},{"name":"Replacement Status (Active Device) [IMEI/SN]","price":0.59},{"name":"Replaced Status (Original Device) [IMEI/SN]","price":0.59},{"name":"Model + Color + Storage + FMI [IMEI/SN]","price":1.77},{"name":"Model + Color + Storage [IMEI/SN]","price":0.59},{"name":"Purchase Country Check [IMEI/SN]","price":2.36},{"name":"Model/Product Description [IMEI/SN]","price":1.77},{"name":"Model + eSIM + pSIM Compatibility [IMEI]","price":0.59},{"name":"MacBook iCloud Clean/Lost Check","price":13.57},{"name":"MDM On/Off Status S2 [IMEI/SN]","price":14.75},{"name":"MacBook Specifications + FMI + MDM","price":37.17},{"name":"Model + Brand + Manufacturer (by IMEI) [IMEI]","price":0.59},{"name":"MacBook Specifications (No CTO)","price":11.21},{"name":"MacBook FMI On/Off Check","price":8.85},{"name":"Lenovo Laptop Model Check [IMEI/SN]","price":0.59},{"name":"MDM On/Off Status S1 [IMEI/SN]","price":14.75},{"name":"JP - NTT Docomo Status Check 🇯🇵 [IMEI]","price":0.59},{"name":"JP - KDDI Finance Check 🇯🇵 [IMEI]","price":0.59},{"name":"Dell Laptop Model Check [IMEI/SN]","price":0.59},{"name":"Convert IMEI ⇄ IMEI2 ⇄ Serial (No Model) [IMEI]","price":1.18},{"name":"HP Laptop Model Check [IMEI/SN]","price":0.59},{"name":"Free Check Sample [Dev-Exclusive] 🌐 [IMEI/SN]","price":0.59},{"name":"Carrier + SIM-Lock S4 (+ Blacklist Pro) [IMEI/SN]","price":5.9},{"name":"FMI On/Off + MDM Status [IMEI/SN]","price":29.5},{"name":"EID Pro Check (Apple/Samsung/Google) [IMEI]","price":1.77},{"name":"Convert IMEI ⇄ IMEI2 ⇄ Serial [IMEI/SN]","price":1.18},{"name":"FMI On/Off Status 🔒 [IMEI/SN]","price":0.59},{"name":"Blacklist Status 🚨 [IMEI]","price":0.59},{"name":"Carrier + SIM-Lock S2 (+ 🔒 + 🔧) [IMEI/SN]","price":3.54},{"name":"Carrier + SIM-Lock Only [IMEI/SN]","price":2.95},{"name":"US - OLD - T-Mobile Pro Check 🇺🇸 [IMEI]","price":2.95},{"name":"Carrier + SIM-Lock S1 (+ 📵 + 🔧) [IMEI/SN]","price":4.72},{"name":"Carrier + SIM-Lock S3 (+ 📵) [IMEI/SN]","price":3.54},{"name":"فحص هواتف (OPPO, Realme, OnePlus) - IMEI / SERIAL CHECKs","price":11.21},{"name":"اتشك كامل للجهاز سولد وكيز - Full GSX - ايفون ايباد ماك ✅","price":88.5},{"name":"ITEL | INFINIX | TECNO | SONIM INFO","price":null}];
function checkGroup(name){
 const n=name.toLowerCase();
 if(/apple|iphone|ipad|icloud|gsx|macbook|\bfmi\b|\bmdm\b|sold by|activation|part number|warranty|sim-lock|carrier/.test(n)) return "Apple والفحوصات العامة";
 if(/samsung|knox/.test(n)) return "Samsung";
 if(/xiaomi|redmi|poco/.test(n)) return "Xiaomi";
 if(/huawei|honor/.test(n)) return "Huawei وHONOR";
 if(/google pixel/.test(n)) return "Google Pixel";
 if(/oppo|oneplus|realme|vivo|iqoo|motorola|itel|tecno|infinix|zte|nubia|redmagic|doogee|kyocera|asus|acer|lenovo|dell|hp|alcatel|nothing|sparx|cellecor|sonim/.test(n)) return "باقي العلامات";
 return "الشبكات والقوائم السوداء والتحويلات";
}
function renderAppleCheckCatalog(){
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent="الاتشكات وفحص الأجهزة";
 $("catalogStepHint").textContent="ابحث باسم الخدمة أو اختر مجموعة لتصفية النتائج — الأسعار بالجنيه المصري";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> خدمات Apple <span>›</span> الاتشكات وفحص الأجهزة";
 const groups=["الكل",...new Set(APPLE_CHECK_SERVICES.map(x=>checkGroup(x.name)))];
 const panel=document.createElement("section");panel.className="check-catalog-panel";
 const searchWrap=document.createElement("label");searchWrap.className="check-search-wrap";
 const searchIcon=document.createElement("span");searchIcon.textContent="⌕";searchIcon.setAttribute("aria-hidden","true");
 const search=document.createElement("input");search.type="search";search.id="appleCheckSearch";search.placeholder="ابحث عن اسم الخدمة بالعربي أو الإنجليزي...";search.autocomplete="off";search.setAttribute("aria-label","ابحث في خدمات الفحص");
 const clear=document.createElement("button");clear.type="button";clear.className="check-clear-search";clear.textContent="مسح";clear.hidden=true;
 searchWrap.append(searchIcon,search,clear);
 const filterHeading=document.createElement("div");filterHeading.className="check-filter-heading";filterHeading.textContent="تصفية حسب نوع الفحص";
 const filters=document.createElement("div");filters.className="check-filter-row";
 const resultsHead=document.createElement("div");resultsHead.className="check-results-head";
 const count=document.createElement("strong");count.className="catalog-check-count";
 const sort=document.createElement("select");sort.className="check-sort";sort.setAttribute("aria-label","ترتيب الخدمات");
 [["original","الترتيب الأصلي"],["name","الاسم: أ إلى ي"],["price","السعر: الأقل أولًا"],["price-desc","السعر: الأعلى أولًا"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;sort.append(o);});
 const list=document.createElement("div");list.className="check-services-grid";
 const empty=document.createElement("div");empty.className="check-empty";empty.hidden=true;empty.textContent="لا توجد خدمات مطابقة لبحثك. جرّب كلمة أخرى أو غيّر المجموعة.";
 let activeGroup="الكل";
 function draw(){
  const term=search.value.trim().toLocaleLowerCase();
  let rows=APPLE_CHECK_SERVICES.filter(item=>(activeGroup==="الكل"||checkGroup(item.name)===activeGroup)&&(!term||item.name.toLocaleLowerCase().includes(term)));
  if(sort.value==="name")rows.sort((a,b)=>a.name.localeCompare(b.name,"ar"));
  if(sort.value==="price")rows.sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
  if(sort.value==="price-desc")rows.sort((a,b)=>(b.price??-Infinity)-(a.price??-Infinity));
  list.replaceChildren();
  rows.forEach((item,index)=>{
   const card=document.createElement("article");card.className="check-service-card";
   const top=document.createElement("div");top.className="check-card-top";
   const num=document.createElement("span");num.className="check-card-number";num.textContent=String(index+1).padStart(2,"0");
   const tag=document.createElement("span");tag.className="check-card-tag";tag.textContent=checkGroup(item.name);
   top.append(num,tag);
   const title=document.createElement("h3");title.textContent=item.name;
   const bottom=document.createElement("div");bottom.className="check-card-bottom";
   const price=document.createElement("strong");price.className="check-card-price";price.textContent=item.price==null?"السعر غير محدد":new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(item.price)+" ج.م";
   const kind=document.createElement("span");kind.className="check-card-kind";kind.textContent="فحص معلومات";
   bottom.append(price,kind);card.append(top,title,bottom);list.append(card);
  });
  count.textContent="عرض "+rows.length+" من أصل "+APPLE_CHECK_SERVICES.length+" خدمة";
  empty.hidden=rows.length!==0;
  list.hidden=rows.length===0;
  clear.hidden=!search.value;
 }
 groups.forEach((group,index)=>{
  const b=document.createElement("button");b.type="button";b.className="check-filter-chip"+(index===0?" active":"");b.textContent=group;
  b.addEventListener("click",()=>{activeGroup=group;filters.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));draw();});
  filters.append(b);
 });
 search.addEventListener("input",draw);
 clear.addEventListener("click",()=>{search.value="";search.focus();draw();});
 sort.addEventListener("change",draw);
 resultsHead.append(count,sort);
 panel.append(searchWrap,filterHeading,filters,resultsHead,list,empty);
 grid.append(panel);
 draw();
}function renderCatalogServices(category){
 catalogSelectedCategory=category;
 if(brandForCategory(category)==="rental"){renderRentalTools(category);return;}
 const grid=$("servicesGrid");grid.replaceChildren();
 if(brandForCategory(category)==="apple" && catalogAppleView===1){
  $("catalogStepTitle").textContent="خدمات Apple";
  $("catalogStepHint").textContent="اختر نوع الخدمة لعرض الخدمات المتخصصة";
  $("catalogBackBtn").hidden=false;
  $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> خدمات Apple";
  const tile=document.createElement("button");tile.type="button";tile.className="category-tile";
  const icon=document.createElement("span");icon.className="tile-icon";icon.textContent="🔎";
  const title=document.createElement("h3");title.textContent="Check";
  const desc=document.createElement("p");desc.textContent="فحوصات الحالة والضمان والشبكة ومعلومات الجهاز لأجهزة Apple";
  const bottom=document.createElement("div");bottom.className="tile-bottom";
  const qty=document.createElement("span");qty.className="tile-count";qty.textContent=categoryServices(category).length+" خدمة فحص";
  const go=document.createElement("span");go.textContent="استعرض خدمات Check ←";
  bottom.append(qty,go);tile.append(icon,title,desc,bottom);
  tile.addEventListener("click",()=>{catalogAppleView=2;renderCatalogServices(category);});
  grid.append(tile);return;
 }
 if(brandForCategory(category)==="apple" && catalogAppleView===2){renderAppleCheckCatalog();return;}
 const brand=brandForCategory(category);
 const titles={apple:"خدمات Apple",xiaomi:"خدمات Xiaomi",samsung:"خدمات Samsung",huawei:"خدمات Huawei",honor:"خدمات HONOR",remote:"الصيانة والدعم عن بُعد",rental:"أدوات للإيجار",activation:"تفعيلات البرامج",boxes:"بوكسات السوفت وير",credit:"شحن الكريديت"};
 $("catalogStepTitle").textContent=titles[brand]||category.name_ar;
 $("catalogStepHint").textContent="اختر الخدمة لعرض التفاصيل وإرسال طلبك";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").innerHTML="الرئيسية <span>›</span> "+(titles[brand]||category.name_ar);
 const list=categoryServices(category);
 if(!list.length){const empty=document.createElement("div");empty.className="catalog-empty";empty.innerHTML="<strong>القسم جاهز لاستقبال الخدمات</strong><p>سيتم عرض الخدمات هنا بمجرد إضافتها وتفعيلها من لوحة المالك.</p>";grid.append(empty);return;}
 list.forEach(service=>{
  const card=document.createElement("article");card.className="catalog-service-card";
  const icon=document.createElement("div");icon.className="emoji";
  const logoUrls={apple:"https://cdn.simpleicons.org/apple/FFFFFF",xiaomi:"https://cdn.simpleicons.org/xiaomi/FF6900",samsung:"https://cdn.simpleicons.org/samsung/1428A0",huawei:"https://cdn.simpleicons.org/huawei/CF0A2C"};
  const brand=serviceBrand(service);
  if(service.image_path){const image=document.createElement("img");image.loading="lazy";image.alt=service.name_ar;image.className="service-cover";image.src=supabase.storage.from("service-media").getPublicUrl(service.image_path).data.publicUrl;card.append(image);}
  if(logoUrls[brand]){const logo=document.createElement("img");logo.className="service-brand-logo";logo.src=logoUrls[brand];logo.alt=brand+" logo";logo.loading="lazy";icon.append(logo);}
  else if(brand==="rental"){icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 13l-3-3 3.7-3.7Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
  else icon.textContent=service.service_type==="diagnostics"?"🔎":service.service_type==="repair"?"🛠️":service.service_type==="network_eligibility"?"📶":service.service_type==="account_recovery"?"🧾":service.service_type==="software_support"?"💻":"🎓";
  card.dataset.search=(service.name_ar+" "+(service.description_ar||"")).toLocaleLowerCase("ar");
  const title=document.createElement("h3");title.textContent=service.name_ar;
  const price=document.createElement("div");price.className="price";price.textContent=service.price==null?"السعر بعد مراجعة تفاصيل الطلب":new Intl.NumberFormat("ar-EG").format(service.price)+" "+service.currency;
  const note=document.createElement("div");note.className="note";note.textContent=service.description_ar||"تفاصيل الخدمة متاحة عند تقديم الطلب";
  const button=document.createElement("button");button.type="button";button.className="btn";button.textContent="عرض التفاصيل وطلب الخدمة";button.addEventListener("click",()=>openServiceOrder(service));
  card.append(icon,title,price,note,button);grid.append(card);
 });
}
$("catalogBackBtn")?.addEventListener("click",()=>{
 if(selectedRentalTool){selectedRentalTool=null;const category=catalogCategories.find(c=>c.slug==="tools-rental");if(category){renderRentalTools(category);return;}}
 if(document.body.classList.contains("rental-explorer-open")){document.body.classList.remove("rental-explorer-open");catalogSelectedCategory=null;renderCatalogCategories();return;}
 if(catalogSelectedCategory && brandForCategory(catalogSelectedCategory)==="apple" && catalogAppleView===2){catalogAppleView=1;renderCatalogServices(catalogSelectedCategory);return;}
 if(catalogSelectedCategory && brandForCategory(catalogSelectedCategory)==="apple" && catalogAppleView===1){catalogAppleView=0;catalogSelectedCategory=null;renderCatalogCategories();return;}
 catalogAppleView=0;catalogSelectedCategory=null;renderCatalogCategories();
});
async function loadServices(){
 const grid=$("servicesGrid"),select=$("f_service");
 if(!grid||!select)return;
 grid.innerHTML='<div class="catalog-loading" role="status">جاري تجهيز الأقسام والخدمات...</div>';
 const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("انتهت مهلة الاتصال بقاعدة البيانات. تحقق من الاتصال ثم أعد المحاولة.")),12000));
 try{
  const [serviceResult,categoryResult]=await Promise.race([
   Promise.all([
    supabase.from("services").select("id,category_id,name_ar,description_ar,price,currency,estimated_hours,requirements,service_type,image_path").eq("status","active").order("name_ar"),
    supabase.from("service_categories").select("id,name_ar,name_en,slug,description_ar,sort_order").eq("is_active",true).order("sort_order")
   ]),timeout
  ]);
  if(serviceResult.error)throw serviceResult.error;
  if(categoryResult.error)throw categoryResult.error;
  serviceCache=serviceResult.data||[];catalogServices=serviceCache;catalogCategories=categoryResult.data||[];
  select.replaceChildren(new Option("اختر الخدمة المطلوبة",""));
  serviceCache.forEach(s=>select.add(new Option(s.name_ar,s.id)));
  renderCatalogCategories();
  const categoryCount=$("homeCategoryCount"); if(categoryCount) categoryCount.textContent=String(catalogCategories.length);
  const serviceCount=$("homeServiceCount"); if(serviceCount) serviceCount.textContent=String(serviceCache.length);
  console.info("Catalog ready",{categories:catalogCategories.length,services:serviceCache.length});
 }catch(error){
  console.error("catalog load failed",error);
  grid.replaceChildren();
  const panel=document.createElement("div");panel.className="catalog-empty catalog-load-error";
  const heading=document.createElement("strong");heading.textContent="تعذر تجهيز الأقسام والخدمات";
  const detail=document.createElement("p");detail.textContent=error.message||"تعذر الاتصال بالخادم. حاول مرة أخرى.";
  const retry=document.createElement("button");retry.type="button";retry.className="btn";retry.textContent="إعادة المحاولة";retry.addEventListener("click",loadServices);
  panel.append(heading,detail,retry);grid.append(panel);
 }
}

// Start the public catalog immediately; do not wait for auth/account initialization.
void loadServices();

const searchInput = document.querySelector(".search-box input");
searchInput?.addEventListener("input", () => {
  const term = searchInput.value.trim().toLocaleLowerCase("ar");
  document.querySelectorAll("#servicesGrid .catalog-service-card").forEach((card) => {
    card.hidden = !!term && !card.dataset.search.includes(term);
  });
});


async function refreshHomeDashboard(){
 const panel=$("homeAccountDetails");
 if(!panel)return;
 panel.hidden=!currentUser;
 if(!currentUser)return;
 const recent=$("homeRecentOrders");
 try{
  const [{data:orders,error:ordersError},{data:wallets,error:walletError}]=await Promise.all([
   supabase.from("orders").select("id,order_number,service_name_snapshot,status,created_at").eq("customer_id",currentUser.id).order("created_at",{ascending:false}).limit(5),
   supabase.from("wallet_accounts").select("currency,balance").eq("customer_id",currentUser.id)
  ]);
  if(ordersError)throw ordersError;
  if(walletError)throw walletError;
  const pending=(orders||[]).filter(o=>["pending","confirmed","in_progress","waiting_customer"].includes(o.status)).length;
  const completed=(orders||[]).filter(o=>o.status==="completed").length;
  $("homePendingCount").textContent=String(pending);
  $("homeCompletedCount").textContent=String(completed);
  $("homeWalletSummary").textContent=(wallets||[]).length?(wallets||[]).map(w=>new Intl.NumberFormat("en",{maximumFractionDigits:2}).format(Number(w.balance||0))+" "+w.currency).join(" · "):"0 EGP";
  recent.replaceChildren();
  if(!orders?.length){recent.textContent="لا توجد طلبات حتى الآن. استكشف الأقسام وابدأ أول طلب لك.";return;}
  orders.forEach(order=>{
   const row=document.createElement("div");row.className="home-recent-row";
   const copy=document.createElement("div");const title=document.createElement("b");
   title.textContent="#"+order.order_number+" · "+order.service_name_snapshot;
   const date=document.createElement("small");date.textContent=new Date(order.created_at).toLocaleDateString("ar-EG");
   copy.append(title,date);const status=document.createElement("em");status.textContent=statusLabel(order.status);row.append(copy,status);recent.append(row);
  });
 }catch(error){recent.textContent="تعذر تحميل ملخص الحساب حاليًا.";}
}
$("homeAllOrdersBtn")?.addEventListener("click",()=>currentUser?showAccount():openAuth("login"));

async function showAccount() {
  openAuth("login");
  $("authForm").hidden = true;
  $("accountPanel").hidden = false;
  $("authTitle").textContent = "حسابي";
  $("accountName").textContent = currentUser.user_metadata?.display_name || "حساب العميل";
  $("accountEmail").textContent = currentUser.email || "";
  const homeAccount=$("homeAccount"); if(homeAccount) homeAccount.hidden=false;
  const homeName=$("homeAccountName"); if(homeName) homeName.textContent=currentUser.user_metadata?.display_name || currentUser.email?.split("@")[0] || "عميل Unlocly";
  refreshHomeDashboard();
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
  await loadCustomerWallet();
}
$("signOutBtn")?.addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) message("تعذر تسجيل الخروج. حاول مرة أخرى.", "error");
  else { currentUser = null; closeAuth(); updateAuthButton(); }
});

function updateAuthButton() {
  const button = $("authOpenBtn");
  if (button) button.textContent = currentUser ? "حسابي" : "دخول / حساب جديد";
  const homeAccount=$("homeAccount"); if(homeAccount) homeAccount.hidden=!currentUser;
  const homeDetails=$("homeAccountDetails"); if(homeDetails) homeDetails.hidden=!currentUser;
  if(currentUser) refreshHomeDashboard();
}
supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateAuthButton();
  if (currentUser && backdrop.classList.contains("open")) {
    queueMicrotask(() => showAccount());
  }
});
let initialAuth=null;
try{
 const authResult=await Promise.race([
  supabase.auth.getUser(),
  new Promise((_,reject)=>setTimeout(()=>reject(new Error("auth_timeout")),7000))
 ]);
 initialAuth=authResult.data;
}catch(error){console.warn("Initial session lookup delayed; continuing public catalog startup.",error);}
currentUser = initialAuth?.user || currentUser || null;
updateAuthButton();

authForm?.addEventListener("submit", async (event) => {
  if (!$("newPasswordRow").hidden) return;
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
        options: { data: { display_name: displayName, phone }, emailRedirectTo: window.location.origin + "/" }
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

// Catalog loading is started above and is intentionally independent of auth startup.

/* Account recovery */
$("forgotPasswordBtn")?.addEventListener("click", async () => {
  const email = $("authEmail").value.trim().toLowerCase();
  if (!email) { message("اكتب بريدك الإلكتروني أولًا.", "error"); return; }
  message("جاري إرسال رابط استعادة كلمة المرور...");
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + "/#reset-password"
  });
  message(error ? error.message : "إذا كان البريد مسجلًا، ستصلك رسالة لاستعادة كلمة المرور.", error ? "error" : "success");
});
supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    openAuth("login");
    $("authForm").hidden = false;
    $("newPasswordRow").hidden = false;
    $("authPassword").parentElement.hidden = true;
    $("forgotPasswordBtn").hidden = true;
    $("authTitle").textContent = "تعيين كلمة مرور جديدة";
    $("authSubmitBtn").textContent = "حفظ كلمة المرور";
    message("اكتب كلمة مرور جديدة لحسابك.");
  }
});
const recoveryForm = $("authForm");
recoveryForm?.addEventListener("submit", async (event) => {
  if ($("newPasswordRow").hidden) return;
  event.preventDefault();
  const password = $("authNewPassword").value;
  if (password.length < 8) { message("كلمة المرور يجب ألا تقل عن 8 أحرف.", "error"); return; }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) message(error.message, "error");
  else {
    message("تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.", "success");
    $("newPasswordRow").hidden = true;
    $("authPassword").parentElement.hidden = false;
    $("forgotPasswordBtn").hidden = false;
    $("authPassword").value = password;
  }
});

/* Customer wallet and deposits */
async function loadCustomerWallet() {
  if (!currentUser) return;
  const wallet = $("myWallet");
  if (!wallet) return;
  const [{ data: accounts, error }, { data: methods }, { data: deposits }] = await Promise.all([
    supabase.from("wallet_accounts").select("currency,balance").eq("customer_id", currentUser.id),
    supabase.from("payment_methods").select("id,name,instructions,currency").eq("is_enabled", true).order("sort_order"),
    supabase.from("deposit_requests").select("id,amount,currency,payment_method,status,created_at").eq("customer_id", currentUser.id).order("created_at", {ascending:false}).limit(20)
  ]);
  wallet.replaceChildren();
  if (error) {
    wallet.textContent = "تعذر تحميل رصيد المحفظة.";
  } else if (!accounts?.length) {
    wallet.textContent = "لا يوجد رصيد مسجل حاليًا.";
  } else {
    accounts.forEach((account) => {
      const row = document.createElement("div");
      row.className = "my-order";
      row.textContent = new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(account.balance) + " " + account.currency;
      wallet.append(row);
    });
  }
  const methodSelect = $("depositMethod");
  if (methodSelect) {
    methodSelect.replaceChildren(new Option("اختر وسيلة الدفع",""));
    (methods || []).forEach((method) => {
      if (method.currency !== $("depositCurrency").value) return;
      methodSelect.add(new Option(method.name, method.name));
    });
    methodSelect.dataset.methods = JSON.stringify(methods || []);
  }
  const depositList = $("myDeposits");
  if (depositList) {
    depositList.replaceChildren();
    (deposits || []).forEach((deposit) => {
      const row = document.createElement("div");
      row.className = "my-order";
      row.textContent = deposit.amount + " " + deposit.currency + " · " + deposit.payment_method + " · " + (deposit.status === "pending" ? "قيد المراجعة" : deposit.status === "approved" ? "مقبول" : "مرفوض");
      depositList.append(row);
    });
  }
}
$("depositCurrency")?.addEventListener("change", () => {
  const methods = JSON.parse($("depositMethod")?.dataset.methods || "[]");
  $("depositMethod").replaceChildren(new Option("اختر وسيلة الدفع",""));
  methods.filter(m => m.currency === $("depositCurrency").value).forEach(m => $("depositMethod").add(new Option(m.name,m.name)));
  $("depositInstructions").textContent = "";
});
$("depositMethod")?.addEventListener("change", () => {
  const methods = JSON.parse($("depositMethod").dataset.methods || "[]");
  const method = methods.find(m => m.name === $("depositMethod").value);
  $("depositInstructions").textContent = method?.instructions || "";
});
$("depositForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return;
  const amount = Number($("depositAmount").value);
  const currency = $("depositCurrency").value;
  const method = $("depositMethod").value;
  const file = $("depositProof").files?.[0];
  if (!amount || amount <= 0 || !method || !file) { message("أكمل مبلغ الإيداع ووسيلة الدفع وإثبات الدفع.", "error"); return; }
  if (file.size > 10 * 1024 * 1024) { message("حجم الملف أكبر من 10 ميجابايت.", "error"); return; }
  const extension = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"");
  const path = currentUser.id + "/" + crypto.randomUUID() + "." + extension;
  const { error: uploadError } = await supabase.storage.from("deposit-proofs").upload(path,file,{contentType:file.type,upsert:false});
  if (uploadError) { message("تعذر رفع إثبات الدفع: " + uploadError.message,"error"); return; }
  const { error } = await supabase.rpc("create_deposit_request",{
    p_amount:amount,p_currency:currency,p_payment_method:method,p_proof_path:path
  });
  if (error) { message("تعذر إنشاء طلب الإيداع: " + error.message,"error"); return; }
  message("تم إرسال طلب الإيداع للمراجعة. لن يُضاف الرصيد إلا بعد التحقق.","success");
  $("depositForm").reset();
  await loadCustomerWallet();
});

/* Owner workspace */
const adminTitles = {overview:"نظرة عامة",orders:"إدارة الطلبات",services:"الأقسام والخدمات وواجهات API",finance:"المحفظة والإيداعات",staff:"الموظفون والصلاحيات",customers:"العملاء"};
function adminNotice(text, error=false) {
  const el=$("adminNotice"); if(!el) return;
  el.textContent=text; el.style.borderColor=error?"#b34b3f":"var(--border)";
}
function showAdminPanel(name) {
  document.querySelectorAll(".admin-panel").forEach(p=>p.classList.toggle("active",p.id==="admin-"+name));
  document.querySelectorAll(".admin-nav[data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===name));
  $("adminPanelTitle").textContent=adminTitles[name]||"لوحة الإدارة";
}
document.querySelectorAll(".admin-nav[data-panel]").forEach(b=>b.addEventListener("click",()=>showAdminPanel(b.dataset.panel)));
async function adminCall(fn,args={}) {
  const {data,error}=await supabase.rpc(fn,args);
  if(error) throw error;
  return data;
}

let adminCatalogServices=[],adminCatalogCategories=[],adminCatalogProviders=[];const selectedAdminServiceIds=new Set(),selectedAdminCategoryIds=new Set();let catalogMoveContext=null;
function categoryMap(){return new Map(adminCatalogCategories.map(c=>[c.id,c]));}function categoryLabel(id){return categoryMap().get(id)?.name_ar||"بدون قسم";}
function categoryRows(){const groups=new Map();adminCatalogCategories.forEach(c=>{const k=c.parent_id||"root";if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c);});groups.forEach(a=>a.sort((x,y)=>(x.sort_order||0)-(y.sort_order||0)||x.name_ar.localeCompare(y.name_ar,"ar")));const out=[],seen=new Set();function walk(id,d){(groups.get(id)||[]).forEach(c=>{if(seen.has(c.id))return;seen.add(c.id);out.push({c,d});walk(c.id,d+1);});}walk("root",0);adminCatalogCategories.filter(c=>!seen.has(c.id)).forEach(c=>out.push({c,d:0}));return out;}
function fillCategorySelect(el,root=true,exclude=null){if(!el)return;const old=el.value;el.replaceChildren();if(root)el.add(new Option("بدون قسم / المستوى الرئيسي",""));const excluded=new Set(exclude?[exclude]:[]);let more=true;while(more){more=false;adminCatalogCategories.forEach(c=>{if(c.parent_id&&excluded.has(c.parent_id)&&!excluded.has(c.id)){excluded.add(c.id);more=true;}});}categoryRows().forEach(({c,d})=>{if(!c.archived_at&&!excluded.has(c.id))el.add(new Option("　".repeat(Math.min(d,5))+(d?"↳ ":"")+c.name_ar,c.id));});if([...el.options].some(o=>o.value===old))el.value=old;}
function selectionUI(){$("adminServiceSelectedCount").textContent=selectedAdminServiceIds.size+" خدمة محددة";$("adminCategorySelectedCount").textContent=selectedAdminCategoryIds.size+" فرع محدد";$("adminMoveServicesBtn").disabled=!selectedAdminServiceIds.size;$("adminMoveCategoriesBtn").disabled=!selectedAdminCategoryIds.size;}
function renderAdminServices(){const root=$("adminServices");root.replaceChildren();const q=($("adminServiceSearch").value||"").trim().toLocaleLowerCase("ar");const rows=adminCatalogServices.filter(s=>[s.name_ar,s.name_en,s.description_ar,categoryLabel(s.category_id),adminCatalogProviders.find(p=>p.id===s.provider_id)?.name].join(" ").toLocaleLowerCase("ar").includes(q));$("adminServiceCount").textContent=rows.length+" / "+adminCatalogServices.length+" خدمة";if(!rows.length){root.textContent="لا توجد خدمات تطابق البحث.";selectionUI();return;}const cells=rows.map(s=>{const ck=document.createElement("input");ck.type="checkbox";ck.className="admin-row-check";ck.checked=selectedAdminServiceIds.has(s.id);ck.addEventListener("change",()=>{ck.checked?selectedAdminServiceIds.add(s.id):selectedAdminServiceIds.delete(s.id);ck.closest("tr")?.classList.toggle("is-selected",ck.checked);selectionUI();});const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";edit.addEventListener("click",()=>{$("adminServiceId").value=s.id;$("adminServiceName").value=s.name_ar;$("adminServiceDescription").value=s.description_ar||"";$("adminServicePrice").value=s.price??"";$("adminServiceCurrency").value=s.currency;$("adminServiceStatus").value=s.status;$("adminServiceCategory").value=s.category_id||"";$("adminServiceProvider").value=s.provider_id||"";$("adminServiceType").value=s.service_type||"diagnostics";showAdminPanel("services");$("adminServiceName").focus();});const act=document.createElement("div");act.className="admin-actions";act.append(edit);return [ck,s.name_ar,categoryLabel(s.category_id),adminCatalogProviders.find(p=>p.id===s.provider_id)?.name||"بدون مزود",s.price??"غير محدد",s.currency,s.status,s.image_path?"صورة مضافة":"بدون صورة",act];});root.append(table(["تحديد","الخدمة","القسم","المزود","السعر","العملة","الحالة","الصورة","إجراء"],cells));root.querySelectorAll("tbody tr").forEach((tr,i)=>{if(selectedAdminServiceIds.has(rows[i].id))tr.classList.add("is-selected");});selectionUI();}
function renderAdminCategories(){const root=$("adminCategories");root.replaceChildren();const q=($("adminCategorySearch").value||"").trim().toLocaleLowerCase("ar");const rows=categoryRows().filter(({c})=>[c.name_ar,c.name_en,c.slug].join(" ").toLocaleLowerCase("ar").includes(q));if(!rows.length){root.textContent="لا توجد أقسام تطابق البحث.";selectionUI();return;}const cells=rows.map(({c,d})=>{const ck=document.createElement("input");ck.type="checkbox";ck.className="admin-row-check";ck.checked=selectedAdminCategoryIds.has(c.id);ck.addEventListener("change",()=>{ck.checked?selectedAdminCategoryIds.add(c.id):selectedAdminCategoryIds.delete(c.id);ck.closest("tr")?.classList.toggle("is-selected",ck.checked);selectionUI();});const name=document.createElement("b");name.textContent=(d?"　".repeat(Math.min(d,5))+"↳ ":"")+c.name_ar;const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";edit.addEventListener("click",()=>{$("adminCategoryId").value=c.id;$("adminCategoryName").value=c.name_ar;$("adminCategoryNameEn").value=c.name_en||"";$("adminCategoryDescription").value=c.description_ar||"";$("adminCategorySlug").value=c.slug;$("adminCategorySort").value=c.sort_order;$("adminCategoryActive").checked=c.is_active;fillCategorySelect($("adminCategoryParent"),true,c.id);$("adminCategoryParent").value=c.parent_id||"";});const act=document.createElement("div");act.className="admin-actions";act.append(edit);return [ck,name,categoryLabel(c.parent_id),c.slug,c.sort_order,c.is_active?"ظاهر":"مخفي",c.archived_at?"مؤرشف":"نشط",act];});root.append(table(["تحديد","القسم / الفرع","يتبع","Slug","الترتيب","الظهور","الأرشفة","إجراء"],cells));root.querySelectorAll("tbody tr").forEach((tr,i)=>{if(selectedAdminCategoryIds.has(rows[i].c.id))tr.classList.add("is-selected");});selectionUI();}
function openCatalogMove(kind){const serviceIds=kind==="services"?[...selectedAdminServiceIds]:[],categoryIds=kind==="categories"?[...selectedAdminCategoryIds]:[];if(!serviceIds.length&&!categoryIds.length)return;catalogMoveContext={serviceIds,categoryIds};$("catalogMoveTitle").textContent=categoryIds.length?"نقل الفروع والأقسام":"نقل الخدمات";$("catalogMoveSource").textContent=[serviceIds.length?serviceIds.length+" خدمة":"",categoryIds.length?categoryIds.length+" فرع":""].filter(Boolean).join(" + ");const descendants=new Set(categoryIds);let more=true;while(more){more=false;adminCatalogCategories.forEach(c=>{if(c.parent_id&&descendants.has(c.parent_id)&&!descendants.has(c.id)){descendants.add(c.id);more=true;}});}const branchServices=adminCatalogServices.filter(s=>descendants.has(s.category_id));const sum=$("catalogMoveSummary");sum.replaceChildren();[[serviceIds.length,"خدمات محددة"],[categoryIds.length,"فروع مختارة"],[descendants.size,"فروع بالشجرة"],[branchServices.length,"خدمات داخل الفروع"]].filter(x=>x[0]).forEach(([n,l])=>{const e=document.createElement("span");e.textContent=n+" · "+l;sum.append(e);});const dest=$("catalogMoveDestination");fillCategorySelect(dest,true);if(categoryIds.length)[...dest.options].forEach(o=>{if(o.value&&descendants.has(o.value))o.disabled=true;});$("catalogMoveHint").textContent=categoryIds.length?"سيتم نقل الفرع المحدد مع كل الفروع والخدمات التابعة. لا يمكن نقله داخل نفسه أو داخل أحد فروعه.":"يمكن نقل خدمات من أقسام مختلفة إلى وجهة واحدة مع الحفاظ على بياناتها وطلباتها السابقة.";$("catalogMoveWarning").hidden=false;$("catalogMoveWarning").textContent="لن يتم حذف أي بيانات. سيتم تسجيل النقل في سجل التدقيق."; $("catalogMoveDestinationPreview").textContent=dest.selectedOptions[0]?.textContent||"بدون قسم / المستوى الرئيسي";$("catalogMoveBackdrop").classList.add("open");$("catalogMoveBackdrop").setAttribute("aria-hidden","false");document.body.style.overflow="hidden";}
function closeCatalogMove(){$("catalogMoveBackdrop").classList.remove("open");$("catalogMoveBackdrop").setAttribute("aria-hidden","true");document.body.style.overflow="";}
$("catalogMoveDestination")?.addEventListener("change",()=>{$("catalogMoveDestinationPreview").textContent=$("catalogMoveDestination").selectedOptions[0]?.textContent||"بدون قسم / المستوى الرئيسي";});$("catalogMoveClose")?.addEventListener("click",closeCatalogMove);$("catalogMoveCancel")?.addEventListener("click",closeCatalogMove);$("catalogMoveBackdrop")?.addEventListener("click",e=>{if(e.target===$("catalogMoveBackdrop"))closeCatalogMove();});document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("catalogMoveBackdrop")?.classList.contains("open"))closeCatalogMove();});
$("adminMoveServicesBtn")?.addEventListener("click",()=>openCatalogMove("services"));$("adminMoveCategoriesBtn")?.addEventListener("click",()=>openCatalogMove("categories"));$("adminClearServiceSelection")?.addEventListener("click",()=>{selectedAdminServiceIds.clear();renderAdminServices();});$("adminClearCategorySelection")?.addEventListener("click",()=>{selectedAdminCategoryIds.clear();renderAdminCategories();});$("adminServiceSearch")?.addEventListener("input",renderAdminServices);$("adminCategorySearch")?.addEventListener("input",renderAdminCategories);
$("adminServiceSelectAll")?.addEventListener("change",e=>{const q=($("adminServiceSearch").value||"").trim().toLocaleLowerCase("ar");adminCatalogServices.filter(s=>[s.name_ar,s.name_en,s.description_ar,categoryLabel(s.category_id),adminCatalogProviders.find(p=>p.id===s.provider_id)?.name].join(" ").toLocaleLowerCase("ar").includes(q)).forEach(s=>e.target.checked?selectedAdminServiceIds.add(s.id):selectedAdminServiceIds.delete(s.id));renderAdminServices();});
$("adminCategorySelectAll")?.addEventListener("change",e=>{const q=($("adminCategorySearch").value||"").trim().toLocaleLowerCase("ar");categoryRows().filter(({c})=>[c.name_ar,c.name_en,c.slug].join(" ").toLocaleLowerCase("ar").includes(q)).forEach(({c})=>e.target.checked?selectedAdminCategoryIds.add(c.id):selectedAdminCategoryIds.delete(c.id));renderAdminCategories();});
$("catalogMoveConfirm")?.addEventListener("click",async()=>{if(!catalogMoveContext)return;const b=$("catalogMoveConfirm");b.disabled=true;b.textContent="جاري النقل...";try{const r=await adminCall("admin_move_catalog_items",{p_service_ids:catalogMoveContext.serviceIds,p_category_ids:catalogMoveContext.categoryIds,p_destination_category_id:$("catalogMoveDestination").value||null});closeCatalogMove();selectedAdminServiceIds.clear();selectedAdminCategoryIds.clear();adminNotice("تم النقل: "+Number(r?.services_moved||0)+" خدمة، "+Number(r?.category_roots_moved||0)+" فرع رئيسي، وشمل "+Number(r?.categories_in_moved_branches||0)+" قسمًا.");await Promise.all([loadAdminServices(),loadAdminCategories(),loadServices()]);}catch(err){$("catalogMoveWarning").hidden=false;$("catalogMoveWarning").textContent="لم يتم تنفيذ النقل: "+(err.message||"خطأ غير معروف");}finally{b.disabled=false;b.textContent="تأكيد النقل";}});

async function refreshAdmin() {
  if(!currentUser){adminNotice("يجب تسجيل الدخول بحساب موظف معتمد.",true);return;}
  adminNotice("جاري التحقق من الصلاحيات...");
  try {
    const summary=await adminCall("admin_dashboard_summary");
    const stats=$("adminStats"); stats.replaceChildren();
    [["العملاء",summary.customers],["طلبات جديدة",summary.orders_pending],["طلبات نشطة",summary.orders_active],["إيداعات معلقة",summary.deposits_pending],["خدمات متاحة",summary.services_active]].forEach(([label,value])=>{
      const card=document.createElement("div");card.className="admin-stat";
      const n=document.createElement("b");n.textContent=Number(value||0).toLocaleString("ar-EG");
      const t=document.createElement("span");t.textContent=label;card.append(n,t);stats.append(card);
    });
    adminNotice("تم التحقق من صلاحية لوحة الإدارة.");
    await Promise.allSettled([loadAdminOrders(),loadAdminQuickChecks(),loadAdminServices(),loadAdminCategories(),loadAdminProviders(),loadAdminDeposits(),loadAdminStaff(),loadAdminCustomers()]);
  } catch(error) {
    adminNotice(error.message==="permission_denied"?"هذا الحساب ليس لديه صلاحية دخول لوحة الإدارة.":"تعذر تحميل لوحة الإدارة: "+error.message,true);
  }
}
function table(headers,rows) {
  const wrap=document.createElement("div");wrap.className="admin-table-wrap";
  const t=document.createElement("table");t.className="admin-table";
  const thead=document.createElement("thead"),tr=document.createElement("tr");
  headers.forEach(h=>{const th=document.createElement("th");th.textContent=h;tr.append(th);});thead.append(tr);t.append(thead);
  const body=document.createElement("tbody");
  rows.forEach(cells=>{const row=document.createElement("tr");cells.forEach(cell=>{const td=document.createElement("td");if(cell instanceof Node)td.append(cell);else td.textContent=String(cell??"");row.append(td);});body.append(row);});
  t.append(body);wrap.append(t);return wrap;
}
async function loadAdminQuickChecks(){
 const root=$("adminQuickChecks");if(!root)return;
 root.replaceChildren();
 try{
  const data=await adminCall("admin_list_quick_check_items");
  if(!data?.length){root.textContent="لا توجد طلبات Check Sold Case مسجلة حاليًا.";return;}
  data.forEach(item=>{
   const card=document.createElement("article");card.className="admin-quick-check-card";
   const head=document.createElement("div");head.className="admin-quick-check-head";
   const title=document.createElement("strong");title.textContent="طلب #"+(item.order_number??"—")+" · "+(item.service_name||"Check Sold Case");
   const current=document.createElement("span");current.className="status "+(item.status==="completed"?"done":item.status==="rejected"?"cancelled":"doing");current.textContent=({pending_manual:"طلب جديد",processing:"جاري الفحص",needs_info:"مطلوب معلومات",completed:"تم إرسال النتيجة",rejected:"مرفوض"})[item.status]||item.status;
   head.append(title,current);
   const meta=document.createElement("div");meta.className="admin-quick-check-meta";
   const customer=document.createElement("span");customer.textContent="العميل/التواصل: "+(item.customer_name||"غير مسجل");
   const date=document.createElement("span");date.textContent="تاريخ الطلب: "+new Date(item.created_at).toLocaleString("ar-EG");
   const imei=document.createElement("b");imei.className="admin-quick-check-imei";imei.textContent="IMEI: "+item.identifier_value;
   meta.append(customer,date,imei);
   const fields=document.createElement("div");fields.className="admin-quick-check-fields";
   const statusLabel=document.createElement("label");statusLabel.textContent="حالة الفحص";
   const status=document.createElement("select");
   [["pending_manual","طلب جديد"],["processing","جاري الفحص"],["needs_info","مطلوب معلومات"],["completed","تم إرسال النتيجة"],["rejected","مرفوض"]].forEach(([v,l])=>status.add(new Option(l,v)));
   status.value=item.status;statusLabel.append(status);
   const resultLabel=document.createElement("label");resultLabel.textContent="نتيجة الفحص التي ستظهر للعميل";
   const result=document.createElement("textarea");result.rows=3;result.maxLength=10000;result.placeholder="اكتب نتيجة Check Sold Case هنا...";result.value=item.result_text||"";resultLabel.append(result);
   const noteLabel=document.createElement("label");noteLabel.textContent="ملاحظات داخلية للمالك فقط";
   const note=document.createElement("textarea");note.rows=2;note.maxLength=2000;note.placeholder="ملاحظات لا تظهر للعميل";note.value=item.owner_note||"";noteLabel.append(note);
   fields.append(statusLabel,resultLabel,noteLabel);
   const actions=document.createElement("div");actions.className="admin-quick-check-actions";
   const save=document.createElement("button");save.type="button";save.className="btn";save.textContent="حفظ وإرسال التحديث";
   save.addEventListener("click",async()=>{
    save.disabled=true;save.textContent="جاري الحفظ...";
    try{await adminCall("admin_update_quick_check_item",{p_item_id:item.id,p_status:status.value,p_result_text:result.value,p_owner_note:note.value});adminNotice("تم حفظ نتيجة Check Sold Case وتحديث حالة الطلب.");await loadAdminQuickChecks();}
    catch(error){adminNotice(error.message||"تعذر تحديث الفحص.",true);save.disabled=false;save.textContent="حفظ وإرسال التحديث";}
   });
   actions.append(save);card.append(head,meta,fields,actions);root.append(card);
  });
 }catch(error){root.textContent="تعذر تحميل الفحوصات اليدوية: "+(error.message||"خطأ غير معروف");}
}
$("adminQuickChecksRefresh")?.addEventListener("click",loadAdminQuickChecks);

async function loadAdminOrders() {
  const root=$("adminOrders");root.replaceChildren();
  try {
    const data=await adminCall("admin_list_orders");
    if(!data.length){root.textContent="لا توجد طلبات حتى الآن.";return;}
    const rows=data.map(o=>{
      const status=document.createElement("select");
      ["pending","confirmed","in_progress","waiting_customer","completed","rejected","cancelled"].forEach(v=>status.add(new Option(statusLabel(v),v)));
      status.value=o.status;
      const save=document.createElement("button");save.type="button";save.textContent="حفظ الحالة";
      save.addEventListener("click",async()=>{save.disabled=true;try{await adminCall("admin_update_order_status",{p_order_id:o.id,p_status:status.value,p_note:"تحديث من لوحة الإدارة"});adminNotice("تم تحديث حالة الطلب.");await loadAdminOrders();}catch(e){adminNotice(e.message,true);save.disabled=false;}});
      const actions=document.createElement("div");actions.className="admin-actions";actions.append(status,save);
      return [o.order_number,o.customer_name||o.customer_email,o.service_name,o.device_model,o.status,o.quoted_amount==null?"بانتظار التسعير":o.quoted_amount+" "+o.currency,actions];
    });
    root.append(table(["رقم","العميل","الخدمة","الجهاز","الحالة","السعر","إجراء"],rows));
  }catch(e){root.textContent=e.message;}
}
async function loadAdminServices(){const root=$("adminServices");if(root)root.textContent="جاري تحميل الخدمات...";try{const [s,c,p]=await Promise.all([adminCall("admin_list_services"),adminCall("admin_list_categories"),adminCall("admin_list_providers")]);adminCatalogServices=s||[];adminCatalogCategories=c||[];adminCatalogProviders=p||[];fillCategorySelect($("adminServiceCategory"),true);fillCategorySelect($("adminCategoryParent"),true,$("adminCategoryId").value||null);renderAdminServices();}catch(e){if(root)root.textContent=e.message;}}
async function loadAdminCategories(){const root=$("adminCategories");if(root)root.textContent="جاري تحميل الأقسام...";try{adminCatalogCategories=await adminCall("admin_list_categories")||[];fillCategorySelect($("adminServiceCategory"),true);fillCategorySelect($("adminCategoryParent"),true,$("adminCategoryId").value||null);renderAdminCategories();}catch(e){if(root)root.textContent=e.message;}}

$("adminCategoryClear")?.addEventListener("click",()=>{$("adminCategoryForm").reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;fillCategorySelect($("adminCategoryParent"),true);});
$("adminCategoryForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const btn=e.submitter;if(btn)btn.disabled=true;
 try{
  await adminCall("admin_save_category",{
   p_category_id:$("adminCategoryId").value||null,
   p_name_ar:$("adminCategoryName").value,
   p_name_en:$("adminCategoryNameEn").value,
   p_description_ar:$("adminCategoryDescription").value,
   p_slug:$("adminCategorySlug").value,
   p_sort_order:Number($("adminCategorySort").value||0),
   p_is_active:$("adminCategoryActive").checked,
   p_parent_id:$("adminCategoryParent").value||null
  });
  adminNotice("تم حفظ القسم وترتيبه داخل الهيكل.");
  $("adminCategoryForm").reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;
  fillCategorySelect($("adminCategoryParent"),true);
  await Promise.all([loadAdminCategories(),loadServices()]);
 }catch(err){adminNotice(err.message,true);}finally{if(btn)btn.disabled=false;}
});
async function loadAdminProviders(){
 const root=$("adminProviders"),select=$("adminServiceProvider");if(!root)return;root.replaceChildren();
 try{const rows=await adminCall("admin_list_providers");select.replaceChildren(new Option("بدون مزود مرتبط",""));rows.forEach(p=>select.add(new Option(p.name+(p.is_enabled?"":" · متوقف"),p.id)));
 root.append(table(["المزود","النوع","العنوان","مرجع السر","الحالة","إجراء"],rows.map(p=>{
 const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";
 edit.addEventListener("click",()=>{$("adminProviderId").value=p.id;$("adminProviderName").value=p.name;$("adminProviderType").value=p.integration_type;$("adminProviderUrl").value=p.base_url||"";$("adminProviderSecretRef").value=p.configuration_ref||"";$("adminProviderEnabled").checked=p.is_enabled;});
 return [p.name,p.integration_type==="api"?"API":"يدوي",p.base_url||"—",p.configuration_ref?"مرجع محفوظ":"غير محدد",p.is_enabled?"مفعّل":"متوقف",edit];
 })));}catch(e){root.textContent=e.message;}
}
$("adminProviderClear")?.addEventListener("click",()=>{$("adminProviderForm").reset();$("adminProviderId").value="";});
$("adminProviderForm")?.addEventListener("submit",async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;try{
 await adminCall("admin_save_provider",{p_id:$("adminProviderId").value||null,p_name:$("adminProviderName").value,p_integration_type:$("adminProviderType").value,p_base_url:$("adminProviderUrl").value||null,p_configuration_ref:$("adminProviderSecretRef").value||null,p_is_enabled:$("adminProviderEnabled").checked});
 adminNotice("تم حفظ المزود. يلزم إعداد سر API واختبار التكامل على الخادم قبل اعتباره متصلًا.");$("adminProviderForm").reset();$("adminProviderId").value="";await loadAdminProviders();
 }catch(err){adminNotice(err.message,true);}finally{btn.disabled=false;}});

async function loadAdminDeposits(){
 const root=$("adminDeposits");root.replaceChildren();
 try{
  const data=await adminCall("admin_list_deposits");
  if(!data.length){root.textContent="لا توجد طلبات إيداع.";return;}
  const rows=data.map(d=>{
   const action=document.createElement("div");action.className="admin-actions";
   const view=document.createElement("button");view.textContent="عرض الإثبات";
   view.addEventListener("click",async()=>{const {data,error}=await supabase.storage.from("deposit-proofs").createSignedUrl(d.proof_path,90);if(error)adminNotice(error.message,true);else window.open(data.signedUrl,"_blank","noopener");});
   action.append(view);
   if(d.status==="pending"){
    ["approved","rejected"].forEach(decision=>{const b=document.createElement("button");b.textContent=decision==="approved"?"قبول وإضافة الرصيد":"رفض";b.addEventListener("click",async()=>{b.disabled=true;try{await adminCall("admin_review_deposit",{p_deposit_id:d.id,p_decision:decision,p_note:"تمت المراجعة من لوحة الإدارة"});adminNotice("تمت مراجعة الإيداع.");await loadAdminDeposits();}catch(e){adminNotice(e.message,true);b.disabled=false;}});action.append(b);});
   }
   return [d.customer_name||d.customer_email,d.amount+" "+d.currency,d.payment_method,d.status,new Date(d.created_at).toLocaleString("ar-EG"),action];
  });
  root.append(table(["العميل","المبلغ","الوسيلة","الحالة","التاريخ","إجراء"],rows));
 }catch(e){root.textContent=e.message;}
}
$("adminStaffForm")?.addEventListener("submit",async(e)=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{
  const permissions={};document.querySelectorAll(".admin-permissions input").forEach(c=>permissions[c.value]=c.checked);
  await adminCall("admin_upsert_staff",{p_email:$("staffEmail").value.trim(),p_role:$("staffRole").value,p_permissions:permissions,p_is_active:true});
  adminNotice("تمت إضافة الموظف أو تحديث صلاحياته.");$("adminStaffForm").reset();await loadAdminStaff();
 }catch(error){adminNotice(error.message,true);}finally{btn.disabled=false;}
});
async function loadAdminStaff(){
 const root=$("adminStaff");root.replaceChildren();
 try{
  const data=await adminCall("admin_list_staff");
  if(!data.length){root.textContent="لا يوجد موظفون.";return;}
  const rows=data.map(s=>{const remove=document.createElement("button");remove.textContent=s.is_active?"إيقاف":"متوقف";remove.disabled=!s.is_active||s.role==="owner";remove.addEventListener("click",async()=>{try{await adminCall("admin_remove_staff",{p_user_id:s.user_id});await loadAdminStaff();}catch(e){adminNotice(e.message,true);}});return[s.email,s.display_name,s.role,s.is_active?"نشط":"موقوف",s.user_id,remove];});
  root.append(table(["البريد","الاسم","الدور","الحالة","معرّف الحساب","إجراء"],rows));
 }catch(e){root.textContent=e.message;}
}
$("adminPaymentForm")?.addEventListener("submit",async(e)=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{await adminCall("admin_save_payment_method",{p_id:null,p_name:$("paymentName").value,p_instructions:$("paymentInstructions").value,p_currency:$("paymentCurrency").value,p_is_enabled:$("paymentEnabled").checked});adminNotice("تم حفظ وسيلة الدفع.");$("adminPaymentForm").reset();}
 catch(error){adminNotice(error.message,true);}finally{btn.disabled=false;}
});
$("adminWalletForm")?.addEventListener("submit",async(e)=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{await adminCall("admin_adjust_wallet",{p_customer_id:$("walletCustomerId").value.trim(),p_currency:$("walletCurrency").value,p_amount:Number($("walletAmount").value),p_description:$("walletDescription").value});adminNotice("تم تنفيذ التسوية وتسجيلها في سجل المحفظة.");$("adminWalletForm").reset();}
 catch(error){adminNotice(error.message,true);}finally{btn.disabled=false;}
});
async function loadAdminCustomers(){
 const root=$("adminCustomers");root.replaceChildren();
 try{const data=await adminCall("admin_list_customers");if(!data.length){root.textContent="لا يوجد عملاء.";return;}
 root.append(table(["البريد","الاسم","الهاتف","الحالة","معرّف الحساب","تاريخ التسجيل"],data.map(c=>[c.email,c.display_name,c.phone,c.account_status,c.user_id,new Date(c.created_at).toLocaleDateString("ar-EG")])));}
 catch(e){root.textContent=e.message;}
}
$("adminRefreshBtn")?.addEventListener("click",refreshAdmin);
window.addEventListener("hashchange",()=>{
 const isOwner=location.hash==="#owner";
 $("view-site").style.display=isOwner?"none":"";
 $("view-owner").style.display=isOwner?"":"none";
 if(isOwner){showAdminPanel("overview");refreshAdmin();}
});
if(location.hash==="#owner"){ $("view-site").style.display="none";$("view-owner").style.display="";refreshAdmin(); }

