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
let authMode = "login";
let currentUser = null;
let serviceCache = [];
let selectedOrderService = null;
let selectedOrderPayment = null;
let selectedRentalTool = null;

function message(text, type = "") {
  authMessage.textContent = text;
  authMessage.className = "auth-message" + (type ? " " + type : "");
}
function showAuthScreen(mode = "login") {
  authMode = mode;
  $("loginScreen").hidden = mode !== "login";
  $("signupScreen").hidden = mode !== "signup";
  $("authTitle").textContent = mode === "signup" ? "إنشاء حساب جديد" : "تسجيل الدخول";
  $("authPassword").autocomplete = "current-password";
  $("accountPanel").hidden = true;
  $("authForm").hidden = false;
  $("newPasswordRow").hidden = true;
  $("authPassword").parentElement.hidden = false;
  $("forgotPasswordBtn").hidden = false;
  message("");
}
function openAuth(mode = "login") {
  showAuthScreen(mode);
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  setTimeout(() => $(mode === "signup" ? "authName" : "authEmail")?.focus(), 50);
}
function closeAuth() {
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

$("authOpenBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("authCloseBtn")?.addEventListener("click", closeAuth);
backdrop?.addEventListener("click", (event) => { if (event.target === backdrop) closeAuth(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && backdrop.classList.contains("open")) closeAuth(); });
$("showSignupBtn")?.addEventListener("click", () => showAuthScreen("signup"));
$("showLoginBtn")?.addEventListener("click", () => showAuthScreen("login"));
$("accountOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount() : openAuth("login"));
$("homeOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount("orders") : openAuth("login"));
$("homeWalletBtn")?.addEventListener("click", () => currentUser ? showAccount("wallet") : openAuth("login"));
$("mobileOrdersBtn")?.addEventListener("click", () => currentUser ? showAccount("orders") : openAuth("login"));
$("mobileAccountBtn")?.addEventListener("click", () => currentUser ? showAccount("account") : openAuth("login"));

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
  const brand = $("orderBrand").value;
  const model = $("orderModel").value.trim();
  const name = $("orderCustomerName").value.trim();
  const phone = $("orderCustomerPhone").value.trim();
  const last4 = $("orderIdentifier").value.trim();
  if (!brand || !model || !name || !phone) {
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
 return catalogServices.filter(s=>s.category_id===category.id);
}
function categoryServiceCount(category){
 const childIds=catalogCategories.filter(c=>c.parent_id===category.id).map(c=>c.id);
 return categoryServices(category).length+childIds.reduce((sum,id)=>{
  const child=catalogCategories.find(c=>c.id===id);
  return sum+(child?categoryServiceCount(child):0);
 },0);
}
function catalogCategoryPath(category){
 const path=[];const seen=new Set();let current=category;
 while(current&&!seen.has(current.id)){
  seen.add(current.id);path.unshift(current.name_ar||current.name_en||"قسم");
  current=current.parent_id?catalogCategories.find(c=>c.id===current.parent_id):null;
 }
 return ["الرئيسية",...path].join(" / ");
}
function renderCatalogCategories(){
 const grid=$("servicesGrid");
 if(!grid) throw new Error("عنصر عرض الأقسام غير موجود في الصفحة.");
 grid.replaceChildren();
 $("catalogStepTitle").textContent="الأقسام الرئيسية";
 $("catalogStepHint").textContent="اختر القسم الرئيسي ثم انتقل بين أقسامه وخدماته";
 $("catalogBackBtn").hidden=true;
 $("catalogBreadcrumb").textContent="الرئيسية / الأقسام";
 const mainSlugs=new Set(["apple-services","tools-rental","software-hub","other-services"]);
 const labels={
  "apple-services":["خدمات Apple","","تشخيص وصيانة ودعم أجهزة Apple"],
  "tools-rental":["أدوات إيجار","🧰","الأقسام والأدوات المتاحة للإيجار"],
  "software-hub":["تفعيل البوكسات وبرامج السوفت وير","⚡","تفعيلات البرامج والبوكسات وخدمات الدعم المرخصة"],
  "other-services":["باقي الخدمات","▦","الصيانة والفحوصات والشبكات وباقي الخدمات"]
 };
 const roots=catalogCategories.filter(c=>!c.parent_id&&mainSlugs.has(c.slug))
  .sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 roots.forEach(category=>{
  const meta=labels[category.slug]||[category.name_ar||"قسم الخدمات","▦",category.description_ar||""];
  const tile=document.createElement("button");tile.type="button";tile.className="category-tile";
  tile.dataset.brand=brandForCategory(category);
  const icon=document.createElement("span");icon.className="tile-icon";icon.textContent=meta[1];
  const title=document.createElement("h3");title.textContent=meta[0];
  const desc=document.createElement("p");desc.textContent=meta[2];
  const bottom=document.createElement("div");bottom.className="tile-bottom";
  const qty=document.createElement("span");qty.className="tile-count";
  qty.textContent=categoryServiceCount(category)+" خدمة";
  const go=document.createElement("span");go.textContent="استعرض الأقسام والخدمات ←";
  bottom.append(qty,go);tile.append(icon,title,desc,bottom);
  tile.addEventListener("click",()=>{
   if(category.slug==="tools-rental"){renderRentalTools(category);document.body.classList.add("rental-explorer-open");}
   else renderCatalogServices(category);
  });
  grid.append(tile);
 });
 if(!roots.length){
  const empty=document.createElement("div");empty.className="catalog-empty";empty.setAttribute("role","status");
  empty.textContent="لا توجد أقسام رئيسية نشطة. راجع حالة الأقسام من لوحة المالك.";
  grid.append(empty);
 }
}

function renderRentalTools(category){
 selectedRentalTool=null;
 document.body.classList.add("rental-explorer-open");
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent="أدوات للإيجار";
 $("catalogStepHint").textContent="اختر الأداة لعرض باقات الإيجار المسجلة في قاعدة البيانات";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").textContent=catalogCategoryPath(category);
 const toolCategories=catalogCategories.filter(item=>item.parent_id===category.id).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 if(!toolCategories.length){
  const empty=document.createElement("div");empty.className="catalog-empty";empty.textContent="لم تتم إضافة أدوات لهذا القسم بعد.";
  grid.append(empty);return;
 }
 toolCategories.forEach(tool=>{
  const count=categoryServices(tool).length;
  const card=document.createElement("button");card.type="button";card.className="catalog-service-card rental-tool-card rental-tool-button";
  const icon=document.createElement("div");icon.className="emoji rental-tool-icon";icon.textContent="🧰";
  const title=document.createElement("h3");title.textContent=tool.name_ar;
  const note=document.createElement("div");note.className="note";note.textContent=count+" باقة مسجلة";
  card.append(icon,title,note);
  card.addEventListener("click",()=>renderRentalServices(tool));
  grid.append(card);
 });
}
function renderRentalServices(tool){
 selectedRentalTool=tool;
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent=tool.name_ar;
 $("catalogStepHint").textContent="الباقات والأسعار المسجلة — حالة كل باقة يتحكم بها المالك";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").textContent=catalogCategoryPath(tool);
 const rows=categoryServices(tool).slice().sort((a,b)=>(a.name_ar||"").localeCompare(b.name_ar||"","ar"));
 if(!rows.length){
  const empty=document.createElement("div");empty.className="catalog-empty";
  const heading=document.createElement("strong");heading.textContent="لا توجد باقات مسجلة لهذه الأداة حتى الآن";
  const detail=document.createElement("p");detail.textContent="القسم موجود في قاعدة البيانات، ويمكنك إضافة الباقات وتحديد أسعارها وحالتها من لوحة المالك.";
  empty.append(heading,detail);grid.append(empty);return;
 }
 rows.forEach(service=>{
  const card=document.createElement("article");card.className="catalog-service-card rental-service-card";
  const icon=document.createElement("div");icon.className="emoji rental-tool-icon";icon.textContent="🧰";
  const title=document.createElement("h3");title.textContent=service.name_ar;
  const amount=document.createElement("div");amount.className="price";
  amount.textContent=service.price==null?"السعر غير محدد":new Intl.NumberFormat("ar-EG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(service.price))+" "+(service.currency||"EGP");
  const note=document.createElement("div");note.className="note";note.textContent=service.description_ar||"تفاصيل الباقة ومدة الإيجار يراجعها المالك قبل التفعيل";
  const status=document.createElement("span");status.className="service-status";
  status.textContent=service.status==="active"?"متاحة للطلب":service.status==="paused"?"متوقفة مؤقتًا":service.status==="maintenance"?"تحت الصيانة":"قيد التجهيز";
  const button=document.createElement("button");button.type="button";button.className="btn rental-request-btn";
  const orderable=service.status==="active"&&Number(service.price)>0;
  if(orderable){
   button.textContent="طلب الخدمة";
   button.addEventListener("click",()=>openRentalRequest({name:tool.name_ar,serviceId:service.id},service.name_ar,Number(service.price),service.id));
  }else{
   button.disabled=true;
   button.textContent=service.status==="active"?"السعر يحتاج مراجعة":"قيد التجهيز";
  }
  card.append(icon,title,amount,note,status,button);grid.append(card);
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
function openRentalRequest(tool,serviceName,price,serviceId=null){
 selectedRentalRequest={tool:tool.name,serviceName,price,serviceId:serviceId||tool.serviceId||null};
 $("rentalRequestTool").textContent=tool.name;
 $("rentalRequestService").textContent=serviceName;
 $("rentalRequestPrice").textContent=rentalFormatPrice(price);
 $("rentalRequestPriceCopy").textContent=rentalFormatPrice(price);
 $("rentalPaymentAmount").textContent=rentalFormatPrice(price);
 $("rentalConfirmAmount").textContent=rentalFormatPrice(price);
 $("rentalServiceDuration").textContent=/6 ساعات/i.test(serviceName)?"مدة الإيجار: 6 ساعات":"مدة الإيجار موضحة في اسم الخدمة";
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
$("rentalRequestContinue")?.addEventListener("click",()=>{
 if(!selectedRentalRequest?.serviceId){$("rentalRequestMessage").textContent="الخدمة غير مرتبطة بمعرّف قاعدة البيانات بعد. لن ننشئ طلبًا غير قابل للربط.";return;}
 if(!Number.isFinite(Number(selectedRentalRequest.price))||Number(selectedRentalRequest.price)<=0){$("rentalRequestMessage").textContent="سعر هذه الخدمة غير محدد. يرجى مراجعة الإدارة قبل الطلب.";return;}
 setRentalStep(2);
});
$("rentalPaymentBack")?.addEventListener("click",()=>setRentalStep(1));
$("rentalPaymentContinue")?.addEventListener("click",()=>{
 const method=$("rentalPaymentMethod").value;
 const phone=$("rentalPayerPhone").value.trim();
 if(!method){$("rentalPaymentMessage").textContent="اختر وسيلة الدفع أولًا.";return;}
 if(!/^\+?[0-9 ()-]{8,20}$/.test(phone)){$("rentalPaymentMessage").textContent="اكتب رقم الموبايل الذي ستدفع منه بشكل صحيح.";return;}
 $("rentalConfirmMethod").textContent=$("rentalPaymentMethod").selectedOptions[0].textContent;
 $("rentalReviewAmount").textContent=rentalFormatPrice(selectedRentalRequest.price);
 $("rentalConfirmService").textContent=selectedRentalRequest.serviceName;
 $("rentalConfirmPhone").textContent=phone;
 setRentalStep(3);
});
$("rentalConfirmBack")?.addEventListener("click",()=>setRentalStep(2));
$("rentalRequestDone")?.addEventListener("click",closeRentalRequest);
$("rentalConfirmOrder")?.addEventListener("click",async()=>{
 const button=$("rentalConfirmOrder");
 button.disabled=true;
 button.textContent="جاري إنشاء الطلب...";
 $("rentalRequestMessage").textContent="";
 try{
  const {data,error}=await supabase.rpc("create_guest_order",{
   p_service_id:selectedRentalRequest.serviceId,
   p_device_brand:selectedRentalRequest.tool,
   p_device_model:selectedRentalRequest.serviceName,
   p_payer_phone:$("rentalPayerPhone").value.trim(),
   p_payment_method:$("rentalPaymentMethod").value,
   p_identifier_last4:null,
   p_customer_notes:"طلب زائر لخدمة إيجار. لا يتطلب إنشاء حساب."
  });
  if(error) throw error;
  $("rentalCreatedNumber").textContent=String(data.order_number);
  $("rentalCreatedPhone").textContent=$("rentalPayerPhone").value.trim();
  $("rentalCreatedToken").textContent=data.tracking_token;
  $("rentalCreatedSummary").textContent="تم حفظ الطلب رقم "+data.order_number+" بإجمالي "+rentalFormatPrice(data.amount)+"، وحالته الآن بانتظار الدفع. لم يتم تأكيد الدفع.";
  setRentalStep(4);
 }catch(error){
  $("rentalRequestMessage").textContent=error.message==="service_price_not_configured"?"سعر الخدمة غير مضبوط في قاعدة البيانات.":"تعذر إنشاء الطلب: "+(error.message||"خطأ غير معروف");
 }finally{
  button.disabled=false;
  button.textContent="تأكيد وإنشاء الطلب";
 }
});
function checkGroup(name){
 const n=(name||"").toLocaleLowerCase("ar");
 if(/apple|iphone|ipad|icloud|gsx|macbook|fmi|mdm|sold by|activation|part number|warranty|sim-lock|carrier/.test(n))return "Apple والفحوصات العامة";
 if(/samsung|knox/.test(n))return "Samsung";
 if(/xiaomi|redmi|poco/.test(n))return "Xiaomi";
 if(/huawei|honor/.test(n))return "Huawei وHONOR";
 if(/google pixel/.test(n))return "Google Pixel";
 if(/oppo|oneplus|realme|vivo|iqoo|motorola|itel|tecno|infinix|zte|nubia|redmagic|doogee|kyocera|asus|acer|lenovo|dell|hp|alcatel|nothing|sparx|cellecor|sonim/.test(n))return "باقي العلامات";
 return "الشبكات والفحوصات الأخرى";
}
function renderAppleCheckCatalog(category){
 const grid=$("servicesGrid");grid.replaceChildren();
 $("catalogStepTitle").textContent="الاتشكات وفحص الأجهزة";
 $("catalogStepHint").textContent="ابحث باسم الخدمة أو صفِّ النتائج حسب نوع الفحص";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").textContent=catalogCategoryPath(category);
 const source=categoryServices(category);
 const groups=["الكل",...new Set(source.map(item=>checkGroup(item.name_ar)))];
 const panel=document.createElement("section");panel.className="check-catalog-panel";
 const searchWrap=document.createElement("label");searchWrap.className="check-search-wrap";
 const searchIcon=document.createElement("span");searchIcon.textContent="⌕";searchIcon.setAttribute("aria-hidden","true");
 const search=document.createElement("input");search.type="search";search.placeholder="ابحث عن اسم الخدمة...";search.autocomplete="off";search.setAttribute("aria-label","ابحث في خدمات الفحص");
 const clear=document.createElement("button");clear.type="button";clear.className="check-clear-search";clear.textContent="مسح";clear.hidden=true;
 searchWrap.append(searchIcon,search,clear);
 const filterHeading=document.createElement("div");filterHeading.className="check-filter-heading";filterHeading.textContent="تصفية حسب نوع الفحص";
 const filters=document.createElement("div");filters.className="check-filter-row";
 const resultsHead=document.createElement("div");resultsHead.className="check-results-head";
 const count=document.createElement("strong");count.className="catalog-check-count";
 const sort=document.createElement("select");sort.className="check-sort";sort.setAttribute("aria-label","ترتيب الخدمات");
 [["original","الترتيب الأصلي"],["name","الاسم: أ إلى ي"],["price","السعر: الأقل أولًا"],["price-desc","السعر: الأعلى أولًا"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;sort.append(o);});
 const list=document.createElement("div");list.className="check-services-grid";
 const empty=document.createElement("div");empty.className="check-empty";empty.hidden=true;empty.textContent="لا توجد خدمات مطابقة لبحثك.";
 let activeGroup="الكل";
 function draw(){
  const term=search.value.trim().toLocaleLowerCase("ar");
  let rows=source.filter(item=>(activeGroup==="الكل"||checkGroup(item.name_ar)===activeGroup)&&(!term||((item.name_ar||"")+" "+(item.description_ar||"")).toLocaleLowerCase("ar").includes(term)));
  if(sort.value==="name")rows.sort((x,y)=>(x.name_ar||"").localeCompare(y.name_ar||"","ar"));
  if(sort.value==="price")rows.sort((x,y)=>(x.price??Infinity)-(y.price??Infinity));
  if(sort.value==="price-desc")rows.sort((x,y)=>(y.price??-Infinity)-(x.price??-Infinity));
  list.replaceChildren();
  rows.forEach((service,index)=>{
   const card=document.createElement("article");card.className="check-service-card";
   const top=document.createElement("div");top.className="check-card-top";
   const num=document.createElement("span");num.className="check-card-number";num.textContent=String(index+1).padStart(2,"0");
   const tag=document.createElement("span");tag.className="check-card-tag";tag.textContent=checkGroup(service.name_ar);
   top.append(num,tag);
   const title=document.createElement("h3");title.textContent=service.name_ar;
   const bottom=document.createElement("div");bottom.className="check-card-bottom";
   const price=document.createElement("strong");price.className="check-card-price";price.textContent=service.price==null?"السعر غير محدد":new Intl.NumberFormat("ar-EG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(service.price))+" "+(service.currency||"EGP");
   const kind=document.createElement("span");kind.className="check-card-kind";kind.textContent=service.status==="active"?"نشطة":"قيد التجهيز";
   bottom.append(price,kind);card.append(top,title,bottom);
   const button=document.createElement("button");button.type="button";button.className="btn";
   if(service.status==="active"&&Number(service.price)>0){button.textContent="عرض التفاصيل وطلب الخدمة";button.addEventListener("click",()=>openServiceOrder(service));}
   else{button.disabled=true;button.textContent=service.status==="active"?"السعر يحتاج مراجعة":"قيد التجهيز";}
   card.append(button);list.append(card);
  });
  count.textContent="عرض "+rows.length+" من أصل "+source.length+" خدمة";
  empty.hidden=rows.length!==0;list.hidden=rows.length===0;clear.hidden=!search.value;
 }
 groups.forEach((group,index)=>{
  const button=document.createElement("button");button.type="button";button.className="check-filter-chip"+(index===0?" active":"");button.textContent=group;
  button.addEventListener("click",()=>{activeGroup=group;filters.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===button));draw();});
  filters.append(button);
 });
 search.addEventListener("input",draw);
 clear.addEventListener("click",()=>{search.value="";search.focus();draw();});
 sort.addEventListener("change",draw);
 resultsHead.append(count,sort);panel.append(searchWrap,filterHeading,filters,resultsHead,list,empty);grid.append(panel);draw();
}
function renderCatalogServices(category){
 catalogSelectedCategory=category;
 if(brandForCategory(category)==="rental"){renderRentalTools(category);return;}
 const grid=$("servicesGrid");grid.replaceChildren();
 const brand=brandForCategory(category);
 const titles={apple:"خدمات Apple",xiaomi:"خدمات Xiaomi",samsung:"خدمات Samsung",huawei:"خدمات Huawei",honor:"خدمات HONOR",remote:"الصيانة والدعم عن بُعد",rental:"أدوات للإيجار",activation:"تفعيلات البرامج",boxes:"بوكسات السوفت وير",credit:"شحن الكريديت"};
 $("catalogStepTitle").textContent=category.slug==="software-hub"?(category.name_ar||"تفعيل البوكسات وبرامج السوفت وير"):(titles[brand]||category.name_ar);
 $("catalogStepHint").textContent="اختر الخدمة لعرض التفاصيل وإرسال طلبك";
 $("catalogBackBtn").hidden=false;
 $("catalogBreadcrumb").textContent=catalogCategoryPath(category);
 const children=catalogCategories.filter(c=>c.parent_id===category.id);
 if(children.length){
  children.forEach(child=>{
   const tile=document.createElement("button");tile.type="button";tile.className="category-tile";
   const icon=document.createElement("span");icon.className="tile-icon";icon.textContent="✓";
   const title=document.createElement("h3");title.textContent=child.name_ar;
   const desc=document.createElement("p");desc.textContent=child.description_ar||"خدمات الفحص والتشخيص";
   const bottom=document.createElement("div");bottom.className="tile-bottom";
   const qty=document.createElement("span");qty.className="tile-count";qty.textContent=categoryServiceCount(child)+" خدمة";
   const go=document.createElement("span");go.textContent="استعرض الخدمات ←";
   bottom.append(qty,go);tile.append(icon,title,desc,bottom);
   tile.addEventListener("click",()=>renderCatalogServices(child));grid.append(tile);
  });
  $("catalogStepTitle").textContent=(titles[brand]||category.name_ar)+" · الأقسام";
  $("catalogStepHint").textContent="اختر نوع الفحص لعرض الخدمات المتاحة";
  $("catalogBreadcrumb").textContent=catalogCategoryPath(category);
 }
 if(category.slug==="apple-general-checks"){renderAppleCheckCatalog(category);return;}
 const list=categoryServices(category);
 if(!list.length&&!children.length){const empty=document.createElement("div");empty.className="catalog-empty";empty.innerHTML="<strong>القسم جاهز لاستقبال الخدمات</strong><p>سيتم عرض الخدمات هنا بمجرد إضافتها وتفعيلها من لوحة المالك.</p>";grid.append(empty);return;}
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
  const button=document.createElement("button");button.type="button";button.className="btn";
  const orderable=service.status==="active"&&Number(service.price)>0;
  if(orderable){button.textContent="عرض التفاصيل وطلب الخدمة";button.addEventListener("click",()=>openServiceOrder(service));}
  else{button.disabled=true;button.textContent=service.status==="active"?"السعر يحتاج مراجعة":"قريبًا · غير متاح للطلب";button.title="يمكن تعديل حالة الخدمة وسعرها من لوحة المالك";}
  const state=document.createElement("span");state.className="service-status";state.textContent=service.status==="active"?(orderable?"متاحة للطلب":"نشطة · بانتظار السعر"):service.status==="paused"?"متوقفة مؤقتًا":service.status==="maintenance"?"تحت الصيانة":"قيد التجهيز";
  card.append(icon,title,price,note,state,button);grid.append(card);
 });
}
$("catalogBackBtn")?.addEventListener("click",()=>{
 // Rental navigation has three levels: categories -> tools -> rental services.
 if(document.body.classList.contains("rental-explorer-open")){
  if(selectedRentalTool){
   selectedRentalTool=null;
   const category=catalogCategories.find(c=>c.slug==="tools-rental");
   if(category){renderRentalTools(category);return;}
  }
  document.body.classList.remove("rental-explorer-open");
  catalogSelectedCategory=null;
  renderCatalogCategories();
  return;
 }
 // For nested catalog categories, go up exactly one level.
 if(catalogSelectedCategory?.parent_id){
  const parent=catalogCategories.find(c=>c.id===catalogSelectedCategory.parent_id);
  if(parent){renderCatalogServices(parent);return;}
 }
 catalogSelectedCategory=null;
 renderCatalogCategories();
});
async function loadServices(){
 const grid=$("servicesGrid"),select=$("f_service");
 if(!grid) return;
 grid.innerHTML='<div class="catalog-loading" role="status">جاري تجهيز الأقسام والخدمات...</div>';
 const withTimeout=(promise,label)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error("انتهت مهلة تحميل "+label+" بعد 10 ثوانٍ.")),10000))]);
 try{
  const categoryPromise=withTimeout(supabase.from("service_categories").select("id,parent_id,name_ar,name_en,slug,description_ar,sort_order").eq("is_active",true).order("sort_order"),"الأقسام");
  const servicePromise=withTimeout(supabase.from("services").select("id,category_id,name_ar,description_ar,price,currency,estimated_hours,requirements,service_type,image_path,status").order("name_ar"),"الخدمات");
  const [categoryResult,serviceResult]=await Promise.allSettled([categoryPromise,servicePromise]);
  if(categoryResult.status==="rejected") throw categoryResult.reason;
  if(categoryResult.value.error) throw categoryResult.value.error;
  catalogCategories=categoryResult.value.data||[];
  if(serviceResult.status==="fulfilled"&&!serviceResult.value.error){
   serviceCache=serviceResult.value.data||[];
   catalogServices=serviceCache;
  }else{
   serviceCache=[];catalogServices=[];
   console.error("services query failed",serviceResult.status==="rejected"?serviceResult.reason:serviceResult.value.error);
  }
  if(select){
   select.replaceChildren(new Option("اختر الخدمة المطلوبة",""));
   serviceCache.filter(service=>service.status==="active"&&Number(service.price)>0).forEach(service=>select.add(new Option(service.name_ar,service.id)));
  }
  renderCatalogCategories();
  const categoryCount=$("homeCategoryCount");if(categoryCount)categoryCount.textContent=String(catalogCategories.length);
  const serviceCount=$("homeServiceCount");if(serviceCount)serviceCount.textContent=String(serviceCache.length);
  if(serviceResult.status==="rejected"||(serviceResult.status==="fulfilled"&&serviceResult.value.error)){
   const warning=document.createElement("p");warning.className="catalog-load-warning";warning.setAttribute("role","status");
   warning.textContent="الأقسام ظاهرة، لكن تعذر تحميل الخدمات. أعد المحاولة بعد قليل.";
   grid.prepend(warning);
   console.error("catalog services unavailable");
   window.dispatchEvent(new CustomEvent("unlocly:catalog-failed"));
   return;
  }
  console.info("Catalog ready",{categories:catalogCategories.length,services:serviceCache.length});
  window.dispatchEvent(new CustomEvent("unlocly:catalog-ready"));
 }catch(error){
  console.error("catalog load failed",error);
  grid.replaceChildren();
  const panel=document.createElement("div");panel.className="catalog-empty catalog-load-error";panel.setAttribute("role","alert");
  const heading=document.createElement("strong");heading.textContent="تعذر تحميل الأقسام";
  const detail=document.createElement("p");detail.textContent=error?.message||"حدث خطأ غير متوقع أثناء تحميل الكتالوج.";
  const retry=document.createElement("button");retry.type="button";retry.className="btn";retry.textContent="إعادة المحاولة";
  retry.addEventListener("click",()=>{retry.disabled=true;retry.textContent="جاري إعادة المحاولة...";loadServices();});
  panel.append(heading,detail,retry);grid.append(panel);
  window.dispatchEvent(new CustomEvent("unlocly:catalog-failed"));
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

async function showAccount(target="orders") {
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
  requestAnimationFrame(()=>{
    const targetEl=target==="wallet"?$("myWallet")?.closest(".account-wallet"):target==="account"?$("accountPanel"):orders;
    targetEl?.scrollIntoView({behavior:"smooth",block:"start"});
  });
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
let authRedirectInProgress = false;
supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateAuthButton();
  if (currentUser && location.hash === "#owner") {
    queueMicrotask(() => {
      closeAuth();
      void openOwnerWorkspace();
    });
    return;
  }
  if (currentUser && backdrop.classList.contains("open") && !authRedirectInProgress) {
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
  event.preventDefault();
  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;
  const submit = $("authSubmitBtn");
  submit.disabled = true;
  message("جاري الاتصال بالخادم والتحقق من بيانات الدخول...");
  submit.textContent = "جارٍ التحقق...";
  try {
    authRedirectInProgress = true;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const { error: accessError } = await supabase.rpc("admin_dashboard_summary");
    if (!accessError) {
      message("تم التحقق من صلاحية الإدارة. جاري فتح لوحة المالك...", "success");
      closeAuth();
      if (location.hash !== "#owner") location.hash = "#owner";
      else void openOwnerWorkspace();
    } else if (accessError.code === "42501" || /permission_denied/i.test(accessError.message || "")) {
      authRedirectInProgress = false;
      message("تم تسجيل الدخول بنجاح. جاري فتح حساب العميل...", "success");
      showAccount();
    } else {
      throw accessError;
    }
  } catch (error) {
    authRedirectInProgress = false;
    const raw = String(error?.message || "");
    const friendly = /invalid login credentials/i.test(raw) ? "البريد الإلكتروني أو كلمة المرور غير صحيحة." : /email not confirmed/i.test(raw) ? "يجب تأكيد البريد الإلكتروني أولًا من الرسالة المرسلة إليك." : /network|fetch/i.test(raw) ? "تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى." : (raw || "تعذر تسجيل الدخول. حاول مرة أخرى.");
    message(friendly, "error");
  } finally {
    submit.disabled = false;
    submit.textContent = "تسجيل الدخول";
  }
});

$("signupForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const displayName = $("authName").value.trim();
  const phone = $("authPhone").value.trim();
  const email = $("signupEmail").value.trim().toLowerCase();
  const password = $("signupPassword").value;
  if (!displayName) { message("اكتب الاسم بالكامل.", "error"); return; }
  if (!/^\+?[0-9\s()-]{8,20}$/.test(phone)) { message("اكتب رقم موبايل صحيحًا مع مفتاح الدولة عند الحاجة.", "error"); return; }
  const submit = $("signupSubmitBtn");
  submit.disabled = true;
  submit.textContent = "جاري إنشاء الحساب...";
  message("جاري إنشاء حسابك...");
  try {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { display_name: displayName, phone }, emailRedirectTo: window.location.origin + "/" }
    });
    if (error) throw error;
    if (data.session) message("تم إنشاء الحساب بنجاح.", "success");
    else message("تم إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني ثم سجّل الدخول.", "success");
  } catch (error) {
    message(error.message || "تعذر إنشاء الحساب. حاول مرة أخرى.", "error");
  } finally {
    submit.disabled = false;
    submit.textContent = "إنشاء الحساب";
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

/* Owner workspace navigation shell — visual-only, existing permissions/data calls remain intact */
const adminShell=document.querySelector("#view-owner .admin-shell");
$("adminSidebarToggle")?.addEventListener("click",()=>{
 if(window.matchMedia("(max-width:760px)").matches){
  const open=adminShell.classList.toggle("mobile-open");
  $("adminSidebarToggle").setAttribute("aria-expanded",String(open));
 }else{
  const collapsed=adminShell.classList.toggle("sidebar-collapsed");
  $("adminSidebarToggle").setAttribute("aria-expanded",String(!collapsed));
 }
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
let adminAccess={dashboard:false,orders:false,catalog:false,finance:false,customers:false,staff:false};
let adminIsOwner=false;
async function canCallAdmin(fn){
 try{await adminCall(fn);return true;}catch(error){if(error?.code==="42501"||/permission_denied|owner_only/i.test(error?.message||""))return false;throw error;}
}
function applyAdminAccess(){
 const map={overview:adminAccess.dashboard,orders:adminAccess.orders,services:adminAccess.catalog,finance:adminAccess.finance,staff:adminAccess.staff,customers:adminAccess.customers};
 document.querySelectorAll(".admin-nav[data-panel]").forEach(b=>{b.hidden=!map[b.dataset.panel];});
 document.querySelectorAll(".admin-panel").forEach(p=>{const key=p.id.replace("admin-","");p.hidden=!map[key];});
 const first=Object.keys(map).find(k=>map[k]);
 if(first)showAdminPanel(first);
}
async function refreshAdmin() {
 if(!currentUser){adminNotice("يجب تسجيل الدخول بحساب موظف معتمد.",true);return;}
 adminNotice("جاري التحقق من صلاحيات كل قسم...");
 try{
  const [dashboard,orders,catalog,finance,customers,staff]=await Promise.all([
   canCallAdmin("admin_dashboard_summary"),canCallAdmin("admin_list_orders"),canCallAdmin("admin_list_services"),
   canCallAdmin("admin_list_deposits"),canCallAdmin("admin_list_customers"),canCallAdmin("admin_list_staff")
  ]);
  adminAccess={dashboard,orders,catalog,finance,customers,staff};
  applyAdminAccess();
  if(!Object.values(adminAccess).some(Boolean))throw new Error("لا توجد صلاحيات إدارية مفعّلة لهذا الحساب.");
  const jobs=[];
  if(dashboard)jobs.push((async()=>{const summary=await adminCall("admin_dashboard_summary");const stats=$("adminStats");stats.replaceChildren();[["العملاء",summary.customers],["طلبات جديدة",summary.orders_pending],["طلبات نشطة",summary.orders_active],["إيداعات معلقة",summary.deposits_pending],["خدمات متاحة",summary.services_active]].forEach(([label,value])=>{const card=document.createElement("div");card.className="admin-stat";const n=document.createElement("b");n.textContent=Number(value||0).toLocaleString("ar-EG");const t=document.createElement("span");t.textContent=label;card.append(n,t);stats.append(card);});})());
  if(orders)jobs.push(loadAdminOrders());
  if(catalog)jobs.push(loadAdminServices(),loadAdminCategories(),loadAdminProviders());
  if(finance)jobs.push(loadAdminDeposits());
  if(staff)jobs.push(loadAdminStaff());
  if(customers)jobs.push(loadAdminCustomers());
  const results=await Promise.allSettled(jobs);
  const failed=results.filter(x=>x.status==="rejected");
  adminNotice(failed.length?("تم تحميل الصلاحيات، مع تعذر تحميل "+failed.length+" جزء. راجع رسائل كل قسم."):"تم التحقق من صلاحيات الحساب وتحميل الأقسام المسموح بها.");
 }catch(error){adminNotice(error.message==="permission_denied"?"هذا الحساب ليس لديه صلاحية دخول لوحة الإدارة.":"تعذر تحميل لوحة الإدارة: "+error.message,true);}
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
async function loadAdminOrders() {
  const root=$("adminOrders");root.replaceChildren();
  try {
    const data=await adminCall("admin_list_orders");
    const {data:guestOrders,error:guestError}=await supabase.rpc("admin_list_guest_orders");
    if(guestError) throw guestError;
    if(!data.length && !(guestOrders||[]).length){root.textContent="لا توجد طلبات حتى الآن.";return;}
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
    if((guestOrders||[]).length){
      const guestRows=guestOrders.map(o=>[
        o.order_number,"زائر · "+(o.payer_phone||"—"),o.service_name,
        [o.device_brand,o.device_model].filter(Boolean).join(" "),
        o.status+" / "+o.payment_status,
        o.quoted_amount==null?"بانتظار التسعير":o.quoted_amount+" "+o.currency,
        "طلب زائر · "+(o.payment_method||"غير محدد")
      ]);
      const heading=document.createElement("h3");heading.textContent="طلبات الزوار";heading.style.marginTop="24px";root.append(heading);
      root.append(table(["رقم","مرجع الموبايل","الخدمة","الجهاز","الحالة","السعر","الدفع"],guestRows));
    }
  }catch(e){root.textContent=e.message;}
}
let adminServiceRows=[];
let adminProviderRows=[];
function adminServiceStatusLabel(status){
 return ({draft:"مسودة",active:"متاحة",paused:"متوقفة",maintenance:"صيانة"})[status]||status||"—";
}
function renderAdminServiceRows(){
 const root=$("adminServices");if(!root)return;
 const query=($("adminServiceSearch")?.value||"").trim().toLocaleLowerCase("ar");
 const status=$("adminServiceStatusFilter")?.value||"all";
 const categoryNames=new Map(adminCategoryRows.map(c=>[c.id,adminCategoryPath(c)]));
 const counts=adminServiceRows.reduce((acc,row)=>{acc[row.status]=(acc[row.status]||0)+1;return acc;},{});
 const summary=$("adminServiceSummary");
 if(summary)summary.textContent="الإجمالي "+adminServiceRows.length+" · مسودة "+(counts.draft||0)+" · متاحة "+(counts.active||0)+" · متوقفة "+(counts.paused||0)+" · صيانة "+(counts.maintenance||0);
 const filtered=adminServiceRows.filter(service=>{
  if(status!=="all"&&service.status!==status)return false;
  const haystack=[service.name_ar,service.name_en,service.description_ar,service.slug,categoryNames.get(service.category_id)].filter(Boolean).join(" ").toLocaleLowerCase("ar");
  return !query||haystack.includes(query);
 });
 if(!filtered.length){root.textContent=adminServiceRows.length?"لا توجد خدمات تطابق البحث أو التصفية.":"لا توجد خدمات مسجلة.";return;}
 const rows=filtered.map(service=>{
  const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";
  edit.addEventListener("click",()=>{
   const form=$("adminServiceForm");
   $("adminServiceId").value=service.id;
   $("adminServiceName").value=service.name_ar||"";
   $("adminServiceDescription").value=service.description_ar||"";
   $("adminServicePrice").value=service.price??"";
   $("adminServiceCurrency").value=service.currency||"EGP";
   $("adminServiceStatus").value=service.status||"draft";
   $("adminServiceCategory").value=service.category_id||"";
   $("adminServiceType").value=service.service_type||"diagnostics";
   const providerSelect=$("adminServiceProvider");
   const providerId=service.provider_id||"";
   if(providerId&&!Array.from(providerSelect.options).some(option=>option.value===providerId)){
    const provider=adminProviderRows.find(item=>item.id===providerId);
    providerSelect.add(new Option((provider?.name||"مزود مرتبط")+" · متوقف",providerId));
   }
   providerSelect.value=providerId;
   form.dataset.originalProviderId=providerId;
   $("adminServiceImage").value="";
   showAdminPanel("services");
   form.scrollIntoView({behavior:"smooth",block:"start"});
   $("adminServiceName").focus({preventScroll:true});
   adminNotice("أنت تعدّل الآن: "+service.name_ar);
  });
  const price=service.price==null?"غير محدد":new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(service.price))+" "+service.currency;
  const statusNode=document.createElement("span");statusNode.textContent=adminServiceStatusLabel(service.status);
  statusNode.className="service-status";
  return [service.name_ar,categoryNames.get(service.category_id)||"بدون قسم",price,statusNode,edit];
 });
 root.replaceChildren(table(["الخدمة","القسم","السعر","الحالة","إجراء"],rows));
}
async function loadAdminServices(){
 const root=$("adminServices");if(!root)return;root.textContent="جاري تحميل الخدمات...";
 try{
  const [services,categories,providers]=await Promise.all([
   adminCall("admin_list_services"),
   adminCall("admin_list_categories"),
   adminCall("admin_list_providers")
  ]);
  adminServiceRows=services||[];
  adminCategoryRows=categories||[];
  adminProviderRows=providers||[];
  const categorySelect=$("adminServiceCategory");
  const selectedCategory=categorySelect.value;
  categorySelect.replaceChildren(new Option("اختر القسم",""));
  adminCategoryRows.forEach(category=>categorySelect.add(new Option(adminCategoryPath(category),category.id)));
  if(selectedCategory)categorySelect.value=selectedCategory;
  const providerSelect=$("adminServiceProvider");
  const selectedProvider=providerSelect.value;
  providerSelect.replaceChildren(new Option("بدون مزود مرتبط",""));
  adminProviderRows.filter(provider=>provider.is_enabled).forEach(provider=>providerSelect.add(new Option(provider.name,provider.id)));
  if(selectedProvider&&Array.from(providerSelect.options).some(option=>option.value===selectedProvider))providerSelect.value=selectedProvider;
  renderAdminServiceRows();
 }catch(error){
  root.textContent="تعذر تحميل الخدمات: "+(error.message||"خطأ غير معروف");
  adminNotice("تعذر تحميل كتالوج الخدمات: "+(error.message||""),true);
 }
}
$("adminServiceSearch")?.addEventListener("input",renderAdminServiceRows);
$("adminServiceStatusFilter")?.addEventListener("change",renderAdminServiceRows);
function resetAdminServiceForm(){
 const form=$("adminServiceForm");
 form.reset();
 $("adminServiceId").value="";
 form.dataset.originalProviderId="";
 $("adminServiceCurrency").value="EGP";
 $("adminServiceStatus").value="draft";
 $("adminServiceImage").value="";
}
$("adminServiceNewBtn")?.addEventListener("click",()=>{
 resetAdminServiceForm();
 showAdminPanel("services");
 $("adminServiceName").focus();
 adminNotice("نموذج خدمة جديدة — لن تظهر للعملاء إلا بعد تفعيلها وتحديد سعرها.");
});
$("adminServiceClear")?.addEventListener("click",()=>{
 resetAdminServiceForm();
 adminNotice("تم تفريغ نموذج الخدمة.");
});
$("adminServiceForm")?.addEventListener("submit",async event=>{
 event.preventDefault();
 const form=event.currentTarget;
 const button=event.submitter||form.querySelector('button[type="submit"]');
 if(button)button.disabled=true;
 try{
  const currentId=$("adminServiceId").value||null;
  const providerId=$("adminServiceProvider").value||null;
  const originalProviderId=form.dataset.originalProviderId||"";
  const serviceId=await adminCall("admin_save_service",{
   p_service_id:currentId,
   p_name_ar:$("adminServiceName").value.trim(),
   p_description_ar:$("adminServiceDescription").value.trim(),
   p_price:$("adminServicePrice").value===""?null:Number($("adminServicePrice").value),
   p_currency:$("adminServiceCurrency").value,
   p_status:$("adminServiceStatus").value,
   p_category_id:$("adminServiceCategory").value||null
  });
  if((providerId||"")!==originalProviderId){
   await adminCall("admin_assign_service_provider",{p_service_id:serviceId,p_provider_id:providerId});
  }
  await adminCall("admin_set_service_type",{p_service_id:serviceId,p_service_type:$("adminServiceType").value});
  const file=$("adminServiceImage").files?.[0];
  if(file){
   if(file.size>5*1024*1024)throw new Error("صورة الخدمة أكبر من 5 ميجابايت.");
   if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw new Error("صيغة الصورة غير مدعومة.");
   const ext=file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"");
   if(!ext)throw new Error("تعذر تحديد امتداد الصورة.");
   const path=serviceId+"/cover."+ext;
   const {error}=await supabase.storage.from("service-media").upload(path,file,{upsert:true,contentType:file.type});
   if(error)throw error;
   await adminCall("admin_set_service_image",{p_service_id:serviceId,p_image_path:path});
  }
  resetAdminServiceForm();
  adminNotice(currentId?"تم تحديث بيانات الخدمة بنجاح.":"تمت إضافة الخدمة كمسودة/بالحالة التي اخترتها.");
  await Promise.all([loadAdminServices(),loadServices()]);
  document.dispatchEvent(new CustomEvent("unlocly:service-saved"));
 }catch(error){
  adminNotice("لم يتم إكمال حفظ الخدمة: "+(error.message||"خطأ غير معروف"),true);
 }finally{
  if(button)button.disabled=false;
 }
});

let adminCategoryRows=[];
function adminCategoryPath(category,rows=adminCategoryRows){
 const parts=[];const seen=new Set();let current=category;
 while(current&&!seen.has(current.id)){
  seen.add(current.id);parts.unshift(current.name_ar||current.name_en||"قسم");
  current=current.parent_id?rows.find(item=>item.id===current.parent_id):null;
 }
 return parts.join(" / ");
}
function populateAdminCategoryParentOptions(excludeId=null){
 const select=$("adminCategoryParent");if(!select)return;
 const blocked=new Set();
 if(excludeId){
  blocked.add(excludeId);let changed=true;
  while(changed){changed=false;adminCategoryRows.forEach(c=>{if(c.parent_id&&blocked.has(c.parent_id)&&!blocked.has(c.id)){blocked.add(c.id);changed=true;}});}
 }
 select.replaceChildren(new Option("قسم رئيسي — بدون قسم أعلى",""));
 adminCategoryRows.filter(c=>!blocked.has(c.id)).forEach(c=>select.add(new Option(adminCategoryPath(c),c.id)));
}
async function loadAdminCategories(){
 const root=$("adminCategories"),select=$("adminServiceCategory");if(!root)return;root.replaceChildren();
 try{
  const rows=await adminCall("admin_list_categories");adminCategoryRows=rows||[];
  select.replaceChildren(new Option("اختر القسم",""));
  adminCategoryRows.forEach(c=>select.add(new Option(adminCategoryPath(c),c.id)));
  populateAdminCategoryParentOptions($("adminCategoryId").value||null);
  root.append(table(["المسار الهرمي","Slug","الترتيب","الظهور","إجراء"],adminCategoryRows.map(c=>{
   const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";
   edit.addEventListener("click",()=>{
    $("adminCategoryId").value=c.id;
    $("adminCategoryName").value=c.name_ar;
    $("adminCategoryNameEn").value=c.name_en||"";
    $("adminCategoryDescription").value=c.description_ar||"";
    $("adminCategorySlug").value=c.slug;
    $("adminCategorySort").value=c.sort_order;
    $("adminCategoryActive").checked=c.is_active;
    populateAdminCategoryParentOptions(c.id);
    $("adminCategoryParent").value=c.parent_id||"";
    $("adminCategoryName").focus();
   });
   return [adminCategoryPath(c),c.slug,c.sort_order,c.is_active?"ظاهر":"مخفي",edit];
  })));
 }catch(e){root.textContent=e.message;}
}
$("adminCategoryClear")?.addEventListener("click",()=>{
 $("adminCategoryForm").reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;
 populateAdminCategoryParentOptions(null);
});
$("adminCategoryForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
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
  adminNotice("تم حفظ القسم وربطه بمكانه في شجرة الأقسام.");
  $("adminCategoryForm").reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;
  await Promise.all([loadAdminCategories(),loadServices()]);
  document.dispatchEvent(new CustomEvent("unlocly:category-saved"));
 }catch(err){adminNotice(err.message,true);}finally{btn.disabled=false;}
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
function resetStaffEditor(){
 $("adminStaffForm")?.reset();$("staffEmail").readOnly=false;$("staffActive").checked=true;$("staffFormTitle").textContent="إضافة مشرف";$("staffSubmitBtn").textContent="إضافة المشرف";$("staffCancelEdit").hidden=true;
 document.querySelectorAll(".admin-permissions input").forEach(c=>c.checked=c.value==="dashboard.view");
}
$("staffCancelEdit")?.addEventListener("click",resetStaffEditor);
$("adminStaffForm")?.addEventListener("submit",async(e)=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{
  const permissions={};document.querySelectorAll(".admin-permissions input").forEach(c=>permissions[c.value]=c.checked);
  await adminCall("admin_upsert_staff",{p_email:$("staffEmail").value.trim(),p_role:$("staffRole").value,p_permissions:permissions,p_is_active:$("staffActive").checked});
  adminNotice("تم حفظ بيانات المشرف وصلاحياته مباشرة.");resetStaffEditor();await loadAdminStaff();
 }catch(error){adminNotice(error.message,true);}finally{btn.disabled=false;}
});
async function loadAdminStaff(){
 const root=$("adminStaff");root.replaceChildren();
 try{
  const data=await adminCall("admin_list_staff");
  adminIsOwner=data.some(s=>s.user_id===currentUser?.id&&s.role==="owner"&&s.is_active);
  if(!data.length){root.textContent="لا يوجد مشرفون.";return;}
  const rows=data.map(s=>{
   const actions=document.createElement("div");actions.className="admin-actions";
   const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل الصلاحيات";edit.disabled=!adminIsOwner||s.role==="owner";
   edit.addEventListener("click",()=>{ $("staffEmail").value=s.email||"";$("staffEmail").readOnly=true;$("staffRole").value=s.role;$("staffActive").checked=!!s.is_active;document.querySelectorAll(".admin-permissions input").forEach(c=>c.checked=!!s.permissions?.[c.value]);$("staffFormTitle").textContent="تعديل المشرف";$("staffSubmitBtn").textContent="حفظ التعديلات";$("staffCancelEdit").hidden=false;$("staffEmail").scrollIntoView({behavior:"smooth",block:"center"});});
   const toggle=document.createElement("button");toggle.type="button";toggle.textContent=s.is_active?"إيقاف":"إعادة تفعيل";toggle.disabled=!adminIsOwner||s.role==="owner";
   toggle.addEventListener("click",async()=>{if(!confirm((s.is_active?"إيقاف":"إعادة تفعيل")+" حساب المشرف "+s.email+"؟"))return;try{await adminCall("admin_upsert_staff",{p_email:s.email,p_role:s.role,p_permissions:s.permissions||{},p_is_active:!s.is_active});adminNotice("تم تحديث حالة المشرف.");await loadAdminStaff();}catch(e){adminNotice(e.message,true);}});
   actions.append(edit,toggle);
   return[s.email,s.display_name,s.role,Object.entries(s.permissions||{}).filter(([,v])=>v).map(([k])=>k).join("، ")||"بدون صلاحيات",s.is_active?"نشط":"موقوف",actions];
  });
  root.append(table(["البريد","الاسم","الدور","الصلاحيات الفعالة","الحالة","إجراءات"],rows));
  if(!adminIsOwner)adminNotice("يمكنك الاطلاع على فريق العمل فقط؛ إدارة حسابات المشرفين متاحة للمالك حصريًا.");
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
async function openOwnerWorkspace(){
 $("view-owner").style.display="none";
 $("view-site").style.display="";
 if(!currentUser){openAuth("login");return;}
 try{
  await adminCall("admin_dashboard_summary");
  $("view-site").style.display="none";
  $("view-owner").style.display="";
  showAdminPanel("overview");
  await refreshAdmin();
 }catch(error){
  history.replaceState(null,"",location.pathname+location.search);
  adminNotice("هذا الحساب ليس لديه صلاحية دخول لوحة الإدارة.",true);
  alert("الدخول إلى مساحة الإدارة مخصص للحسابات المعتمدة فقط.");
 }
}
window.addEventListener("hashchange",()=>{
 if(location.hash==="#owner"){void openOwnerWorkspace();return;}
 $("view-site").style.display="";
 $("view-owner").style.display="none";
});
if(location.hash==="#owner"){void openOwnerWorkspace();}


/* Owner services workspace — four root sections, drill-down cards and modal editing */
(()=>{
 const $=id=>document.getElementById(id);
 const panel=$("admin-services");if(!panel)return;
 const serviceForm=$("adminServiceForm"),categoryForm=$("adminCategoryForm");
 const serviceCard=serviceForm?.closest(".admin-card");
 const categoryCard=categoryForm?.closest(".admin-card");
 const serviceList=$("adminServices");
 const summary=$("adminServiceSummary");
 const searchTools=$("adminServiceSearch")?.closest(".admin-service-tools");
 if(serviceCard)serviceCard.hidden=true;
 if(categoryCard)categoryCard.hidden=true;
 if(serviceList)serviceList.hidden=true;
 if(summary)summary.hidden=true;
 if(searchTools)searchTools.hidden=true;
 const heading=panel.querySelector(".admin-card h3");
 if(heading)heading.closest(".admin-card").hidden=true;
 const workspace=document.createElement("section");
 workspace.className="owner-services-workspace";
 workspace.innerHTML='<div class="owner-services-heading"><div><span class="owner-eyebrow">UNLOCLY · CATALOG CONTROL</span><h2>إدارة الأقسام والخدمات</h2><p>اختار القسم الرئيسي، وبعدها ادخل للأقسام الفرعية والخدمات وعدّل كل عنصر من نافذته.</p></div><div class="owner-global-actions"><button type="button" class="owner-action owner-action-primary" id="ownerAddService">＋ إضافة خدمة جديدة</button><button type="button" class="owner-action owner-action-secondary" id="ownerAddCategory">＋ إضافة قسم جديد</button></div></div><div class="owner-catalog-stats" id="ownerCatalogStats"></div><div class="owner-bulk-toolbar" id="ownerBulkToolbar"><div class="owner-bulk-top"><strong>التحكم الجماعي</strong><span id="ownerBulkCount">لم يتم تحديد عناصر</span></div><div class="owner-bulk-row"><button type="button" class="owner-action owner-action-secondary" id="ownerSelectAllCategories">تحديد كل الأقسام</button><button type="button" class="owner-action owner-action-secondary" id="ownerClearCategories">إلغاء تحديد الأقسام</button><select id="ownerBulkCategoryState" aria-label="حالة الأقسام"><option value="active">إظهار الأقسام للعملاء</option><option value="inactive">إخفاء الأقسام عن العملاء</option></select><button type="button" class="owner-action owner-action-primary" id="ownerApplyCategories">تطبيق على الأقسام المحددة</button></div><div class="owner-bulk-row"><button type="button" class="owner-action owner-action-secondary" id="ownerSelectAllServices">تحديد كل الخدمات</button><button type="button" class="owner-action owner-action-secondary" id="ownerClearServices">إلغاء تحديد الخدمات</button><select id="ownerBulkServiceState" aria-label="حالة الخدمات"><option value="draft">تحويل لمسودة</option><option value="active">إتاحة الخدمات</option><option value="paused">إيقاف الخدمات</option><option value="maintenance">وضع الصيانة</option></select><button type="button" class="owner-action owner-action-primary" id="ownerApplyServices">تطبيق على الخدمات المحددة</button></div></div><div class="owner-bulk-feedback" id="ownerBulkFeedback" role="status" aria-live="polite" hidden></div><div class="owner-catalog-breadcrumb" id="ownerCatalogBreadcrumb"></div><div class="owner-current-heading" id="ownerCurrentHeading"></div><div class="owner-catalog-grid" id="ownerCatalogGrid"></div><div class="owner-service-list" id="ownerCurrentServices"></div>';
 panel.prepend(workspace);
 const sd=document.createElement("dialog");sd.className="owner-edit-dialog";sd.id="ownerServiceDialog";sd.innerHTML='<div class="owner-dialog-head"><div><span>UNLOCLY · SERVICE EDITOR</span><h3>بيانات الخدمة</h3></div><button type="button" class="owner-dialog-x" aria-label="إغلاق">×</button></div><div class="owner-dialog-content" id="ownerServiceDialogContent"></div>';
 const cd=document.createElement("dialog");cd.className="owner-edit-dialog";cd.id="ownerCategoryDialog";cd.innerHTML='<div class="owner-dialog-head"><div><span>UNLOCLY · CATEGORY EDITOR</span><h3>بيانات القسم</h3></div><button type="button" class="owner-dialog-x" aria-label="إغلاق">×</button></div><div class="owner-dialog-content" id="ownerCategoryDialogContent"></div>';
 panel.append(sd,cd);
 if(serviceForm) $("ownerServiceDialogContent").append(serviceForm);
 const providerShortcut=document.createElement("button");providerShortcut.type="button";providerShortcut.className="owner-action owner-action-secondary owner-provider-shortcut";providerShortcut.textContent="＋ إضافة مزود خدمة / API";
 const providerSelect=$("adminServiceProvider");if(providerSelect){providerSelect.parentElement.append(providerShortcut);providerShortcut.addEventListener("click",()=>{sd.close();showAdminPanel("services");const providerCard=$("adminProviderForm")?.closest(".admin-card");if(providerCard){providerCard.scrollIntoView({behavior:"smooth",block:"start"});$("adminProviderType").value="api";$("adminProviderName").focus({preventScroll:true});}adminNotice("أضف اسم المزود ورابط HTTPS ومرجع سر API في إعدادات الخادم. لا تضع المفتاح السري داخل المتصفح.");});}
 if(categoryForm) $("ownerCategoryDialogContent").append(categoryForm);
 sd.querySelector(".owner-dialog-x").onclick=()=>sd.close();
 cd.querySelector(".owner-dialog-x").onclick=()=>cd.close();
 [sd,cd].forEach(d=>d.addEventListener("click",e=>{if(e.target===d)d.close()}));
 const roots=[
  {slug:"apple-services",icon:"",tone:"apple",description:"خدمات أجهزة Apple"},
  {slug:"tools-rental",icon:"▣",tone:"rental",description:"الأدوات والبرامج المتاحة للإيجار"},
  {slug:"software-hub",icon:"⌘",tone:"software",description:"تفعيل البرامج والبوكسات"},
  {slug:"other-services",icon:"✦",tone:"other",description:"باقي الخدمات المتاحة"}
 ];
 let current=null,crumbs=[]; const selectedCategories=new Set(),selectedServices=new Set();
 let renderQueued=false;
 function scheduleRender(){if(renderQueued)return;renderQueued=true;requestAnimationFrame(()=>{renderQueued=false;render()})}
 function bulkFeedback(text,isError=false){const el=$("ownerBulkFeedback");if(el){el.textContent=text;el.dataset.state=isError?"error":"success";el.hidden=!text}}
 function setBusy(button,busy,label){if(!button)return;if(busy){button.dataset.oldLabel=button.textContent;button.textContent=label;button.disabled=true}else{button.textContent=button.dataset.oldLabel||button.textContent;button.disabled=false;delete button.dataset.oldLabel}}
 function children(id){return (adminCategoryRows||[]).filter(c=>(c.parent_id||null)===(id||null)).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));}
 function categoryServices(id){return (adminServiceRows||[]).filter(s=>s.category_id===id);}
 function rootCategory(slug){return (adminCategoryRows||[]).find(c=>c.slug===slug&& !c.parent_id);}
 function countTree(id){const kids=children(id);return {categories:kids.length,services:categoryServices(id).length+kids.reduce((n,c)=>n+countTree(c.id).services,0)};}
 function fillCategoryForm(c,parentId){
  categoryForm.reset();$("adminCategoryId").value=c?.id||"";
  $("adminCategoryName").value=c?.name_ar||"";$("adminCategoryNameEn").value=c?.name_en||"";
  $("adminCategoryDescription").value=c?.description_ar||"";$("adminCategorySlug").value=c?.slug||"";
  $("adminCategorySort").value=c?.sort_order??10;$("adminCategoryActive").checked=c?!!c.is_active:true;
  populateAdminCategoryParentOptions(c?.id||null);
  $("adminCategoryParent").value=c?(c.parent_id||""):(parentId||"");
  cd.querySelector("h3").textContent=c?"تعديل القسم":"إضافة قسم جديد";
  cd.showModal();$("adminCategoryName").focus();
 }
 function fillServiceForm(s,parentId){
  resetAdminServiceForm();
  if(s){
   $("adminServiceId").value=s.id;$("adminServiceName").value=s.name_ar||"";
   $("adminServiceDescription").value=s.description_ar||"";
   $("adminServicePrice").value=s.price??"";$("adminServiceCurrency").value=s.currency||"EGP";
   $("adminServiceStatus").value=s.status||"draft";$("adminServiceCategory").value=s.category_id||"";
   $("adminServiceType").value=s.service_type||"diagnostics";
   const p=s.provider_id||"";const select=$("adminServiceProvider");
   if(p&&!Array.from(select.options).some(o=>o.value===p)){const item=adminProviderRows.find(x=>x.id===p);select.add(new Option((item?.name||"مزود مرتبط")+" · متوقف",p));}
   select.value=p;serviceForm.dataset.originalProviderId=p;
  }else if(parentId){$("adminServiceCategory").value=parentId;}
  $("adminServiceImage").value="";
  sd.querySelector("h3").textContent=s?"تعديل الخدمة":"إضافة خدمة جديدة";
  sd.showModal();$("adminServiceName").focus();
 }
 function renderStats(){
  const el=$("ownerCatalogStats");if(!el)return;
  const total=adminCategoryRows.length,services=adminServiceRows.length,active=adminServiceRows.filter(s=>s.status==="active").length,drafts=adminServiceRows.filter(s=>s.status==="draft").length;
  el.replaceChildren();
  [["إجمالي الأقسام",total],["إجمالي الخدمات",services],["خدمات متاحة",active],["مسودات",drafts]].forEach(([label,value])=>{const c=document.createElement("div");c.className="owner-mini-stat";const n=document.createElement("b");n.textContent=Number(value).toLocaleString("ar-EG");const t=document.createElement("span");t.textContent=label;c.append(n,t);el.append(c)});
  const count=$("ownerBulkCount");if(count)count.textContent="الأقسام المحددة: "+selectedCategories.size+" · الخدمات المحددة: "+selectedServices.size;
 }
 function selectionBox(set,id,kind){
  const label=document.createElement("label");label.className="owner-select-item";label.title=kind==="category"?"تحديد القسم":"تحديد الخدمة";
  const input=document.createElement("input");input.type="checkbox";input.checked=set.has(id);input.addEventListener("change",()=>{input.checked?set.add(id):set.delete(id);renderStats()});
  const span=document.createElement("span");span.textContent="تحديد";label.append(input,span);return label;
 }
 function setAllVisible(kind,checked){
  const rows=kind==="category"?(current?children(current):roots.map(r=>rootCategory(r.slug)).filter(Boolean)):(current?categoryServices(current):adminServiceRows);
  const set=kind==="category"?selectedCategories:selectedServices;
  rows.forEach(row=>checked?set.add(row.id):set.delete(row.id));render();
 }
 async function applyBulkCategories(){
  const button=$("ownerApplyCategories");const ids=[...selectedCategories];if(!ids.length){bulkFeedback("حدد قسمًا واحدًا على الأقل.",true);return}
  const active=$("ownerBulkCategoryState").value==="active";
  if(!confirm("سيتم "+(active?"إظهار":"إخفاء")+" "+ids.length+" قسم. هل تريد المتابعة؟"))return;
  setBusy(button,true,"جاري تحديث الأقسام...");bulkFeedback("بدأ تحديث "+ids.length+" قسم...");
  try{
   let done=0;for(const id of ids){const c=adminCategoryRows.find(x=>x.id===id);if(!c)continue;await adminCall("admin_save_category",{p_category_id:c.id,p_name_ar:c.name_ar,p_name_en:c.name_en||"",p_description_ar:c.description_ar||"",p_slug:c.slug,p_sort_order:c.sort_order??10,p_is_active:active,p_parent_id:c.parent_id||null});done++;bulkFeedback("تم تحديث "+done+" من "+ids.length+" قسم...");}
   selectedCategories.clear();await loadAdminCategories();await loadAdminServices();bulkFeedback("تم تحديث حالة "+done+" قسم بنجاح.");adminNotice("تم تحديث حالة الأقسام المحددة.");
  }catch(e){bulkFeedback("تعذر إكمال تحديث الأقسام: "+e.message,true);adminNotice("تعذر إكمال تحديث الأقسام: "+e.message,true)}finally{setBusy(button,false)}
 }
 async function applyBulkServices(){
  const button=$("ownerApplyServices");const ids=[...selectedServices];if(!ids.length){bulkFeedback("حدد خدمة واحدة على الأقل.",true);return}
  const status=$("ownerBulkServiceState").value;
  if(status==="active"){
   const safeTypes=new Set(["diagnostics","repair","account_recovery","network_eligibility","consultation"]);
   const blocked=ids.map(id=>adminServiceRows.find(x=>x.id===id)).filter(x=>x&&!safeTypes.has(x.service_type));
   if(blocked.length){bulkFeedback("لم يتم التفعيل: توجد خدمات من أنواع غير مسموح بتفعيلها جماعيًا. راجع أنواعها أولًا.",true);adminNotice("لم يتم تفعيل الخدمات المحددة: راجع أنواع الخدمات أولًا.",true);return;}
   if(!confirm("إتاحة الخدمات الآمنة المحددة للعملاء إذا كانت أقسامها ظاهرة. راجع المحتوى والأسعار قبل المتابعة. هل تريد الاستمرار؟"))return;
  }
  if(!confirm("سيتم تغيير حالة "+ids.length+" خدمة إلى («"+adminServiceStatusLabel(status)+"»). هل تريد المتابعة؟"))return;
  setBusy(button,true,"جاري تطبيق الحالة...");bulkFeedback("بدأ تحديث "+ids.length+" خدمة...");
  try{
   let done=0;for(const id of ids){const s=adminServiceRows.find(x=>x.id===id);if(!s)continue;await adminCall("admin_save_service",{p_service_id:s.id,p_name_ar:s.name_ar,p_description_ar:s.description_ar||"",p_price:s.price??null,p_currency:s.currency||"EGP",p_status:status,p_category_id:s.category_id||null});done++;bulkFeedback("تم تحديث "+done+" من "+ids.length+" خدمة...");}
   selectedServices.clear();await loadAdminServices();bulkFeedback("تم تحديث حالة "+done+" خدمة بنجاح.");adminNotice("تم تحديث حالة الخدمات المحددة.");
  }catch(e){bulkFeedback("تعذر إكمال تحديث الخدمات: "+e.message,true);adminNotice("تعذر إكمال تحديث الخدمات: "+e.message,true)}finally{setBusy(button,false)}
 }
 $("ownerSelectAllCategories").onclick=()=>setAllVisible("category",true);
 $("ownerClearCategories").onclick=()=>setAllVisible("category",false);
 $("ownerSelectAllServices").onclick=()=>setAllVisible("service",true);
 $("ownerClearServices").onclick=()=>setAllVisible("service",false);
 $("ownerApplyCategories").onclick=applyBulkCategories;
 $("ownerApplyServices").onclick=applyBulkServices;
 function render(){
  renderStats();
  const crumb=$("ownerCatalogBreadcrumb");crumb.replaceChildren();
  const back=document.createElement("button");back.type="button";back.className="owner-action owner-action-secondary owner-back-step";back.textContent="← رجوع خطوة";back.disabled=!crumbs.length;back.onclick=()=>{crumbs.pop();current=crumbs.length?crumbs[crumbs.length-1].id:null;render()};crumb.append(back);
  const home=document.createElement("button");home.type="button";home.textContent="الأقسام الرئيسية";home.onclick=()=>{current=null;crumbs=[];render()};crumb.append(home);
  crumbs.forEach((c,i)=>{const sep=document.createElement("span");sep.textContent="‹";const b=document.createElement("button");b.type="button";b.textContent=c.name_ar;b.onclick=()=>{current=c.id;crumbs=crumbs.slice(0,i+1);render()};crumb.append(sep,b)});
  const title=$("ownerCurrentHeading");title.replaceChildren();
  const grid=$("ownerCatalogGrid");grid.replaceChildren();
  const serviceArea=$("ownerCurrentServices");serviceArea.replaceChildren();
  if(!current){
   const h=document.createElement("div");h.className="owner-section-intro";const b=document.createElement("b");b.textContent="الأقسام الرئيسية في واجهة العميل";const p=document.createElement("p");p.textContent="الأقسام الأربعة الفعلية المرتبطة بكتالوج Unlocly. افتح أي قسم لإدارة محتواه.";h.append(b,p);title.append(h);
   roots.forEach((r,i)=>{const c=rootCategory(r.slug);if(!c)return;const count=countTree(c.id);const card=document.createElement("article");card.className="owner-root-card tone-"+r.tone;const top=document.createElement("div");top.className="owner-root-top";top.append(selectionBox(selectedCategories,c.id,"category"));const icon=document.createElement("div");icon.className="owner-root-icon";icon.textContent=r.icon;const tag=document.createElement("span");tag.textContent=c.is_active?"ظاهر للعملاء":"مخفي عن العملاء";top.append(icon,tag);const name=document.createElement("h3");name.textContent=c.name_ar;const desc=document.createElement("p");desc.textContent=r.description;const metrics=document.createElement("div");metrics.className="owner-root-metrics";metrics.textContent=count.categories+" أقسام فرعية  ·  "+count.services+" خدمة";const actions=document.createElement("div");actions.className="owner-root-actions";const open=document.createElement("button");open.type="button";open.className="owner-action owner-action-primary";open.textContent="فتح القسم ←";open.onclick=()=>{current=c.id;crumbs=[c];render()};const edit=document.createElement("button");edit.type="button";edit.className="owner-action owner-action-secondary";edit.textContent="تعديل";edit.onclick=()=>fillCategoryForm(c);actions.append(open,edit);card.append(top,name,desc,metrics,actions);grid.append(card)});
   return;
  }
  const c=adminCategoryRows.find(x=>x.id===current);if(!c){current=null;crumbs=[];render();return}
  const intro=document.createElement("div");intro.className="owner-level-title";const left=document.createElement("div");const h=document.createElement("h3");h.textContent=c.name_ar;const p=document.createElement("p");p.textContent=children(c.id).length+" قسم فرعي · "+categoryServices(c.id).length+" خدمة مباشرة";left.append(h,p);const actions=document.createElement("div");actions.className="owner-level-actions";const addSub=document.createElement("button");addSub.type="button";addSub.className="owner-action owner-action-secondary";addSub.textContent="＋ قسم فرعي";addSub.onclick=()=>fillCategoryForm(null,c.id);const addSvc=document.createElement("button");addSvc.type="button";addSvc.className="owner-action owner-action-primary";addSvc.textContent="＋ خدمة داخل القسم";addSvc.onclick=()=>fillServiceForm(null,c.id);const edit=document.createElement("button");edit.type="button";edit.className="owner-action owner-action-secondary";edit.textContent="تعديل القسم";edit.onclick=()=>fillCategoryForm(c);actions.append(addSub,addSvc,edit);intro.append(left,actions);title.append(intro);
  children(c.id).forEach(sub=>{const card=document.createElement("article");card.className="owner-subcategory-card";card.append(selectionBox(selectedCategories,sub.id,"category"));const icon=document.createElement("div");icon.className="owner-subcategory-icon";icon.textContent="▤";const content=document.createElement("div");content.className="owner-subcategory-content";const name=document.createElement("h4");name.textContent=sub.name_ar;const meta=document.createElement("p");meta.textContent=children(sub.id).length+" أقسام فرعية · "+categoryServices(sub.id).length+" خدمات";content.append(name,meta);const buttons=document.createElement("div");buttons.className="owner-subcategory-actions";const open=document.createElement("button");open.type="button";open.className="owner-action owner-action-primary";open.textContent="فتح";open.onclick=()=>{current=sub.id;crumbs.push(sub);render()};const edit=document.createElement("button");edit.type="button";edit.className="owner-action owner-action-secondary";edit.textContent="تعديل";edit.onclick=()=>fillCategoryForm(sub);buttons.append(open,edit);card.append(icon,content,buttons);grid.append(card)});
  const direct=categoryServices(c.id);
  if(direct.length){const head=document.createElement("div");head.className="owner-service-section-head";const h=document.createElement("h3");h.textContent="الخدمات داخل "+c.name_ar;const small=document.createElement("span");small.textContent=direct.length+" خدمة";head.append(h,small);serviceArea.append(head);
   const tableWrap=document.createElement("div");tableWrap.className="owner-service-cards";
   direct.forEach(s=>{const card=document.createElement("article");card.className="owner-service-card";card.append(selectionBox(selectedServices,s.id,"service"));const title=document.createElement("h4");title.textContent=s.name_ar;const price=document.createElement("b");price.textContent=s.price==null?"السعر غير محدد":new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(s.price))+" "+(s.currency||"EGP");const status=document.createElement("span");status.className="owner-service-status status-"+s.status;status.textContent=adminServiceStatusLabel(s.status);const path=document.createElement("small");path.textContent=adminCategoryPath(c);const edit=document.createElement("button");edit.type="button";edit.className="owner-action owner-action-secondary";edit.textContent="تعديل بيانات الخدمة";edit.onclick=()=>fillServiceForm(s,c.id);card.append(title,price,status,path,edit);tableWrap.append(card)});
   serviceArea.append(tableWrap);
  }
  if(!children(c.id).length&&!direct.length){const empty=document.createElement("div");empty.className="owner-catalog-empty";empty.textContent="القسم فارغ حاليًا. استخدم زر «قسم فرعي» أو «خدمة داخل القسم» للبدء.";serviceArea.append(empty)}
 }
 $("ownerAddCategory").onclick=()=>fillCategoryForm(null,null);
 $("ownerAddService").onclick=()=>fillServiceForm(null,null);
 const originalLoadCategories=loadAdminCategories;
 loadAdminCategories=async function(){await originalLoadCategories();scheduleRender()};
 const originalLoadServices=loadAdminServices;
 loadAdminServices=async function(){await originalLoadServices();scheduleRender()};
 const originalRefresh=refreshAdmin;
 refreshAdmin=async function(){await originalRefresh();scheduleRender()};
 document.addEventListener("unlocly:category-saved",()=>{cd.close();current=$("adminCategoryParent").value||null;crumbs=current?crumbs:[];render()});
 document.addEventListener("unlocly:service-saved",()=>{sd.close();render()});
 $("adminServiceClear")?.addEventListener("click",()=>{sd.close()});
 $("adminCategoryClear")?.addEventListener("click",()=>{cd.close()});
 render();
})();
