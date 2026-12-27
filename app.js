import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm";

const SUPABASE_URL = "https://ezhfzllmmahcuyyysgzh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5Uw_vDKlVG99fqT6WPmy1g_JTWEVVBO";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.supabaseClient = supabase;

const $ = (id) => document.getElementById(id);

const UNLOCLY_THEME_KEY="unlocly.theme.v1";
function applyUnloclyTheme(theme){
 const selected=theme==="light"?"light":"dark";
 document.documentElement.dataset.theme=selected;
 document.documentElement.style.colorScheme=selected;
 const button=$("themeToggle");
 if(button){button.textContent=selected==="dark"?"☀️":"🌙";button.title=selected==="dark"?"تفعيل الوضع الفاتح":"تفعيل الوضع الداكن";button.setAttribute("aria-label",button.title);button.setAttribute("aria-pressed",selected==="dark"?"true":"false");}
 try{localStorage.setItem(UNLOCLY_THEME_KEY,selected);}catch(_){}
}
let initialTheme="dark";
try{initialTheme=localStorage.getItem(UNLOCLY_THEME_KEY)==="light"?"light":"dark";}catch(_){}
applyUnloclyTheme(initialTheme);
$("themeToggle")?.addEventListener("click",()=>applyUnloclyTheme(document.documentElement.dataset.theme==="dark"?"light":"dark"));

// Render the catalog dialog at document level so ancestor animations/transforms
// cannot constrain its fixed backdrop or split the modal across the page.
const catalogModalPortal = $("adminCatalogModal");
if (catalogModalPortal && catalogModalPortal.parentElement !== document.body) document.body.append(catalogModalPortal);
// Category and service editors are real viewport dialogs, not inline cards.
// Portaling them avoids clipping, inherited grid widths and transformed ancestors.
["adminCategoryEditor","adminServiceEditor"].forEach(id=>{
 const editor=$(id);
 if(editor && editor.parentElement!==document.body) document.body.append(editor);
});
function openOwnerEditor(id){
 const editor=$(id);if(!editor)return;
 editor.hidden=false;document.body.classList.add("owner-editor-open");
}
function closeOwnerEditor(id){
 const editor=$(id);if(editor)editor.hidden=true;
 if($("adminCategoryEditor")?.hidden && $("adminServiceEditor")?.hidden)document.body.classList.remove("owner-editor-open");
}
const backdrop = $("authBackdrop");
const authForm = $("authForm");
const authMessage = $("authMessage");
let authMode = "login";
let currentUser = null;
let ownerLoginInProgress = false;
let ownerWorkspaceOpening = false;
let serviceCache = [];
let selectedOrderService = null;
let selectedOrderPayment = null;
let selectedRentalTool = null;
let quickCheckPending = null;
let customerMfaFactorId = null;

function message(text, type = "") {
  authMessage.textContent = text;
  authMessage.className = "auth-message" + (type ? " " + type : "");
}
function showAuthScreen(mode = "login") {
  document.querySelector(".auth-dialog")?.classList.remove("customer-workspace-open");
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
    pending_payment: "بانتظار الدفع",
    payment_verification: "مراجعة التحويل",
    paid: "تم الدفع",
    confirmed: "تم التأكيد",
    in_progress: "قيد التنفيذ",
    waiting_customer: "بانتظار ردك",
    completed: "مكتمل",
    rejected: "مرفوض",
    cancelled: "ملغي"
  })[status] || "قيد المراجعة";
}



async function loadOrderPaymentOptions(){
 const root=$("orderPaymentOptions"),detail=$("orderPaymentDetail");if(!root)return;
 root.replaceChildren();detail.hidden=true;selectedOrderPayment=null;
 const {data:methods,error}=await supabase.from("payment_methods").select("id,name,instructions,currency").eq("is_enabled",true).order("sort_order");
 if(error){root.textContent="تعذر تحميل وسائل الدفع.";return;}
 (methods||[]).forEach((method,index)=>{
  const label=document.createElement("label");label.className="order-payment-option";
  const radio=document.createElement("input");radio.type="radio";radio.name="orderPaymentChoice";radio.value=method.name;
  const copy=document.createElement("span"),title=document.createElement("b"),sub=document.createElement("small");
  title.textContent=method.name;sub.textContent="الدفع اليدوي · "+(method.currency||"");copy.append(title,sub);label.append(radio,copy);root.append(label);
  const option={type:"method",id:(method.name.toLowerCase().includes("insta")||method.name.includes("إنستا"))?"instapay":"vodafone_cash",name:method.name,currency:method.currency,instructions:method.instructions||""};
  radio.addEventListener("change",()=>{selectedOrderPayment=option;detail.textContent=option.instructions;detail.hidden=false;});
  if(index===0){radio.checked=true;selectedOrderPayment=option;detail.textContent=option.instructions;detail.hidden=false;}
 });
 if(!(methods||[]).length)root.textContent="وسائل الدفع غير متاحة حاليًا.";
}


function renderServiceRequestFields(service){
 const root=$("orderDynamicFields");if(!root)return;
 root.replaceChildren();
 const config=service.request_form_config||{mode:"diagnostics",fields:[]};
 const mode=config.mode||"diagnostics";
 const deviceStep=document.querySelector("#serviceOrderBackdrop .order-step.highlight");
 const brandField=$("orderBrand")?.closest(".order-field");
 const modelField=$("orderModel")?.closest(".order-field");
 const identifierField=$("orderIdentifier")?.closest(".order-field");
 const ownerConfirm=$("orderOwnerConfirm")?.closest(".check-row");
 const extraNotesField=$("orderNotes")?.closest(".order-field");
 const diagnostics=mode==="diagnostics";
 if(brandField)brandField.hidden=!diagnostics;
 if(modelField)modelField.hidden=!diagnostics;
 if(identifierField)identifierField.hidden=!diagnostics;
 if(ownerConfirm)ownerConfirm.hidden=!diagnostics;
 if(extraNotesField)extraNotesField.hidden=mode==="serial_code";
 const heading=document.createElement("div");heading.className="order-step-title";heading.textContent=mode==="rental"?"بيانات التأجير":mode==="manual"?"تفاصيل التنفيذ":mode==="account"?"بيانات استعادة الحساب":mode==="serial_code"?"بيانات الرقم التسلسلي واستلام الكود":mode==="mobile_number"?"بيانات رقم الموبايل":"بيانات الفحص";
 root.append(heading);
 if(mode==="serial_code"){const hint=document.createElement("p");hint.className="order-form-help";hint.textContent="أدخل الرقم التسلسلي بدقة. سيصل طلبك لفريق Unlocly، ويمكنك استلام الكود أو نتيجة الخدمة من تفاصيل طلبك بعد المراجعة.";root.append(hint);}
 (Array.isArray(config.fields)?config.fields:[]).forEach(field=>{
  if(!field||!field.key||!field.label)return;
  const wrap=document.createElement("div");wrap.className="order-field";
  const label=document.createElement("label");label.textContent=field.label+(field.required?" *":"");
  let input;
  if(field.type==="textarea"){input=document.createElement("textarea");input.rows=2;}
  else if(field.type==="select"){
   input=document.createElement("select");input.add(new Option("اختر "+field.label,""));
   const defaults=field.key==="rental_duration"?["ساعة","6 ساعات","12 ساعة","24 ساعة","أسبوع"]:field.key==="account_type"?["Apple ID","حساب آخر"]:["iPhone","iPad","Mac","أخرى"];
   defaults.forEach(v=>input.add(new Option(v,v)));
  }else{
   input=document.createElement("input");input.type=field.type==="number"?"number":field.type==="phone"?"tel":field.type==="url"?"url":"text";
  }
  if(field.key==="serial_number"){input.placeholder="اكتب الرقم التسلسلي (SN) كما يظهر على الجهاز";input.autocomplete="off";input.spellcheck=false;input.maxLength=120;}
  if(field.key==="phone_number"){input.placeholder="+20 10XXXXXXXX";input.autocomplete="tel";input.inputMode="tel";input.dir="ltr";}
  if(field.key==="image_url"){input.placeholder="https://example.com/image.jpg";input.dir="ltr";input.inputMode="url";}
  input.dataset.requestKey=field.key;input.dataset.requestLabel=field.label;
  input.required=!!field.required;input.maxLength=field.type==="textarea"?1200:180;
  label.htmlFor="request_"+field.key;input.id="request_"+field.key;
  wrap.append(label,input);root.append(wrap);
 });
}
function collectServiceRequestFields(){
 const root=$("orderDynamicFields"),values={};
 if(!root)return values;
 root.querySelectorAll("[data-request-key]").forEach(input=>{
  const value=String(input.value||"").trim();
  if(input.required&&!value)throw new Error("أكمل الحقل: "+input.dataset.requestLabel);
  if(value&&input.dataset.requestKey==="phone_number"&&!/^\+?[0-9][0-9\s().-]{6,19}$/.test(value))throw new Error("اكتب رقم الموبايل مع مفتاح البلد بصيغة صحيحة.");
  if(value&&input.dataset.requestKey==="image_url"){let parsed;try{parsed=new URL(value);}catch(_){throw new Error("رابط الصورة غير صحيح.");}if(parsed.protocol!=="https:")throw new Error("رابط الصورة يجب أن يبدأ بـ https://");}
  if(value)values[input.dataset.requestKey]=value;
 });
 return values;
}
function openServiceOrder(service) {
  selectedOrderService = service;
  window.__unloclySelectedServiceId = service.id;
  window.__unloclyBaseServicePrice = service.price == null ? "" : String(service.price);
  window.__unloclyCurrentUser = currentUser || null;
  const couponInput=document.getElementById("unloclyCouponCode");if(couponInput)couponInput.value="";
  const couponResult=document.getElementById("unloclyCouponResult");if(couponResult)couponResult.textContent="الكوبون متاح لحسابات العملاء المسجلة فقط.";
  $("serviceOrderTitle").textContent = service.name_ar || "تفاصيل الخدمة";
  if($("orderSelectedDeviceName"))$("orderSelectedDeviceName").textContent=service.name_ar||"الخدمة المحددة";
  if($("orderSelectedDevicePrice"))$("orderSelectedDevicePrice").textContent=service.price==null?"السعر بعد المراجعة":new Intl.NumberFormat("ar-EG").format(service.price)+" "+(service.currency||"EGP");
  $("orderServiceIcon").textContent = service.service_type === "diagnostics" ? "🔎" : service.service_type === "repair" ? "🛠️" : "📱";
  $("orderServicePrice").textContent = service.price == null ? "يحدد بعد مراجعة الطلب" : new Intl.NumberFormat("ar-EG").format(service.price) + " " + (service.currency || "EGP");
  const hours = service.estimated_hours ? "المدة التقديرية: " + service.estimated_hours + " ساعة" : "المدة تحدد بعد المراجعة";
  $("orderServiceTime").textContent = hours;
  $("orderSideTime").textContent = hours;
  $("orderModel").value = "";
  $("orderIdentifier").value = "";
  if($("orderFullImei"))$("orderFullImei").value="";
  if($("order3uToolsPhoto"))$("order3uToolsPhoto").value="";
  if($("orderDevicePhoto"))$("orderDevicePhoto").value="";
  renderServiceRequestFields(service);
  $("orderNotes").value = service.requirements || "";
  $("orderError").textContent = "";
  $("orderOwnerConfirm").checked = false;
  $("orderCustomerName").value = $("f_name").value || currentUser?.user_metadata?.display_name || "";
  $("orderCustomerPhone").value = $("f_phone").value || currentUser?.user_metadata?.phone || "";
  $("orderPayerPhone").value = $("orderCustomerPhone").value;
  $("orderPaymentAmount").value = service.price == null ? "" : String(service.price);
  $("orderPaymentProof").value = "";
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
$("serviceOrderClose")?.addEventListener("click", () => {quickCheckPending=null;closeServiceOrder();});
$("orderCancelBtn")?.addEventListener("click", () => {quickCheckPending=null;closeServiceOrder();});
$("serviceOrderBackdrop")?.addEventListener("click", (event) => {
  if (event.target === $("serviceOrderBackdrop")) closeServiceOrder();
});
$("orderContinueBtn")?.addEventListener("click",async()=>{
 if(!selectedOrderService)return;
 const brand=$("orderBrand").value,model=$("orderModel").value.trim(),name=$("orderCustomerName").value.trim(),contactPhone=$("orderCustomerPhone").value.trim();
 const payerPhone=$("orderPayerPhone").value.trim(),claimedAmount=Number($("orderPaymentAmount").value),proof=$("orderPaymentProof").files?.[0];
 const fullImei=($("orderFullImei")?.value||"").replace(/\s+/g,"").trim();
 const last4=fullImei.length===15?fullImei.slice(-4):$("orderIdentifier").value.trim();
 const reportPhoto=$("order3uToolsPhoto")?.files?.[0],devicePhoto=$("orderDevicePhoto")?.files?.[0];
 const isCheckSoldCase=/check\s*sold\s*case/i.test([selectedOrderService.name_ar,selectedOrderService.name_en,selectedOrderService.name].filter(Boolean).join(" "));
 const requestMode=selectedOrderService.request_form_config?.mode||"diagnostics";let requestFields={};
 try{requestFields=collectServiceRequestFields();}catch(e){$("orderError").textContent=e.message;return;}
 if(!name||!contactPhone||!payerPhone){$("orderError").textContent="أكمل الاسم ورقم التواصل ورقم الموبايل الذي حوّلت منه.";return;}
 if(!selectedOrderPayment){$("orderError").textContent="اختر فودافون كاش أو إنستا باي.";return;}
 if(!Number.isFinite(claimedAmount)||claimedAmount<=0){$("orderError").textContent="اكتب المبلغ الذي حوّلته.";return;}
 if(!proof){$("orderError").textContent="ارفع صورة أو ملف إثبات التحويل.";return;}
 if(proof.size>10*1024*1024){$("orderError").textContent="حجم الملف يجب ألا يتجاوز 10 ميجابايت.";return;}
 if(requestMode==="diagnostics"&&(!brand||!model)){$("orderError").textContent="أكمل نوع الجهاز والموديل.";return;}
 if(fullImei&&!/^\d{15}$/.test(fullImei)){$("orderError").textContent="رقم IMEI يجب أن يتكون من 15 رقمًا.";return;}
 if(isCheckSoldCase&&!/^\d{15}$/.test(fullImei)){$("orderError").textContent="أدخل رقم IMEI صحيحًا مكوّنًا من 15 رقمًا.";return;}
 if(isCheckSoldCase&&!$("orderNotes").value.trim()){$("orderError").textContent="أدخل بيانات Check Sold Case المطلوبة.";return;}
 if(isCheckSoldCase&&(!reportPhoto||!devicePhoto)){$("orderError").textContent="ارفع تقرير 3uTools وصورة الجهاز لإكمال طلب Check Sold Case.";return;}
 for(const file of [reportPhoto,devicePhoto]){if(file&&(file.size>5*1024*1024||!/^image\/(jpeg|png|webp)$/.test(file.type))){$("orderError").textContent="صور الجهاز يجب أن تكون JPG أو PNG أو WEBP وبحد أقصى 5 ميجابايت للصورة.";return;}}
 if(last4&&!/^\d{4}$/.test(last4)){$("orderError").textContent="اكتب آخر أربعة أرقام فقط أو اترك الحقل فارغًا.";return;}
 if(requestMode==="diagnostics"&&!$("orderOwnerConfirm").checked){$("orderError").textContent="يرجى تأكيد ملكية الجهاز أو التفويض.";return;}
 if(!Number(selectedOrderService.price)||Number(selectedOrderService.price)<=0){$("orderError").textContent="سعر الخدمة غير محدد. تواصل مع الدعم قبل التحويل.";return;}
 const button=$("orderContinueBtn");button.disabled=true;let orderStage="رفع إثبات الدفع";button.textContent="جاري رفع إثبات الدفع...";$("orderError").textContent="";
 try{
  const ext=(proof.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg",folder=currentUser?.id||"guest";
  const proofPath="manual-payments/"+folder+"/"+crypto.randomUUID()+"."+ext;
  const {error:uploadError}=await supabase.storage.from("manual-payment-proofs").upload(proofPath,proof,{contentType:proof.type||"application/octet-stream",upsert:false});
  if(uploadError)throw uploadError;
  orderStage="إنشاء الطلب";button.textContent="جاري إنشاء الطلب...";
  const attachmentPaths=[];
  for(const [file,label] of [[reportPhoto,"3uTools"],[devicePhoto,"صورة الجهاز"]]){
   if(!file)continue;
   orderStage="رفع "+label;button.textContent="جاري رفع "+label+"...";
   const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
   const path="manual-payments/"+(currentUser?.id||"guest")+"/device-attachments/"+crypto.randomUUID()+"."+ext;
   const {error:attachmentError}=await supabase.storage.from("manual-payment-proofs").upload(path,file,{contentType:file.type,upsert:false});
   if(attachmentError)throw attachmentError;
   attachmentPaths.push(label+": "+path);
  }
  orderStage="إنشاء الطلب";button.textContent="جاري إنشاء الطلب...";
  const notes="اسم العميل: "+name+"\nرقم التواصل: "+contactPhone+"\nطريقة الطلب: "+requestMode+"\nIMEI: "+(fullImei||"غير مقدم")+"\nبيانات النموذج: "+JSON.stringify(requestFields)+"\nمرفقات الجهاز: "+attachmentPaths.join(" | ")+"\nتفاصيل إضافية: "+$("orderNotes").value.trim();
  let orderId,orderNumber,guest=false,guestToken=null;
  if(currentUser){
   const couponCode=document.getElementById("unloclyCouponCode")?.value.trim()||"";
   const orderArgs={p_service_id:selectedOrderService.id,p_device_brand:brand||null,p_device_model:requestMode==="serial_code"?(requestFields.device_model||model||"طلب رقم تسلسلي"):(model||"طلب خدمة"),p_identifier_last4:last4||null,p_customer_notes:notes.slice(0,1900)};
   const {data,error}=couponCode?await supabase.rpc("create_customer_order_with_coupon",{...orderArgs,p_coupon_code:couponCode}):await supabase.rpc("create_customer_order",orderArgs);
   if(error)throw error;orderId=data;
   const lookup=await supabase.from("orders").select("order_number").eq("id",orderId).maybeSingle();orderNumber=lookup.data?.order_number||String(orderId).slice(0,8).toUpperCase();
  }else{
   if(document.getElementById("unloclyCouponCode")?.value.trim())throw new Error("استخدام الكوبونات يتطلب تسجيل الدخول إلى حساب العميل.");
   const {data,error}=await supabase.rpc("create_guest_order",{p_service_id:selectedOrderService.id,p_device_brand:brand||null,p_device_model:requestMode==="serial_code"?(requestFields.device_model||model||"طلب رقم تسلسلي"):(model||"طلب خدمة"),p_payer_phone:payerPhone,p_payment_method:selectedOrderPayment.id,p_identifier_last4:last4||null,p_customer_notes:notes.slice(0,1900)});
   if(error)throw error;orderId=data.order_id;orderNumber=data.order_number;guest=true;guestToken=data.tracking_token;
  }
  orderStage="تسجيل إثبات الدفع";button.textContent="جاري تسجيل إثبات الدفع...";
  const {error:paymentError}=await supabase.rpc("create_manual_payment_request",{p_order_id:guest?null:orderId,p_guest_order_id:guest?orderId:null,p_payer_phone:payerPhone,p_payment_method:selectedOrderPayment.id,p_claimed_amount:claimedAmount,p_proof_path:proofPath,p_guest_tracking_token:guestToken});
  if(paymentError)throw paymentError;
  closeServiceOrder();$("orderResult").hidden=false;$("orderResult").style.display="block";
  $("orderResult").replaceChildren();
  const resultText=document.createElement("p");resultText.textContent="تم استلام طلبك رقم "+orderNumber+" وإثبات التحويل. الدفع بانتظار المراجعة اليدوية. بعد التأكيد سيُعتمد المبلغ المطلوب للطلب، وأي زيادة أو مبلغ جزئي يُضاف إلى رصيد رقم الموبايل الذي حوّلت منه."+(guestToken?"\nرمز متابعة الطلب: "+guestToken:"");
  const wa=document.createElement("a");wa.href="https://wa.me/201018945038?text="+encodeURIComponent("مرحبًا، أرسلت طلب رقم "+orderNumber+" على Unlocly. وسيلة الدفع: "+selectedOrderPayment.name+". رقم الموبايل الذي حوّلت منه: "+payerPhone+". المبلغ الذي حوّلته: "+claimedAmount+" جنيه. سأرفق صورة الإيصال هنا.");wa.target="_blank";wa.rel="noopener noreferrer";wa.className="btn";wa.textContent="إرسال تفاصيل التحويل عبر واتساب";
  $("orderResult").append(resultText,wa);
  const completedQuickCheck=quickCheckPending;
  if(currentUser)await showAccount("orders");
  if(completedQuickCheck){
   const {data:quickRows,error:quickError}=await supabase.rpc("create_quick_check_items",{p_order_id:guest?null:orderId,p_guest_order_id:guest?orderId:null,p_tracking_token:guest?guestToken:null,p_identifier_type:completedQuickCheck.type,p_identifiers:completedQuickCheck.values});
   if(quickError)console.error("individual quick-check rows were not saved",quickError);
   else $("quickCheckMessage").textContent="تم إنشاء "+quickRows+" سجل فحص مستقل. ستظهر نتيجة كل رقم منفصلة بعد المراجعة اليدوية.";
   quickCheckPending=null;if(currentUser)await loadQuickCheckHistory();
  }
 }catch(error){$("orderError").textContent="تعذر إكمال الطلب أثناء "+orderStage+": "+(error.message||"حاول مرة أخرى.");}
 finally{button.disabled=false;button.textContent="إرسال الطلب وإثبات الدفع";}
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
 const labels={
  "apple-services":["خدمات Apple","","تشخيص وصيانة ودعم أجهزة Apple"],
  "tools-rental":["أدوات إيجار","🧰","الأقسام والأدوات المتاحة للإيجار"],
  "software-hub":["تفعيل البوكسات وبرامج السوفت وير","⚡","تفعيلات البرامج والبوكسات وخدمات الدعم المرخصة"],
  "other-services":["باقي الخدمات","▦","الصيانة والفحوصات والشبكات وباقي الخدمات"]
 };
 // Build the top level from the database tree, not a hard-coded slug allowlist.
 // This keeps newly added or renamed root categories visible automatically.
 const roots=catalogCategories.filter(c=>!c.parent_id)
  .sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
 roots.forEach(category=>{
  const meta=labels[category.slug]||[category.name_ar||"قسم الخدمات","▦",category.description_ar||""];
  const tile=document.createElement("button");tile.type="button";tile.className="category-tile";
  tile.dataset.brand=brandForCategory(category);
  const cover=category.image_path?document.createElement("img"):null;if(cover){cover.className="category-cover";cover.loading="lazy";cover.alt=category.name_ar||"صورة القسم";cover.src=supabase.storage.from("service-media").getPublicUrl(category.image_path).data.publicUrl;tile.append(cover);}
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
  if(tool.image_path){const cover=document.createElement("img");cover.className="category-cover";cover.loading="lazy";cover.alt=tool.name_ar||"صورة القسم";cover.src=supabase.storage.from("service-media").getPublicUrl(tool.image_path).data.publicUrl;card.append(cover);}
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
 $("rentalPayerPhone").value="";$("rentalPaidAmount").value=String(price);$("rentalPaymentProof").value="";
 $("rentalPaymentMessage").textContent="";
 $("rentalRequestMessage").textContent="";
 $("rentalCreatedSummary").replaceChildren();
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
 const method=$("rentalPaymentMethod").value,phone=$("rentalPayerPhone").value.trim(),proof=$("rentalPaymentProof").files?.[0],paid=Number($("rentalPaidAmount").value);
 if(!method){$("rentalPaymentMessage").textContent="اختر وسيلة الدفع أولًا.";return;}
 if(!/^\+?[0-9 ()-]{8,20}$/.test(phone)){$("rentalPaymentMessage").textContent="اكتب رقم الموبايل الذي حوّلت منه بشكل صحيح.";return;}
 if(!paid||paid<=0){$("rentalPaymentMessage").textContent="اكتب المبلغ الذي حوّلته.";return;}
 if(!proof){$("rentalPaymentMessage").textContent="ارفع صورة إيصال التحويل أولًا.";return;}
 if(proof.size>10*1024*1024){$("rentalPaymentMessage").textContent="حجم الملف يجب ألا يتجاوز 10 ميجابايت.";return;}
 $("rentalConfirmMethod").textContent=$("rentalPaymentMethod").selectedOptions[0].textContent;$("rentalReviewAmount").textContent=rentalFormatPrice(paid);$("rentalConfirmService").textContent=selectedRentalRequest.serviceName;$("rentalConfirmPhone").textContent=phone;setRentalStep(3);
});
$("rentalConfirmBack")?.addEventListener("click",()=>setRentalStep(2));
$("rentalRequestDone")?.addEventListener("click",closeRentalRequest);
$("rentalConfirmOrder")?.addEventListener("click",async()=>{
 const button=$("rentalConfirmOrder");button.disabled=true;button.textContent="جاري إرسال الطلب وإثبات الدفع...";$("rentalRequestMessage").textContent="";
 try{
  const proof=$("rentalPaymentProof").files?.[0],folder=currentUser?.id||"guest",ext=(proof?.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
  if(!proof)throw new Error("ارفع صورة إيصال التحويل.");
  const proofPath="manual-payments/"+folder+"/"+crypto.randomUUID()+"."+ext;
  const {error:uploadError}=await supabase.storage.from("manual-payment-proofs").upload(proofPath,proof,{contentType:proof.type||"application/octet-stream",upsert:false});if(uploadError)throw uploadError;
  const {data,error}=await supabase.rpc("create_guest_order",{p_service_id:selectedRentalRequest.serviceId,p_device_brand:selectedRentalRequest.tool,p_device_model:selectedRentalRequest.serviceName,p_payer_phone:$("rentalPayerPhone").value.trim(),p_payment_method:$("rentalPaymentMethod").value,p_identifier_last4:null,p_customer_notes:"طلب خدمة إيجار. تم إرفاق إثبات التحويل للمراجعة اليدوية."});if(error)throw error;
  const {error:paymentError}=await supabase.rpc("create_manual_payment_request",{p_order_id:null,p_guest_order_id:data.order_id,p_payer_phone:$("rentalPayerPhone").value.trim(),p_payment_method:$("rentalPaymentMethod").value,p_claimed_amount:Number($("rentalPaidAmount").value),p_proof_path:proofPath,p_guest_tracking_token:data.tracking_token});if(paymentError)throw paymentError;
  $("rentalCreatedNumber").textContent=String(data.order_number);$("rentalCreatedPhone").textContent=$("rentalPayerPhone").value.trim();$("rentalCreatedToken").textContent=data.tracking_token;
  $("rentalCreatedSummary").textContent="تم إرسال طلب الإيجار رقم "+data.order_number+" وإثبات التحويل. الدفع بانتظار المراجعة اليدوية، وبعد التأكيد سيُعتمد المبلغ المطلوب وأي زيادة أو مبلغ جزئي سيُضاف إلى رصيد رقم الهاتف المحوّل منه.";
  const rentalWa=document.createElement("a");rentalWa.href="https://wa.me/201018945038?text="+encodeURIComponent("مرحبًا، طلب إيجار رقم "+data.order_number+" على Unlocly. وسيلة الدفع: "+$("rentalPaymentMethod").value+". رقم الموبايل الذي حوّلت منه: "+$("rentalPayerPhone").value.trim()+". المبلغ: "+$("rentalPaidAmount").value+" جنيه. سأرفق صورة الإيصال هنا.");rentalWa.target="_blank";rentalWa.rel="noopener noreferrer";rentalWa.className="btn";rentalWa.textContent="إرسال تفاصيل التحويل عبر واتساب";$("rentalCreatedSummary").append(rentalWa);setRentalStep(4);
 }catch(error){$("rentalRequestMessage").textContent="تعذر إكمال الطلب: "+(error.message||"خطأ غير معروف");}
 finally{button.disabled=false;button.textContent="تأكيد وإنشاء الطلب";}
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
   if(child.image_path){const cover=document.createElement("img");cover.className="category-cover";cover.loading="lazy";cover.alt=child.name_ar||"صورة القسم";cover.src=supabase.storage.from("service-media").getPublicUrl(child.image_path).data.publicUrl;tile.append(cover);}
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
  const favorite=document.createElement("button");favorite.type="button";favorite.className="btn btn-ghost";favorite.textContent="☆ إضافة للمفضلة";favorite.addEventListener("click",async()=>{if(!currentUser){openAuth("login");return;}const {error}=await supabase.from("customer_favorites").upsert({user_id:currentUser.id,service_id:service.id},{onConflict:"user_id,service_id"});favorite.textContent=error?"تعذر الحفظ":"★ تمت الإضافة";if(!error)await loadCustomerFavorites();});
  card.append(icon,title,price,note,state,favorite,button);grid.append(card);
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
  const categoryPromise=withTimeout(supabase.from("service_categories").select("id,parent_id,name_ar,name_en,slug,description_ar,sort_order,image_path").eq("is_active",true).is("archived_at",null).order("sort_order"),"الأقسام");
  const servicePromise=withTimeout(supabase.from("services").select("id,category_id,name_ar,description_ar,price,currency,estimated_hours,requirements,service_type,request_form_config,image_path,status,archived_at").is("archived_at",null).order("name_ar"),"الخدمات");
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
  quickCheckServices();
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

async function loadCustomerNotifications(){
 const root=$("myNotifications");if(!root||!currentUser)return;
 root.textContent="جاري تحميل الإشعارات...";
 const [{data,error},{data:prefsRow}]=await Promise.all([
  supabase.from("notifications").select("id,title,body,created_at,read_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(30),
  supabase.from("customer_preferences").select("notification_preferences").eq("user_id",currentUser.id).maybeSingle()
 ]);
 root.replaceChildren();
 if(error){root.textContent="تعذر تحميل الإشعارات.";return;}
 if(!data?.length){root.textContent="لا توجد إشعارات جديدة.";return;}
 const prefs=prefsRow?.notification_preferences||{orders:true,support:true,wallet:true,security:true};
 const visible=data.filter(item=>{
  const text=(item.title+" "+item.body).toLowerCase();
  if(/أمان|دخول|جلسة|تحقق|حماية|security|login/i.test(text))return prefs.security!==false;
  if(/رصيد|محفظة|تحويل|إيداع|سحب|wallet|deposit/i.test(text))return prefs.wallet!==false;
  if(/دعم|تذكرة|رد فني|support|ticket/i.test(text))return prefs.support!==false;
  return prefs.orders!==false;
 });
 if(!visible.length){root.textContent="لا توجد إشعارات ضمن الأنواع التي فعّلتها.";return;}
 visible.forEach(item=>{
  const row=document.createElement("article");row.className="my-order";
  const title=document.createElement("b");title.textContent=item.title;
  const body=document.createElement("p");body.textContent=item.body;body.style.margin="5px 0";
  const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString("ar-EG");
  row.append(title,body,date);root.append(row);
 });
}
async function loadCustomerPreferences(){
 if(!currentUser)return;
 const msg=$("customerPreferencesMessage");if(msg)msg.textContent="جاري تحميل الإعدادات...";
 let {data,error}=await supabase.from("customer_preferences").select("*").eq("user_id",currentUser.id).maybeSingle();
 if(error){if(msg)msg.textContent="تعذر تحميل الإعدادات.";return;}
 if(!data){
  const created=await supabase.from("customer_preferences").upsert({user_id:currentUser.id,full_name:currentUser.user_metadata?.display_name||"",preferred_currency:"EGP",notification_preferences:{orders:true,support:true,wallet:true,security:true}},{onConflict:"user_id"}).select("*").maybeSingle();
  data=created.data;if(created.error){if(msg)msg.textContent="تعذر إنشاء إعدادات الحساب.";return;}
 }
 $("customerFullName").value=data.full_name||currentUser.user_metadata?.display_name||"";
 $("customerPreferredCurrency").value=data.preferred_currency||"EGP";
 $("customerWhatsApp").value=data.whatsapp||"";
 $("customerFacebook").value=data.facebook_url||"";
 $("customerTelegram").value=data.telegram_username||"";
 const prefs=data.notification_preferences||{};
 $("notifyOrders").checked=prefs.orders!==false;$("notifySupport").checked=prefs.support!==false;$("notifyWallet").checked=prefs.wallet!==false;$("notifySecurity").checked=prefs.security!==false;
 if(msg)msg.textContent="";
}
$("customerPreferencesForm")?.addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser)return;
 const button=event.currentTarget.querySelector('button[type="submit"]'),msg=$("customerPreferencesMessage");button.disabled=true;if(msg)msg.textContent="جاري الحفظ...";
 try{
  const fullName=$("customerFullName").value.trim();
  const payload={user_id:currentUser.id,full_name:fullName,preferred_currency:$("customerPreferredCurrency").value,whatsapp:$("customerWhatsApp").value.trim(),facebook_url:$("customerFacebook").value.trim(),telegram_username:$("customerTelegram").value.trim().replace(/^@/,""),notification_preferences:{orders:$("notifyOrders").checked,support:$("notifySupport").checked,wallet:$("notifyWallet").checked,security:$("notifySecurity").checked},updated_at:new Date().toISOString()};
  const {error}=await supabase.from("customer_preferences").upsert(payload,{onConflict:"user_id"});if(error)throw error;
  if(fullName){const updated=await supabase.auth.updateUser({data:{display_name:fullName}});if(updated.error)throw updated.error;$("accountName").textContent=fullName;}
  if(msg)msg.textContent="تم حفظ إعدادات الحساب.";
 }catch(error){if(msg)msg.textContent="تعذر الحفظ: "+(error.message||error);}
 finally{button.disabled=false;}
});
async function loadCustomerQuickChecks(){
 const root=$("customerQuickChecks");if(!root||!currentUser)return;root.textContent="جاري تحميل الفحوصات...";
 const {data,error}=await supabase.from("quick_check_items").select("id,identifier_type,identifier_value,status,result_text,created_at,services(name_ar)").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(100);
 root.replaceChildren();if(error){root.textContent="تعذر تحميل الفحوصات.";return;}if(!data?.length){root.textContent="لا توجد فحوصات حتى الآن.";return;}
 const labels={pending_manual:"بانتظار المراجعة",processing:"قيد الفحص",needs_info:"مطلوب بيانات إضافية",completed:"مكتمل",rejected:"مرفوض"};
 data.forEach(item=>{const card=document.createElement("article");card.className="my-order";const b=document.createElement("b");b.textContent=item.identifier_type.toUpperCase()+" · "+item.identifier_value;const meta=document.createElement("small");meta.textContent=(item.services?.name_ar||"فحص")+" · "+(labels[item.status]||item.status);card.append(b,meta);if(item.result_text){const p=document.createElement("p");p.textContent=item.result_text;card.append(p);}root.append(card);});
}
async function loadCustomerSupportTickets(){
 const root=$("customerSupportTickets");if(!root||!currentUser)return;root.textContent="جاري تحميل التذاكر...";
 const {data,error}=await supabase.from("support_tickets").select("id,subject,category,status,created_at,updated_at").eq("customer_id",currentUser.id).order("updated_at",{ascending:false}).limit(50);
 root.replaceChildren();if(error){root.textContent="تعذر تحميل تذاكر الدعم: "+error.message;return;}if(!data?.length){root.textContent="لا توجد تذاكر دعم حتى الآن.";return;}
 data.forEach(ticket=>{
  const card=document.createElement("article");card.className="my-order";const title=document.createElement("b");title.textContent=ticket.subject;const meta=document.createElement("small");meta.textContent=({order:"طلب خدمة",payment:"الدفع والمحفظة",technical:"مشكلة تقنية",account:"الحساب",other:"أخرى"})[ticket.category]+" · "+({open:"مفتوحة",in_progress:"قيد المعالجة",waiting_customer:"بانتظارك",resolved:"تم الحل",closed:"مغلقة"})[ticket.status]+" · "+new Date(ticket.created_at).toLocaleDateString("ar-EG");
  const messages=document.createElement("div");messages.className="ticket-thread";messages.textContent="جاري تحميل المحادثة...";
  const reply=document.createElement("textarea");reply.rows=2;reply.maxLength=5000;reply.placeholder="اكتب ردًا أو أضف معلومة...";
  const send=document.createElement("button");send.type="button";send.className="btn btn-ghost";send.textContent="إرسال رسالة";send.addEventListener("click",async()=>{if(!reply.value.trim())return;send.disabled=true;const {error}=await supabase.from("support_ticket_messages").insert({ticket_id:ticket.id,sender_id:currentUser.id,sender_role:"customer",message:reply.value.trim()});if(error){messages.textContent="تعذر إرسال الرسالة: "+error.message;send.disabled=false;return;}reply.value="";await renderTicketMessages(ticket.id,messages);send.disabled=false;});
  void renderTicketMessages(ticket.id,messages);card.append(title,meta,messages,reply,send);root.append(card);
 });
}
async function renderTicketMessages(ticketId,root){
 const {data,error}=await supabase.from("support_ticket_messages").select("id,sender_role,message,created_at").eq("ticket_id",ticketId).order("created_at");
 root.replaceChildren();if(error){root.textContent="تعذر تحميل المحادثة.";return;}if(!data?.length){root.textContent="لا توجد رسائل.";return;}
 data.forEach(m=>{const line=document.createElement("p");line.className="ticket-message "+(m.sender_role==="staff"?"from-staff":"from-customer");line.textContent=(m.sender_role==="staff"?"دعم Unlocly: ":"أنت: ")+m.message;root.append(line);});
}
$("customerSupportForm")?.addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser){openAuth("login");return;}
 const form=event.currentTarget,button=form.querySelector('button[type="submit"]'),msg=$("customerSupportMessage");button.disabled=true;msg.textContent="جاري إرسال التذكرة...";
 try{const {data,error}=await supabase.rpc("create_support_ticket",{p_subject:$("supportSubject").value.trim(),p_category:$("supportCategory").value,p_message:$("supportMessage").value.trim()});if(error)throw error;form.reset();msg.textContent="تم إنشاء تذكرة الدعم. يمكنك متابعة الرد هنا.";await loadCustomerSupportTickets();}
 catch(e){msg.textContent="تعذر إنشاء التذكرة: "+e.message;}finally{button.disabled=false;}
});
function showCustomerTab(name){
 const valid=["orders","wallet","settings","security","favorites","checks","support"];
 if(!valid.includes(name))name="orders";
 document.querySelectorAll("[data-customer-tab]").forEach(b=>{
  const active=b.dataset.customerTab===name;
  b.classList.toggle("active",active);
  b.setAttribute("aria-selected",active?"true":"false");
 });
 $("myOrders").previousElementSibling.hidden=name!=="orders";$("myOrders").hidden=name!=="orders";
 $("myNotifications").previousElementSibling.hidden=name!=="orders";$("myNotifications").hidden=name!=="orders";
 $("myWallet").closest(".account-wallet").hidden=name!=="wallet";
 $("customerSettingsPanel").hidden=name!=="settings";
 $("customerSecurityPanel").hidden=name!=="security";
 $("customerFavoritesPanel").hidden=name!=="favorites";
 $("customerQuickChecksPanel").hidden=name!=="checks";
 $("customerSupportPanel").hidden=name!=="support";
 if(name==="wallet")void loadCustomerWallet();
 if(name==="settings")void loadCustomerPreferences();
 if(name==="security")void loadCustomerMfa();
 if(name==="favorites")void loadCustomerFavorites();
 if(name==="checks")void loadCustomerQuickChecks();
 if(name==="support")void loadCustomerSupportTickets();
}
document.querySelectorAll("[data-customer-tab]").forEach(b=>b.addEventListener("click",()=>showCustomerTab(b.dataset.customerTab)));
async function loadCustomerMfa(){
 const status=$("customerMfaStatus"),remove=$("customerMfaRemoveBtn");if(!currentUser||!status)return;
 status.textContent="جاري فحص حالة التحقق بخطوتين...";
 try{
  const {data,error}=await supabase.auth.mfa.listFactors();if(error)throw error;
  const verified=(data?.totp||[]).filter(f=>f.status==="verified");
  customerMfaFactorId=verified[0]?.id||null;
  status.textContent=customerMfaFactorId?"التحقق بخطوتين مفعّل عبر تطبيق المصادقة.":"لم يتم تفعيل التحقق بخطوتين بعد.";
  $("customerMfaEnrollBtn").hidden=!!customerMfaFactorId;remove.hidden=!customerMfaFactorId;
 }catch(error){status.textContent="تعذر قراءة حالة الأمان: "+(error.message||error);}
}
$("customerMfaEnrollBtn")?.addEventListener("click",async()=>{
 const button=$("customerMfaEnrollBtn"),msg=$("customerMfaMessage");button.disabled=true;
 try{
  const {data,error}=await supabase.auth.mfa.enroll({factorType:"totp",friendlyName:"Unlocly Authenticator"});if(error)throw error;
  customerMfaFactorId=data.id;$("customerMfaQr").src=data.totp.qr_code;$("customerMfaSecret").textContent="المفتاح الاحتياطي: "+data.totp.secret;$("customerMfaSetup").hidden=false;
  if(msg)msg.textContent="امسح رمز QR بتطبيق المصادقة ثم أدخل الرمز المكوّن من 6 أرقام.";
 }catch(error){if(msg)msg.textContent="تعذر بدء الإعداد: "+(error.message||error);}
 finally{button.disabled=false;}
});
$("customerMfaVerifyBtn")?.addEventListener("click",async()=>{
 const code=$("customerMfaCode").value.trim(),msg=$("customerMfaMessage"),button=$("customerMfaVerifyBtn");
 if(!/^\d{6}$/.test(code)){msg.textContent="أدخل رمزًا صحيحًا من 6 أرقام.";return;}
 button.disabled=true;
 try{
  const challenge=await supabase.auth.mfa.challenge({factorId:customerMfaFactorId});if(challenge.error)throw challenge.error;
  const verified=await supabase.auth.mfa.verify({factorId:customerMfaFactorId,challengeId:challenge.data.id,code});if(verified.error)throw verified.error;
  $("customerMfaSetup").hidden=true;$("customerMfaCode").value="";msg.textContent="تم تفعيل التحقق بخطوتين بنجاح.";await loadCustomerMfa();
 }catch(error){msg.textContent="لم يتم قبول الرمز: "+(error.message||error);}
 finally{button.disabled=false;}
});
$("customerMfaRemoveBtn")?.addEventListener("click",async()=>{
 if(!customerMfaFactorId||!confirm("هل تريد إلغاء التحقق بخطوتين لهذا الحساب؟"))return;
 const msg=$("customerMfaMessage"),button=$("customerMfaRemoveBtn");button.disabled=true;
 try{const {error}=await supabase.auth.mfa.unenroll({factorId:customerMfaFactorId});if(error)throw error;customerMfaFactorId=null;msg.textContent="تم إلغاء ربط تطبيق المصادقة.";await loadCustomerMfa();}
 catch(error){msg.textContent="تعذر إلغاء الربط: "+(error.message||error);}
 finally{button.disabled=false;}
});
function quickCheckServices(){
 const select=$("quickCheckService");if(!select)return;
 const rows=serviceCache.filter(s=>s.status==="active"&&Number(s.price)>0&&s.service_type==="diagnostics");
 select.replaceChildren(new Option("اختر خدمة فحص",""));
 rows.forEach(s=>select.add(new Option(s.name_ar+" — "+s.price+" "+s.currency,s.id)));
 if(!rows.length)select.add(new Option("لا توجد خدمات فحص مفعّلة حاليًا",""));
}
$("guestTrackBtn")?.addEventListener("click",async()=>{
 const button=$("guestTrackBtn"),root=$("guestTrackResult"),orderNumber=Number($("guestTrackNumber").value),token=$("guestTrackToken").value.trim();
 if(!Number.isSafeInteger(orderNumber)||orderNumber<1||token.length!==48){root.textContent="أدخل رقم طلب صحيحًا ورمز متابعة مكوّنًا من 48 حرفًا.";return;}
 button.disabled=true;root.textContent="جاري التحقق من بيانات الطلب...";
 try{
  const {data,error}=await supabase.rpc("get_guest_order_status",{p_order_number:orderNumber,p_tracking_token:token});if(error)throw error;
  const statusNames={pending:"بانتظار المراجعة",pending_payment:"بانتظار الدفع",payment_verification:"مراجعة التحويل",paid:"تم الدفع",confirmed:"تم التأكيد",in_progress:"قيد التنفيذ",waiting_customer:"بانتظار ردك",completed:"مكتمل",rejected:"مرفوض",cancelled:"ملغي"};
  const paymentNames={unpaid:"غير مدفوع",pending:"قيد مراجعة الدفع",pending_review:"قيد مراجعة الدفع",confirmed:"تم التأكيد",paid:"تم الدفع",partial:"دفعة جزئية",rejected:"مرفوض"};
  const summary=document.createElement("p");summary.textContent="طلب #"+data.order_number+" · "+data.service_name+" · الحالة: "+(statusNames[data.status]||data.status)+" · الدفع: "+(paymentNames[data.payment_status]||data.payment_status);
  const {data:checks,error:checksError}=await supabase.rpc("get_guest_quick_check_items",{p_order_number:orderNumber,p_tracking_token:token});
  root.replaceChildren(summary);
  if(!checksError&&checks?.length){const heading=document.createElement("h4");heading.textContent="نتائج الفحص لكل رقم";root.append(heading);checks.forEach(item=>{const line=document.createElement("article");line.className="quick-check-entry";const b=document.createElement("b");b.textContent=item.identifier_type.toUpperCase()+" · "+item.identifier_value;const state=document.createElement("small");state.textContent=({pending_manual:"بانتظار المراجعة",processing:"قيد الفحص",needs_info:"مطلوب بيانات إضافية",completed:"مكتمل",rejected:"مرفوض"})[item.status]||item.status;line.append(b,state);if(item.result_text){const result=document.createElement("p");result.textContent=item.result_text;line.append(result);}root.append(line);});}
 }catch(e){root.textContent="لم نتمكن من العثور على الطلب. تأكد من رقم الطلب ورمز المتابعة.";}
 finally{button.disabled=false;}
});
async function loadQuickCheckHistory(){
 const root=$("quickCheckHistory");if(!root)return;
 if(!currentUser){root.textContent="سجّل الدخول لعرض سجل الفحوصات المحفوظ.";return;}
 const {data,error}=await supabase.from("quick_check_items").select("id,identifier_type,identifier_value,status,result_text,created_at,services(name_ar)").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(50);
 root.replaceChildren();if(error){root.textContent="تعذر تحميل السجل: "+error.message;return;}if(!data?.length){root.textContent="لا توجد فحوصات سابقة.";return;}
 const labels={pending_manual:"بانتظار المراجعة اليدوية",processing:"قيد الفحص",needs_info:"مطلوب بيانات إضافية",completed:"اكتمل الفحص",rejected:"تعذر تنفيذ الفحص"};
 data.forEach(item=>{const row=document.createElement("article");row.className="quick-check-entry";const title=document.createElement("b");title.textContent=(item.identifier_type==="imei"?"IMEI: ":"Serial: ")+item.identifier_value;const meta=document.createElement("small");meta.textContent=(item.services?.name_ar||"خدمة فحص")+" · "+(labels[item.status]||item.status)+" · "+new Date(item.created_at).toLocaleDateString("ar-EG");row.append(title,meta);if(item.result_text){const result=document.createElement("p");result.textContent=item.result_text;row.append(result);}root.append(row);});
}
async function loadCustomerFavorites(){
 const root=$("customerFavoritesList"),quick=$("quickCheckFavorites");if(!currentUser){if(root)root.textContent="سجّل الدخول لحفظ المفضلة.";if(quick)quick.textContent="سجّل الدخول لحفظ خدماتك المفضلة.";return;}
 const {data,error}=await supabase.from("customer_favorites").select("service_id,services(id,name_ar,price,currency)").eq("user_id",currentUser.id).order("created_at",{ascending:false});
 const targets=[root,quick].filter(Boolean);targets.forEach(el=>el.replaceChildren());
 if(error){targets.forEach(el=>el.textContent="تعذر تحميل المفضلة.");return;}
 if(!data?.length){targets.forEach(el=>el.textContent="لم تضف خدمات للمفضلة بعد.");return;}
 data.forEach(item=>{
  const service=item.services;if(!service)return;
  targets.forEach(el=>{
   const row=document.createElement("div");row.className="customer-favorite-row";
   const name=document.createElement("span");name.textContent=service.name_ar+" · "+(service.price??"السعر عند الطلب")+" "+(service.currency||"");
   const actions=document.createElement("span");
   const open=document.createElement("button");open.type="button";open.className="btn btn-ghost";open.textContent="طلب";open.addEventListener("click",()=>{const full=serviceCache.find(s=>s.id===service.id);if(full)openServiceOrder(full);else $("quickCheckMessage").textContent="الخدمة لم تعد متاحة في الكتالوج.";});
   const remove=document.createElement("button");remove.type="button";remove.className="btn btn-ghost";remove.textContent="إزالة";remove.addEventListener("click",async()=>{const {error}=await supabase.from("customer_favorites").delete().eq("user_id",currentUser.id).eq("service_id",service.id);if(error){adminNotice?.("تعذر إزالة المفضلة.",true);return;}await loadCustomerFavorites();});
   actions.append(open,remove);row.append(name,actions);el.append(row);
  });
 });
}
$("quickCheckFavoriteBtn")?.addEventListener("click",async()=>{
 const serviceId=$("quickCheckService").value;if(!currentUser){openAuth("login");return;}if(!serviceId){$("quickCheckMessage").textContent="اختر خدمة فحص أولًا.";return;}
 const {error}=await supabase.from("customer_favorites").upsert({user_id:currentUser.id,service_id:serviceId},{onConflict:"user_id,service_id"});
 $("quickCheckMessage").textContent=error?"تعذر حفظ الخدمة في المفضلة.":"تمت إضافة الخدمة إلى المفضلة.";await loadCustomerFavorites();
});
$("quickCheckSubmitBtn")?.addEventListener("click",()=>{
 const service=serviceCache.find(s=>s.id===$("quickCheckService").value),type=$("quickCheckType").value;
 const values=(window.UnloclyBatchStudio?.getValues?.()||$("quickCheckIdentifiers").value.split(/[\r\n,;\t]+/).map(v=>v.trim()).filter(Boolean));
 if(!service){$("quickCheckMessage").textContent="اختر خدمة فحص متاحة من القائمة.";return;}
 if(!values.length||values.length>25||values.some(v=>v.length<4||v.length>120)){ $("quickCheckMessage").textContent="أدخل رقمًا واحدًا على الأقل، وبحد أقصى 25 رقمًا، بطول من 4 إلى 120 حرفًا لكل رقم.";return;}
 quickCheckPending={type,values,serviceId:service.id};
 openServiceOrder(service);
 const current=$("orderNotes").value.trim();
 $("orderNotes").value=(current?current+"\n\n":"")+"طلب فحص سريع "+(type==="imei"?"IMEI":"Serial")+" ("+values.length+" رقم):\n"+values.join("\n");
 if(service.request_form_config?.mode==="diagnostics"){
  $("orderBrand").value="iPhone";$("orderModel").value="فحص سريع IMEI / Serial";$("orderOwnerConfirm").checked=true;
 }
 $("quickCheckMessage").textContent="أكمل بيانات الطلب والدفع لإرسال الفحص. لن تظهر نتيجة فورية قبل ربط مزود الفحص.";
});
async function repeatOrderFromHistory(order,button){
 if(!currentUser||!order?.service_id)return;
 button.disabled=true;button.textContent="جاري تجهيز الخدمة...";
 try{
  let service=serviceCache.find(item=>item.id===order.service_id&&item.status==="active"&&!item.archived_at);
  if(!service){
   const {data,error}=await supabase.from("services")
    .select("id,category_id,name_ar,description_ar,price,currency,estimated_hours,requirements,service_type,request_form_config,status,archived_at")
    .eq("id",order.service_id).eq("status","active").is("archived_at",null).maybeSingle();
   if(error)throw error;
   service=data;
  }
  if(!service)throw new Error("الخدمة لم تعد متاحة. افتح الكتالوج لاختيار بديل مناسب.");
  quickCheckPending=null;
  openServiceOrder(service);
  if(order.device_brand)$("orderBrand").value=order.device_brand;
  if(order.device_model)$("orderModel").value=order.device_model;
  if(order.device_identifier_last4)$("orderIdentifier").value=order.device_identifier_last4;
  $("orderNotes").value="إعادة طلب للخدمة السابقة رقم #"+order.order_number+". راجع التفاصيل الحالية قبل الإرسال.";
  $("orderError").textContent="راجع السعر والبيانات الحالية قبل إرسال الطلب الجديد.";
 }catch(error){
  const note=document.createElement("small");note.className="ux-muted";note.textContent=error.message||"تعذر تجهيز إعادة الطلب.";
  button.parentElement?.append(note);
 }finally{button.disabled=false;button.textContent="إعادة طلب الخدمة";}
}

async function showAccount(target="orders") {
  openAuth("login");
  document.querySelector(".auth-dialog")?.classList.add("customer-workspace-open");
  $("authForm").hidden = true;
  $("accountPanel").hidden = false;
  showCustomerTab(target);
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
  const [{data,error},{data:guestData,error:guestError}]=await Promise.all([
    supabase.from("orders").select("id,order_number,service_id,service_name_snapshot,device_brand,device_model,device_identifier_last4,customer_notes,status,payment_status,created_at").eq("customer_id",currentUser.id).order("created_at",{ascending:false}).limit(30),
    supabase.from("guest_orders").select("id,order_number,service_id,service_name_snapshot,device_brand,device_model,device_identifier_last4,customer_notes,status,payment_status,created_at").eq("customer_id",currentUser.id).order("created_at",{ascending:false}).limit(30)
  ]);
  const responseResult=await supabase.rpc("get_my_order_responses");
  const responseByOrder=new Map((responseResult.data||[]).map(item=>[item.order_id,item]));
  const combined=[...(data||[]).map(o=>({...o,_guest:false})),...(guestData||[]).map(o=>({...o,_guest:true}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,30);
  orders.replaceChildren();
  if(error||guestError){orders.textContent="تعذر تحميل الطلبات. أعد المحاولة.";return;}
  if(!combined.length){orders.textContent="لا توجد طلبات حتى الآن.";return;}
  combined.forEach((order) => {
    const row = document.createElement("div");
    row.className = "my-order";
    const title = document.createElement("b");
    title.textContent = "طلب #" + order.order_number + " · " + order.service_name_snapshot;
    const detail = document.createElement("small");
    detail.textContent = (order.device_model || "جهاز غير محدد") + " · " + statusLabel(order.status) + " · الدفع: " + (order.payment_status==="paid"||order.payment_status==="confirmed"?"تم التأكيد":order.payment_status==="partial"?"دفعة جزئية":order.payment_status==="pending_review"||order.payment_status==="pending"?"قيد المراجعة":order.payment_status==="rejected"||order.payment_status==="failed"?"مرفوض":"غير مدفوع") + " · " + new Date(order.created_at).toLocaleDateString("ar-EG");
    row.append(title, detail);
    if(!order._guest){
      const timelineButton=document.createElement("button");timelineButton.type="button";timelineButton.className="btn btn-ghost";timelineButton.textContent="سجل الطلب";
      timelineButton.addEventListener("click",async()=>{let box=row.querySelector(".order-timeline-inline");if(box){box.remove();return;}box=document.createElement("div");box.className="order-timeline-inline";box.textContent="تحميل سجل الطلب...";row.append(box);try{const {data,error}=await supabase.rpc("customer_order_timeline",{p_order_id:order.id});if(error)throw error;box.replaceChildren();(data||[]).forEach(ev=>{const item=document.createElement("p");item.textContent=new Date(ev.created_at).toLocaleString("ar-EG")+" · "+(ev.new_status||ev.event_type)+(ev.note?" · "+ev.note:"");box.append(item);});if(!data?.length)box.textContent="لا توجد أحداث مسجلة لهذا الطلب بعد.";}catch(e){box.textContent="تعذر تحميل السجل: "+e.message;}});row.append(timelineButton);
      const disputeButton=document.createElement("button");disputeButton.type="button";disputeButton.className="btn btn-ghost";disputeButton.textContent="فتح اعتراض";
      disputeButton.addEventListener("click",()=>{if(row.querySelector(".order-dispute-inline"))return;const form=document.createElement("form");form.className="order-dispute-inline admin-form";const subject=document.createElement("input");subject.required=true;subject.maxLength=160;subject.placeholder="عنوان الاعتراض";const details=document.createElement("textarea");details.required=true;details.minLength=10;details.maxLength=3000;details.placeholder="اشرح المشكلة المتعلقة بالطلب";const submit=document.createElement("button");submit.type="submit";submit.className="btn";submit.textContent="إرسال الاعتراض";const feedback=document.createElement("small");form.append(subject,details,submit,feedback);form.addEventListener("submit",async ev=>{ev.preventDefault();submit.disabled=true;try{const {error}=await supabase.rpc("customer_create_order_dispute",{p_order_id:order.id,p_subject:subject.value,p_details:details.value});if(error)throw error;feedback.textContent="تم تسجيل الاعتراض.";disputeButton.disabled=true;}catch(err){feedback.textContent=err.message;submit.disabled=false;}});row.append(form);});row.append(disputeButton);
    }
    if(order.service_id){
      const repeat=document.createElement("button");repeat.type="button";repeat.className="btn btn-ghost";repeat.textContent="إعادة طلب الخدمة";
      repeat.addEventListener("click",()=>void repeatOrderFromHistory(order,repeat));
      row.append(repeat);
    }
    if(!order._guest && order.status==="completed"){
      const reviewButton=document.createElement("button");reviewButton.type="button";reviewButton.className="btn btn-ghost";reviewButton.textContent="تقييم الخدمة";
      reviewButton.addEventListener("click",()=>{
        if(row.querySelector(".order-review-inline"))return;
        const form=document.createElement("form");form.className="order-review-inline admin-form";form.style.marginTop="10px";
        const rating=document.createElement("select");[5,4,3,2,1].forEach(v=>rating.add(new Option(v+" نجوم",String(v))));
        const comment=document.createElement("textarea");comment.maxLength=1000;comment.placeholder="اكتب تعليقك (اختياري)";
        const submit=document.createElement("button");submit.type="submit";submit.className="btn";submit.textContent="إرسال التقييم";
        const feedback=document.createElement("small");feedback.setAttribute("role","status");form.append(rating,comment,submit,feedback);
        form.addEventListener("submit",async ev=>{ev.preventDefault();submit.disabled=true;try{const {error:reviewError}=await supabase.rpc("customer_submit_order_review",{p_order_id:order.id,p_rating:Number(rating.value),p_comment:comment.value||null});if(reviewError)throw reviewError;feedback.textContent="تم إرسال التقييم للمراجعة.";reviewButton.disabled=true;reviewButton.textContent="تم إرسال التقييم";}catch(err){feedback.textContent="تعذر إرسال التقييم: "+err.message;submit.disabled=false;}});
        row.append(form);
      });row.append(reviewButton);
    }
    const response=responseByOrder.get(order.id);
    if(response){
      const responseBox=document.createElement("section");responseBox.className="customer-order-response";
      const responseTitle=document.createElement("strong");responseTitle.textContent="وصل رد الخدمة";
      const code=document.createElement("pre");code.textContent=response.response_code||"";
      const copy=document.createElement("button");copy.type="button";copy.className="btn btn-ghost customer-order-response-copy";copy.textContent="نسخ الكود";
      copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(response.response_code||"");copy.textContent="تم النسخ ✓";}catch{copy.textContent="حدد الكود وانسخه يدويًا";}});
      responseBox.append(responseTitle,code,copy);
      if(response.response_message){const note=document.createElement("p");note.textContent=response.response_message;responseBox.append(note);}
      if(response.responded_at){const date=document.createElement("small");date.textContent="تاريخ الرد: "+new Date(response.responded_at).toLocaleString("ar-EG");responseBox.append(date);}
      row.append(responseBox);
    }
    orders.append(row);
  });
  await Promise.all([loadCustomerWallet(),loadCustomerNotifications(),loadCustomerPreferences(),loadQuickCheckHistory(),loadCustomerFavorites()]);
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
  const visitor=$("visitorPortal");if(visitor)visitor.hidden=!!currentUser;
  if(currentUser) refreshHomeDashboard();
}
supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  updateAuthButton();
  if (currentUser && isOwnerWorkspaceRoute()) {
    if (!ownerLoginInProgress) queueMicrotask(() => { closeAuth(); void openOwnerWorkspace(); });
    return;
  }
  if (currentUser && backdrop.classList.contains("open")) {
    queueMicrotask(() => showAccount());
  }
});
// Do not block module startup on a network getUser() call.
// Supabase emits INITIAL_SESSION through onAuthStateChange after its local session
// initialization; this keeps the login form handlers available immediately.


$("ownerLoginForm")?.addEventListener("submit",async(event)=>{
 event.preventDefault();
 const email=$("ownerLoginEmail")?.value.trim().toLowerCase()||"";
 const password=$("ownerLoginPassword")?.value||"";
 const button=$("ownerLoginSubmit"),feedback=$("ownerLoginMessage");
 if(!email||!password||!button||!feedback)return;
 if(button.disabled)return;
 ownerLoginInProgress=true;
 button.disabled=true;button.setAttribute("aria-busy","true");button.textContent="جارٍ التحقق من المالك...";
 feedback.className="owner-auth-feedback";feedback.textContent="جاري التحقق من بيانات الدخول وصلاحية المالك من قاعدة البيانات...";
 try{
  const {data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error)throw error;
  if(!data?.user||!data?.session)throw new Error("لم يتم إنشاء جلسة دخول صالحة.");
  currentUser=data.user;
  const {error:ownerError}=await supabase.rpc("owner_security_get_sessions");
  if(ownerError)throw new Error("هذا الحساب لا يملك صلاحية المالك أو تعذر التحقق منها.");
  await supabase.rpc("owner_security_record_event",{p_action:"owner_login_success",p_metadata:{device:ownerDeviceLabel(navigator.userAgent),user_agent:navigator.userAgent,route:location.hash}});
  updateAuthButton();
  feedback.className="owner-auth-feedback success";feedback.textContent="تم التحقق من حساب المالك. جاري فتح مركز الإدارة...";
  ownerLoginInProgress=false;
  await openOwnerWorkspace();
 }catch(error){
  if(currentUser){try{await supabase.auth.signOut({scope:"local"});}catch(_){}}
  currentUser=null;updateAuthButton();
  feedback.className="owner-auth-feedback error";
  feedback.textContent=error.message||"تعذر تسجيل الدخول إلى بوابة المالك.";
  ownerLoginInProgress=false;
 }finally{
  button.disabled=false;button.removeAttribute("aria-busy");button.textContent="تسجيل دخول آمن ←";
 }
});

authForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("authEmail")?.value.trim().toLowerCase() || "";
  const password = $("authPassword")?.value || "";
  const submit = $("authSubmitBtn");
  if (!email || !password || !submit) {
    message("اكتب البريد الإلكتروني وكلمة المرور أولًا.", "error");
    return;
  }
  if (submit.disabled) return;

  submit.disabled = true;
  submit.setAttribute("aria-busy", "true");
  message("جاري الاتصال بخادم تسجيل الدخول...");
  submit.textContent = "جارٍ التحقق...";
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data?.user || !data?.session) {
      throw new Error("لم يرجع خادم الدخول جلسة صالحة. حاول مرة أخرى.");
    }
    currentUser = data.user;
    updateAuthButton();
    message("تم تسجيل الدخول بنجاح. جاري تحميل حسابك...", "success");
    // The SIGNED_IN auth-state listener opens the account panel once.
  } catch (error) {
    const code = String(error?.code || "").toLowerCase();
    const raw = String(error?.message || "");
    const friendlyByCode = {
      invalid_credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      email_not_confirmed: "يجب تأكيد البريد الإلكتروني أولًا من رسالة التأكيد.",
      request_timeout: "استغرق الاتصال وقتًا أطول من المعتاد. تحقق من الإنترنت وحاول مرة أخرى.",
      over_request_rate_limit: "محاولات الدخول كثيرة حاليًا. انتظر قليلًا ثم حاول مرة أخرى.",
      user_banned: "هذا الحساب غير متاح لتسجيل الدخول حاليًا."
    };
    const friendly = friendlyByCode[code]
      || (/invalid login credentials/i.test(raw) ? "البريد الإلكتروني أو كلمة المرور غير صحيحة."
      : /email not confirmed/i.test(raw) ? "يجب تأكيد البريد الإلكتروني أولًا من رسالة التأكيد."
      : /network|fetch|timeout/i.test(raw) ? "تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى."
      : (raw || "تعذر تسجيل الدخول. حاول مرة أخرى."));
    console.warn("Unlocly sign-in failed", { code: code || "unknown", status: error?.status || null, name: error?.name || null });
    message(friendly, "error");
  } finally {
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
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
  const notes = "اسم العميل: " + customerName + "\
" +
    "رقم التواصل: " + customerPhone + "\
" +
    "نوع الجهاز: " + $("f_device").value + "\
";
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
function renderDepositMethods(methods, { autoSelectAvailableCurrency = false } = {}) {
  const currencySelect = $("depositCurrency");
  const methodSelect = $("depositMethod");
  const instructions = $("depositInstructions");
  if (!currencySelect || !methodSelect) return;

  const enabledMethods = (Array.isArray(methods) ? methods : []).filter(method =>
    method && method.is_enabled !== false && method.name && method.currency
  );
  const availableCurrencies = [...new Set(enabledMethods.map(method => String(method.currency).trim().toUpperCase()))];
  const currentCurrency = String(currencySelect.value || "").trim().toUpperCase();

  if (autoSelectAvailableCurrency && availableCurrencies.length && !availableCurrencies.includes(currentCurrency)) {
    currencySelect.value = availableCurrencies[0];
  }

  methodSelect.replaceChildren(new Option("اختر وسيلة الدفع", ""));
  const selectedCurrency = String(currencySelect.value || "").trim().toUpperCase();
  const matchingMethods = enabledMethods.filter(method =>
    String(method.currency).trim().toUpperCase() === selectedCurrency
  );

  matchingMethods.forEach(method => methodSelect.add(new Option(method.name, method.name)));
  methodSelect.dataset.methods = JSON.stringify(enabledMethods);

  if (instructions) {
    instructions.textContent = matchingMethods.length
      ? "اختر وسيلة الدفع لعرض تعليمات التحويل."
      : availableCurrencies.length
        ? "لا توجد وسيلة دفع مفعّلة للعملة المختارة. تم ضبط العملة المتاحة تلقائيًا عند تحميل الحساب؛ اختر عملة مدعومة."
        : "لا توجد وسائل دفع مفعّلة حاليًا. يرجى التواصل مع الدعم قبل إرسال أي تحويل.";
  }
}

async function loadCustomerWallet() {
  if (!currentUser) return;
  const wallet = $("myWallet");
  if (!wallet) return;

  const [accountsResult, methodsResult, depositsResult, transactionsResult] = await Promise.all([
    supabase.from("wallet_accounts").select("currency,balance").eq("customer_id", currentUser.id),
    supabase.from("payment_methods").select("id,name,instructions,currency,is_enabled").eq("is_enabled", true).order("sort_order"),
    supabase.from("deposit_requests").select("id,amount,currency,payment_method,status,created_at").eq("customer_id", currentUser.id).order("created_at", {ascending:false}).limit(20),
    supabase.from("wallet_transactions").select("transaction_type,amount,currency,description,created_at").eq("customer_id", currentUser.id).order("created_at", {ascending:false}).limit(30)
  ]);

  wallet.replaceChildren();
  if (accountsResult.error) {
    wallet.textContent = "تعذر تحميل رصيد المحفظة.";
  } else if (!accountsResult.data?.length) {
    wallet.textContent = "لا يوجد رصيد مسجل حاليًا.";
  } else {
    accountsResult.data.forEach(account => {
      const row = document.createElement("div");
      row.className = "my-order";
      row.textContent = new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(account.balance) + " " + account.currency;
      wallet.append(row);
    });
  }

  const transactionList = $("myWalletTransactions");
  if (transactionList) {
    transactionList.replaceChildren();
    if (transactionsResult.error) {
      transactionList.textContent = "تعذر تحميل سجل حركات المحفظة.";
    } else if (!transactionsResult.data?.length) {
      transactionList.textContent = "لا توجد حركات مالية مسجلة حتى الآن.";
    } else {
      transactionsResult.data.forEach(tx => {
        const row = document.createElement("div");
        row.className = "my-order";
        const title = document.createElement("b");
        title.textContent = ({deposit:"إيداع",withdrawal:"سحب",order_debit:"خصم مقابل طلب",refund:"استرداد",adjustment:"تسوية"})[tx.transaction_type] || "حركة محفظة";
        const detail = document.createElement("small");
        detail.textContent = new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(tx.amount) + " " + tx.currency + " · " + new Date(tx.created_at).toLocaleString("ar-EG") + (tx.description ? " · " + tx.description : "");
        row.append(title, detail);
        transactionList.append(row);
      });
    }
  }

  const methodSelect = $("depositMethod");
  if (methodSelect) {
    if (methodsResult.error) {
      methodSelect.replaceChildren(new Option("تعذر تحميل وسائل الدفع", ""));
      methodSelect.disabled = true;
      $("depositInstructions").textContent = "تعذر تحميل وسائل الدفع. حدّث الصفحة أو تواصل مع الدعم.";
    } else {
      methodSelect.disabled = false;
      renderDepositMethods(methodsResult.data || [], {autoSelectAvailableCurrency:true});
    }
  }

  const depositList = $("myDeposits");
  if (depositList) {
    depositList.replaceChildren();
    if (depositsResult.error) {
      depositList.textContent = "تعذر تحميل سجل الإيداعات.";
    } else if (!depositsResult.data?.length) {
      depositList.textContent = "لا توجد طلبات إيداع حتى الآن.";
    } else {
      depositsResult.data.forEach(deposit => {
        const row = document.createElement("div");
        row.className = "my-order";
        row.textContent = deposit.amount + " " + deposit.currency + " · " + deposit.payment_method + " · " + (deposit.status === "pending" ? "قيد المراجعة" : deposit.status === "approved" ? "مقبول" : "مرفوض");
        depositList.append(row);
      });
    }
  }
}

$("depositCurrency")?.addEventListener("change", () => {
  const methods = JSON.parse($("depositMethod")?.dataset.methods || "[]");
  renderDepositMethods(methods);
});
$("depositMethod")?.addEventListener("change", () => {
  const methods = JSON.parse($("depositMethod").dataset.methods || "[]");
  const method = methods.find(item => item.name === $("depositMethod").value);
  $("depositInstructions").textContent = method?.instructions || "لا توجد تعليمات إضافية لهذه الوسيلة.";
});
$("depositForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) { message("سجّل الدخول أولًا لإرسال طلب الإيداع.", "error"); return; }

  const form = $("depositForm");
  const submitButton = form.querySelector('button[type="submit"],button:not([type])');
  const amount = Number($("depositAmount").value);
  const currency = String($("depositCurrency").value || "").trim().toUpperCase();
  const method = $("depositMethod").value;
  const file = $("depositProof").files?.[0];
  const methods = JSON.parse($("depositMethod").dataset.methods || "[]");
  const selectedMethod = methods.find(item => item.name === method && String(item.currency).trim().toUpperCase() === currency);

  if (!Number.isFinite(amount) || amount <= 0 || !selectedMethod || !file) {
    message("أكمل مبلغ الإيداع واختر وسيلة دفع متاحة لنفس العملة وارفع إثبات الدفع.", "error");
    return;
  }
  if (file.size > 10 * 1024 * 1024) { message("حجم الملف أكبر من 10 ميجابايت.", "error"); return; }
  if (!["image/png","image/jpeg","image/webp","application/pdf"].includes(file.type)) {
    message("نوع الملف غير مدعوم. ارفع PNG أو JPG أو WEBP أو PDF.", "error");
    return;
  }

  const extension = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g,"");
  if (!extension) { message("تعذر تحديد امتداد ملف الإثبات.", "error"); return; }
  const path = currentUser.id + "/" + crypto.randomUUID() + "." + extension;
  if (submitButton) { submitButton.disabled = true; submitButton.textContent = "جاري إرسال طلب الإيداع..."; }
  try {
    const { error: uploadError } = await supabase.storage.from("deposit-proofs").upload(path,file,{contentType:file.type,upsert:false});
    if (uploadError) throw uploadError;
    const { error } = await supabase.rpc("create_deposit_request", {
      p_amount:amount,p_currency:currency,p_payment_method:method,p_proof_path:path
    });
    if (error) throw error;
    message("تم إرسال طلب الإيداع للمراجعة. لن يُضاف الرصيد إلا بعد التحقق.", "success");
    form.reset();
    await loadCustomerWallet();
  } catch (error) {
    message("تعذر إرسال طلب الإيداع: " + (error.message || "خطأ غير معروف"), "error");
  } finally {
    if (submitButton) { submitButton.disabled = false; submitButton.textContent = "إرسال طلب الإيداع"; }
  }
});

/* Owner workspace */
const adminTitles = {overview:"نظرة عامة",orders:"إدارة الطلبات",quickchecks:"مركز الفحوصات اليدوية",support:"تذاكر الدعم",services:"الأقسام والخدمات وواجهات API",finance:"المالية والأرباح والإيداعات",staff:"الموظفون والصلاحيات",security:"مركز الأمان",customers:"العملاء",technicians:"مساحة الفنيين",loyalty:"برنامج الولاء",passports:"سجلات التأجير والتفعيل"};
function adminNotice(text, error=false) {
  const el=$("adminNotice"); if(!el) return;
  el.textContent=text; el.style.borderColor=error?"#b34b3f":"var(--border)";
}
const ADMIN_WORKSPACE_STATE_KEY="unlocly.owner.workspace.v1";
function readAdminWorkspaceState(){try{return JSON.parse(sessionStorage.getItem(ADMIN_WORKSPACE_STATE_KEY)||"{}");}catch(_){return {};}}
function saveAdminWorkspaceState(patch={}){try{sessionStorage.setItem(ADMIN_WORKSPACE_STATE_KEY,JSON.stringify({...readAdminWorkspaceState(),...patch,updatedAt:Date.now()}));}catch(_){}}
function showAdminPanel(name) {
  document.querySelectorAll(".admin-panel").forEach(p=>p.classList.toggle("active",p.id==="admin-"+name));
  document.querySelectorAll(".admin-nav[data-panel]").forEach(b=>b.classList.toggle("active",b.dataset.panel===name));
  $("adminPanelTitle").textContent=adminTitles[name]||"لوحة الإدارة";
  saveAdminWorkspaceState({panel:name});
}
document.querySelectorAll(".admin-nav[data-panel]").forEach(b=>b.addEventListener("click",()=>{showAdminPanel(b.dataset.panel);if(b.dataset.panel==="finance"){void loadAdminDeposits();void loadAdminManualPayments();void loadAdminProfitSummary();}if(b.dataset.panel==="security")void loadOwnerSecurityCenter();if(b.dataset.panel==="quickchecks")void loadAdminQuickChecks();if(b.dataset.panel==="support")void loadAdminSupportTickets();if(b.dataset.panel==="loyalty")void loadAdminLoyaltySettings();if(b.dataset.panel==="passports")void loadAdminPassports();if(b.dataset.panel==="technicians")void loadTechnicianWorkspace();}));
if (!window.__unloclyDepositRefreshTimer) {
 window.__unloclyDepositRefreshTimer = window.setInterval(() => {
  const ownerVisible = $("view-owner") && $("view-owner").style.display !== "none";
  const financeVisible = $("admin-finance")?.classList.contains("active");
  if (ownerVisible && financeVisible && document.visibilityState === "visible") void loadAdminDeposits();
 }, 30000);
}
async function adminCall(fn,args={}) {
  const {data,error}=await supabase.rpc(fn,args);
  if(error) throw error;
  return data;
}
function ownerDeviceLabel(userAgent){
 const ua=String(userAgent||"");
 if(/iPhone|iPad|iPod/i.test(ua))return "Apple · iPhone / iPad";
 if(/Android/i.test(ua))return "Android device";
 if(/Windows/i.test(ua))return "Windows computer";
 if(/Macintosh|Mac OS/i.test(ua))return "Mac computer";
 if(/Linux/i.test(ua))return "Linux computer";
 return ua?"جهاز / متصفح غير محدد":"بيانات الجهاز غير متاحة";
}
async function loadOwnerSecurityCenter(){
 const sessionsRoot=$("ownerSecuritySessions"),eventsRoot=$("ownerSecurityEvents");
 if(!sessionsRoot||!eventsRoot)return;
 sessionsRoot.textContent="جاري تحميل الجلسات...";
 eventsRoot.textContent="جاري تحميل سجل الأمان...";
 try{
  const [sessions,events]=await Promise.all([
   adminCall("owner_security_get_sessions"),
   adminCall("owner_security_get_events",{p_limit:50})
  ]);
  sessionsRoot.replaceChildren();
  if(!sessions?.length)sessionsRoot.textContent="لا توجد جلسات نشطة مسجلة.";
  else sessionsRoot.append(table(
   ["الجهاز","عنوان الشبكة","آخر نشاط","تاريخ بدء الجلسة","مستوى التحقق","الحالة"],
   sessions.map(s=>[
    ownerDeviceLabel(s.user_agent),
    s.ip_address||"غير متاح",
    s.updated_at?new Date(s.updated_at).toLocaleString("ar-EG"):"—",
    s.created_at?new Date(s.created_at).toLocaleString("ar-EG"):"—",
    s.assurance_level||"—",
    s.is_current?"هذا الجهاز":"جلسة أخرى"
   ])
  ));
  eventsRoot.replaceChildren();
  if(!events?.length)eventsRoot.textContent="لا توجد أحداث أمان مسجلة حتى الآن.";
  else eventsRoot.append(table(
   ["الحدث","التاريخ","الجهاز"],
   events.map(e=>[
    ({owner_login_success:"تسجيل دخول ناجح للمالك",owner_session_revoke_others:"إنهاء جلسات الأجهزة الأخرى",owner_logout:"تسجيل خروج",owner_mfa_started:"بدء إعداد التحقق الثنائي",owner_mfa_verified:"تأكيد التحقق الثنائي",owner_mfa_removed:"إزالة التحقق الثنائي"})[e.action]||e.action,
    e.created_at?new Date(e.created_at).toLocaleString("ar-EG"):"—",
    e.metadata?.device||e.metadata?.user_agent||"—"
   ])
  ));
 }catch(error){
  sessionsRoot.textContent="تعذر تحميل الجلسات: "+(error.message||error);
  eventsRoot.textContent="تعذر تحميل سجل الأمان: "+(error.message||error);
 }
}
$("ownerSecurityRefreshBtn")?.addEventListener("click",()=>void loadOwnerSecurityCenter());
$("ownerRevokeOtherSessionsBtn")?.addEventListener("click",async()=>{
 const button=$("ownerRevokeOtherSessionsBtn");if(!button||button.disabled)return;
 if(!confirm("سيتم إنهاء جلسات حساب المالك على الأجهزة الأخرى، مع الإبقاء على هذا الجهاز. هل تريد المتابعة؟"))return;
 button.disabled=true;
 try{
  const {error}=await supabase.auth.signOut({scope:"others"});
  if(error)throw error;
  await adminCall("owner_security_record_event",{p_action:"owner_session_revoke_others",p_metadata:{device:ownerDeviceLabel(navigator.userAgent),user_agent:navigator.userAgent,route:location.hash}});
  adminNotice("تم طلب إنهاء جلسات الأجهزة الأخرى.");
  await loadOwnerSecurityCenter();
 }catch(error){adminNotice("تعذر إنهاء الجلسات الأخرى: "+(error.message||error),true);}
 finally{button.disabled=false;}
});
$("ownerSignOutBtn")?.addEventListener("click",async()=>{
 const button=$("ownerSignOutBtn");if(button)button.disabled=true;
 try{
  try{await adminCall("owner_security_record_event",{p_action:"owner_logout",p_metadata:{device:ownerDeviceLabel(navigator.userAgent),user_agent:navigator.userAgent,route:location.hash}});}catch(_){}
  const {error}=await supabase.auth.signOut({scope:"global"});
  if(error)throw error;
  currentUser=null;
  location.hash="";
  $("view-owner").style.display="none";
  $("view-owner-login").hidden=true;
  $("view-site").style.display="";
 }catch(error){adminNotice("تعذر تسجيل الخروج: "+(error.message||error),true);if(button)button.disabled=false;}
});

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
    await Promise.allSettled([loadAdminOrders(),loadAdminServices(),loadAdminCategories(),loadAdminProviders(),loadAdminDeposits(),loadAdminOverviewDeposits(),loadAdminManualPayments(),loadAdminStaff(),loadAdminCustomers(),loadAdminProfitSummary(),loadAdminQuickChecks(),loadAdminSupportTickets(),loadAdminLoyaltySettings(),loadAdminPassports(),loadTechnicianWorkspace()]);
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
let adminReplyOrderId=null;
function ensureAdminOrderReplyModal(){
 let modal=$("adminOrderReplyModal");if(modal)return modal;
 modal=document.createElement("div");modal.id="adminOrderReplyModal";modal.className="admin-order-reply-backdrop";modal.hidden=true;
 modal.innerHTML=`<section class="admin-order-reply-dialog" role="dialog" aria-modal="true" aria-labelledby="adminOrderReplyTitle" dir="rtl">
  <header class="admin-order-reply-head"><div><span class="admin-order-reply-kicker">UNLOCLY · ORDER RESPONSE</span><h2 id="adminOrderReplyTitle">تفاصيل الطلب والرد بالكود</h2><p id="adminOrderReplyMeta">تحميل بيانات الطلب...</p></div><button type="button" class="btn btn-ghost" id="adminOrderReplyClose">إغلاق</button></header>
  <div class="admin-order-reply-content">
   <section class="admin-order-request"><h3>بيانات العميل والرقم التسلسلي</h3><div id="adminOrderRequestDetails" class="admin-order-request-grid">تحميل...</div></section>
   <label class="admin-order-reply-field">الكود / نتيجة الخدمة<textarea id="adminOrderResponseCode" rows="4" maxlength="2000" placeholder="اكتب الكود أو النتيجة التي سيستلمها العميل..." required></textarea></label>
   <label class="admin-order-reply-field">رسالة للعميل (اختياري)<textarea id="adminOrderResponseMessage" rows="3" maxlength="1200" placeholder="تعليمات أو توضيح إضافي للعميل"></textarea></label>
   <p id="adminOrderReplyError" class="admin-order-reply-error" role="alert"></p>
  </div>
  <footer class="admin-order-reply-actions"><button type="button" class="btn btn-ghost" id="adminOrderReplyCancel">إلغاء</button><button type="button" class="btn" id="adminOrderReplySave">إرسال الرد للعميل</button></footer>
 </section>`;
 document.body.append(modal);
 const close=()=>{modal.hidden=true;document.body.classList.remove("admin-order-reply-open");adminReplyOrderId=null;};
 $("adminOrderReplyClose").addEventListener("click",close);$("adminOrderReplyCancel").addEventListener("click",close);
 modal.addEventListener("click",event=>{if(event.target===modal)close();});
 $("adminOrderReplySave").addEventListener("click",async()=>{
  const button=$("adminOrderReplySave"),code=$("adminOrderResponseCode").value.trim(),messageText=$("adminOrderResponseMessage").value.trim();
  $("adminOrderReplyError").textContent="";
  if(!code){$("adminOrderReplyError").textContent="اكتب الكود أو نتيجة الخدمة أولًا.";return;}
  if(!adminReplyOrderId){$("adminOrderReplyError").textContent="لم يتم تحديد الطلب.";return;}
  button.disabled=true;button.textContent="جاري إرسال الرد...";
  try{
   const {error}=await supabase.rpc("admin_reply_order",{p_order_id:adminReplyOrderId,p_response_code:code,p_response_message:messageText||null});
   if(error)throw error;
   adminNotice("تم إرسال الكود للعميل بنجاح.");
   close();await loadAdminOrders();
  }catch(error){$("adminOrderReplyError").textContent="تعذر إرسال الرد: "+(error.message||"خطأ غير معروف");}
  finally{button.disabled=false;button.textContent="إرسال الرد للعميل";}
 });
 return modal;
}
async function openAdminOrderReply(orderId){
 const modal=ensureAdminOrderReplyModal();adminReplyOrderId=orderId;
 $("adminOrderReplyTitle").textContent="تفاصيل الطلب والرد بالكود";
 $("adminOrderReplyMeta").textContent="جاري تحميل بيانات الطلب...";
 $("adminOrderRequestDetails").textContent="تحميل...";
 $("adminOrderResponseCode").value="";$("adminOrderResponseMessage").value="";$("adminOrderReplyError").textContent="";
 modal.hidden=false;document.body.classList.add("admin-order-reply-open");
 try{
  const {data,error}=await supabase.rpc("admin_get_order_detail",{p_order_id:orderId});
  if(error)throw error;
  const order=Array.isArray(data)?data[0]:data;
  if(!order)throw new Error("لم يتم العثور على الطلب.");
  $("adminOrderReplyMeta").textContent="طلب #"+order.order_number+" · "+(order.service_name||"خدمة")+" · "+(order.customer_name||order.customer_email||"عميل");
  const detailsRoot=$("adminOrderRequestDetails");detailsRoot.replaceChildren();
  const noteText=String(order.customer_notes||"");
  const noteLines=noteText.split(/\r?\n/);
  const fields=[];
  const labels={serial_number:"الرقم التسلسلي (SN)",device_model:"موديل الجهاز",request_note:"ملاحظات العميل",contact_phone:"رقم التواصل",details:"تفاصيل الطلب",account_type:"نوع الحساب",rental_duration:"مدة الإيجار"};
  noteLines.forEach(line=>{
   const split=line.indexOf(":");if(split<0)return;
   const key=line.slice(0,split).trim(),value=line.slice(split+1).trim();
   if(key==="بيانات النموذج"){
    try{const parsed=JSON.parse(value);Object.entries(parsed).forEach(([fieldKey,fieldValue])=>fields.push([labels[fieldKey]||fieldKey,String(fieldValue)]));}
    catch{fields.push(["بيانات النموذج",value]);}
   }else if(value&&key!=="تعليمات الدفع")fields.push([key,value]);
  });
  [["العميل",order.customer_name||"—"],["البريد الإلكتروني",order.customer_email||"—"],["رقم التواصل",order.customer_phone||"—"],["الخدمة",order.service_name||"—"],["الجهاز",order.device_model||"—"],...fields].forEach(([label,value])=>{
   if(!value||value==="—")return;
   const item=document.createElement("div");item.className="admin-order-request-item";
   const key=document.createElement("span");key.textContent=label;
   const val=document.createElement("strong");val.textContent=value;
   item.append(key,val);detailsRoot.append(item);
  });
  if(!detailsRoot.childElementCount)detailsRoot.textContent="لا توجد تفاصيل إضافية.";
  $("adminOrderResponseCode").value=order.response_code||"";
  $("adminOrderResponseMessage").value=order.response_message||"";
 }catch(error){$("adminOrderRequestDetails").textContent="تعذر تحميل التفاصيل: "+(error.message||error);}
}
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("adminOrderReplyModal")?.hidden){$("adminOrderReplyModal").hidden=true;document.body.classList.remove("admin-order-reply-open");adminReplyOrderId=null;}});
async function loadAdminOrders() {
  const root=$("adminOrders");root.replaceChildren();
  try {
    const [registeredResult,guestResult]=await Promise.allSettled([
      adminCall("admin_list_orders"),
      supabase.rpc("admin_list_guest_orders")
    ]);
    const data=registeredResult.status==="fulfilled"?(registeredResult.value||[]):[];
    const guestOrders=guestResult.status==="fulfilled"?(guestResult.value.data||[]):[];
    if(registeredResult.status==="rejected")adminNotice("تعذر تحميل طلبات الحسابات: "+(registeredResult.reason?.message||registeredResult.reason),true);
    if(guestResult.status==="rejected"||(guestResult.status==="fulfilled"&&guestResult.value.error))adminNotice("تعذر تحميل طلبات الزوار: "+(guestResult.reason?.message||guestResult.value?.error?.message||"خطأ غير معروف"),true);
    if(!data.length && !guestOrders.length){
      root.textContent=(registeredResult.status==="rejected"||guestResult.status==="rejected"||(guestResult.status==="fulfilled"&&guestResult.value.error))
        ?"تعذر تحميل الطلبات. راجع رسالة الخطأ أعلى اللوحة."
        :"لا توجد طلبات حتى الآن.";
      return;
    }
    const rows=data.map(o=>{
      const status=document.createElement("select");
      ["pending","confirmed","in_progress","waiting_customer","completed","rejected","cancelled"].forEach(v=>status.add(new Option(statusLabel(v),v)));
      status.value=o.status;
      const save=document.createElement("button");save.type="button";save.textContent="حفظ الحالة";
      save.addEventListener("click",async()=>{save.disabled=true;try{await adminCall("admin_update_order_status",{p_order_id:o.id,p_status:status.value,p_note:"تحديث من لوحة الإدارة"});adminNotice("تم تحديث حالة الطلب.");await loadAdminOrders();}catch(e){adminNotice(e.message,true);save.disabled=false;}});
      const reply=document.createElement("button");reply.type="button";reply.className="btn";reply.textContent="تفاصيل / إرسال الرد";
      reply.addEventListener("click",()=>openAdminOrderReply(o.id));
      const actions=document.createElement("div");actions.className="admin-actions";
      const pick=document.createElement("input");pick.type="checkbox";pick.dataset.bulkOrderId=o.id;pick.setAttribute("aria-label","تحديد الطلب "+o.order_number);
      actions.append(pick,status,save,reply);
      return [o.order_number,o.customer_name||o.customer_email,o.service_name,o.device_model,o.status,o.quoted_amount==null?"بانتظار التسعير":o.quoted_amount+" "+o.currency,actions];
    });
    const bulkBar=document.createElement("div");bulkBar.className="admin-actions";bulkBar.style.marginBottom="12px";
    const bulkStatus=document.createElement("select");["confirmed","in_progress","waiting_customer","completed","rejected","cancelled"].forEach(v=>bulkStatus.add(new Option(statusLabel(v),v)));
    const bulkButton=document.createElement("button");bulkButton.type="button";bulkButton.className="btn";bulkButton.textContent="تطبيق على الطلبات المحددة";
    const bulkInfo=document.createElement("small");bulkInfo.textContent="يمكن تحديد حتى 100 طلب في المرة الواحدة.";
    bulkButton.addEventListener("click",async()=>{const ids=[...root.querySelectorAll("[data-bulk-order-id]:checked")].map(x=>x.dataset.bulkOrderId);if(!ids.length){adminNotice("حدد طلبًا واحدًا على الأقل.",true);return;}if(!confirm("تأكيد تحديث "+ids.length+" طلب؟"))return;bulkButton.disabled=true;try{const updated=await adminCall("owner_bulk_update_orders",{p_order_ids:ids,p_status:bulkStatus.value,p_note:"تحديث جماعي من لوحة المالك"});adminNotice("تم تحديث "+updated+" طلب.");await loadAdminOrders();}catch(e){adminNotice("تعذر التحديث الجماعي: "+e.message,true);bulkButton.disabled=false;}});
    bulkBar.append(bulkStatus,bulkButton,bulkInfo);root.append(bulkBar);
    root.append(table(["رقم","العميل","الخدمة","الجهاز","الحالة","السعر","إجراء"],rows));
    if((guestOrders||[]).length){
      const guestRows=guestOrders.map(o=>{
        const status=document.createElement("select");
        ["pending_payment","payment_verification","paid","confirmed","in_progress","waiting_customer","completed","rejected","cancelled"].forEach(v=>status.add(new Option(statusLabel(v),v)));
        status.value=o.status;
        const save=document.createElement("button");save.type="button";save.textContent="حفظ الحالة";
        save.addEventListener("click",async()=>{save.disabled=true;try{await adminCall("admin_update_guest_order_status",{p_guest_order_id:o.id,p_status:status.value,p_note:"تحديث يدوي من لوحة الإدارة"});adminNotice("تم تحديث حالة طلب الزائر.");await loadAdminOrders();}catch(e){adminNotice(e.message,true);save.disabled=false;}});
        const actions=document.createElement("div");actions.className="admin-actions";actions.append(status,save);
        return [o.order_number,"زائر · "+(o.payer_phone||"—"),o.service_name,[o.device_brand,o.device_model].filter(Boolean).join(" "),statusLabel(o.status)+" / "+o.payment_status,o.quoted_amount==null?"بانتظار التسعير":o.quoted_amount+" "+o.currency,o.payment_method==="instapay"?"إنستا باي":"فودافون كاش",actions];
      });
      const heading=document.createElement("h3");heading.textContent="طلبات الزوار";heading.style.marginTop="24px";root.append(heading);
      root.append(table(["رقم","رقم التحويل","الخدمة","الجهاز","الحالة","السعر","وسيلة الدفع","إجراء"],guestRows));
    }
  }catch(e){root.textContent=e.message;}
}
async function loadAdminQuickChecks(){
 const root=$("adminQuickChecks");if(!root)return;root.textContent="جاري تحميل سجلات الفحص...";
 try{
  const rows=await adminCall("admin_list_quick_check_items");root.replaceChildren();
  if(!rows?.length){root.textContent="لا توجد سجلات فحص حتى الآن.";return;}
  rows.forEach(item=>{
   const card=document.createElement("article");card.className="admin-card quick-check-admin-card";
   const head=document.createElement("div");head.className="quick-check-admin-head";const title=document.createElement("b");title.textContent=item.identifier_type.toUpperCase()+" · "+item.identifier_value;const meta=document.createElement("small");meta.textContent="طلب #"+item.order_number+" · "+item.service_name+" · "+(item.customer_name||"زائر");head.append(title,meta);
   const controls=document.createElement("div");controls.className="quick-check-admin-controls";
   const status=document.createElement("select");[{v:"pending_manual",t:"بانتظار المراجعة"},{v:"processing",t:"قيد الفحص"},{v:"needs_info",t:"مطلوب بيانات إضافية"},{v:"completed",t:"مكتمل"},{v:"rejected",t:"مرفوض"}].forEach(x=>status.add(new Option(x.t,x.v)));status.value=item.status;
   const result=document.createElement("textarea");result.rows=3;result.maxLength=10000;result.placeholder="النتيجة التي ستظهر للعميل...";result.value=item.result_text||"";
   const note=document.createElement("input");note.maxLength=2000;note.placeholder="ملاحظة داخلية للمالك (اختياري)";note.value=item.owner_note||"";
   const save=document.createElement("button");save.type="button";save.className="btn";save.textContent="حفظ نتيجة هذا الرقم";
   save.addEventListener("click",async()=>{save.disabled=true;try{await adminCall("admin_update_quick_check_item",{p_item_id:item.id,p_status:status.value,p_result_text:result.value,p_owner_note:note.value});adminNotice("تم تحديث سجل الفحص وإرسال إشعار للعميل عند وجود حساب.");await loadAdminQuickChecks();}catch(e){adminNotice("تعذر حفظ نتيجة الفحص: "+e.message,true);save.disabled=false;}});
   controls.append(status,result,note,save);card.append(head,controls);root.append(card);
  });
 }catch(e){root.textContent="تعذر تحميل سجلات الفحص: "+e.message;}
}
async function loadAdminSupportTickets(){
 const root=$("adminSupportTickets");if(!root)return;root.textContent="جاري تحميل تذاكر الدعم...";
 try{
  const rows=await adminCall("admin_list_support_tickets");root.replaceChildren();
  if(!rows?.length){root.textContent="لا توجد تذاكر دعم.";return;}
  rows.forEach(ticket=>{
   const card=document.createElement("article");card.className="admin-card support-ticket-card";
   const title=document.createElement("b");title.textContent=ticket.subject+" · "+(ticket.customer_name||"عميل");
   const meta=document.createElement("small");meta.textContent="التصنيف: "+ticket.category+" · الحالة: "+ticket.status+" · "+new Date(ticket.created_at).toLocaleString("ar-EG");
   const last=document.createElement("p");last.textContent=ticket.last_message||"لا توجد رسائل.";
   const thread=document.createElement("div");thread.className="ticket-thread";thread.hidden=true;
   const show=document.createElement("button");show.type="button";show.className="btn btn-ghost";show.textContent="عرض المحادثة كاملة";
   show.addEventListener("click",async()=>{show.disabled=true;try{const messages=await adminCall("admin_get_support_ticket_messages",{p_ticket_id:ticket.id});thread.replaceChildren();messages.forEach(m=>{const line=document.createElement("p");line.className="ticket-message "+(m.sender_role==="staff"?"from-staff":"from-customer");line.textContent=(m.sender_name||"")+": "+m.message;thread.append(line);});thread.hidden=false;show.textContent="تحديث المحادثة";}catch(e){thread.textContent="تعذر تحميل المحادثة: "+e.message;thread.hidden=false;}finally{show.disabled=false;}});
   const reply=document.createElement("textarea");reply.rows=3;reply.maxLength=5000;reply.placeholder="اكتب رد الدعم الفني...";
   const status=document.createElement("select");["waiting_customer","in_progress","resolved","closed"].forEach(v=>status.add(new Option(({waiting_customer:"بانتظار العميل",in_progress:"قيد المعالجة",resolved:"تم الحل",closed:"مغلقة"})[v],v)));
   const send=document.createElement("button");send.type="button";send.className="btn";send.textContent="إرسال الرد";
   send.addEventListener("click",async()=>{if(!reply.value.trim())return;send.disabled=true;try{await adminCall("admin_reply_support_ticket",{p_ticket_id:ticket.id,p_message:reply.value.trim(),p_status:status.value});adminNotice("تم إرسال الرد للعميل.");await loadAdminSupportTickets();}catch(e){adminNotice(e.message,true);send.disabled=false;}});
   card.append(title,meta,last,show,thread,reply,status,send);root.append(card);
  });
 }catch(e){root.textContent="تعذر تحميل تذاكر الدعم: "+e.message;}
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
   $("adminServiceCost").value=service.cost_price??"";
   $("adminServiceRequestMode").value=service.request_form_config?.mode||"diagnostics";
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
  const money=value=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(value||0))+" "+(service.currency||"EGP");
  const price=service.price==null?"غير محدد":money(service.price);
  const cost=service.cost_price==null?"غير مسجل":money(service.cost_price);
  const profit=service.price==null||service.cost_price==null?"—":money(Number(service.price)-Number(service.cost_price));
  const statusNode=document.createElement("span");statusNode.textContent=adminServiceStatusLabel(service.status);
  statusNode.className="service-status";
  return [service.name_ar,categoryNames.get(service.category_id)||"بدون قسم",price,cost,profit,statusNode,edit];
 });
 root.replaceChildren(table(["الخدمة","القسم","سعر البيع","التكلفة عليك","الربح المتوقع","الحالة","إجراء"],rows));
}
async function loadAdminServices(){
 const root=$("adminServices");if(!root)return;root.textContent="جاري تحميل جميع الخدمات...";
 try{
  // The service list is the primary dataset. Do not hide all 182 service rows
  // because an optional category/provider lookup fails.
  const services=await adminCall("admin_list_services");
  adminServiceRows=Array.isArray(services)?services:[];
  [...adminSelectedServiceIds].forEach(id=>{if(!adminServiceRows.some(s=>s.id===id))adminSelectedServiceIds.delete(id);});
  const [categoriesResult,providersResult]=await Promise.allSettled([
   adminCall("admin_list_categories"),
   adminCall("admin_list_providers")
  ]);
  const warnings=[];
  if(categoriesResult.status==="fulfilled"){
   adminCategoryRows=Array.isArray(categoriesResult.value)?categoriesResult.value:[];
  }else warnings.push("تعذر تحميل أسماء الأقسام");
  if(providersResult.status==="fulfilled"){
   adminProviderRows=Array.isArray(providersResult.value)?providersResult.value:[];
  }else warnings.push("تعذر تحميل قائمة المزودين");
  const categorySelect=$("adminServiceCategory");
  if(categorySelect){
   const selectedCategory=categorySelect.value;
   categorySelect.replaceChildren(new Option("اختر القسم",""));
   adminCategoryRows.forEach(category=>categorySelect.add(new Option(adminCategoryPath(category),category.id)));
   if(selectedCategory)categorySelect.value=selectedCategory;
  }
  const providerSelect=$("adminServiceProvider");
  if(providerSelect){
   const selectedProvider=providerSelect.value;
   providerSelect.replaceChildren(new Option("بدون مزود مرتبط",""));
   adminProviderRows.filter(provider=>provider.is_enabled).forEach(provider=>providerSelect.add(new Option(provider.name,provider.id)));
   if(selectedProvider&&Array.from(providerSelect.options).some(option=>option.value===selectedProvider))providerSelect.value=selectedProvider;
  }
  renderAdminServiceRows();
  renderAdminCatalogHierarchy();
  if(warnings.length)adminNotice("تم عرض الخدمات، مع ملاحظة: "+warnings.join(" و ")+".",true);
  else adminNotice("تم تحميل "+adminServiceRows.length+" خدمة من قاعدة البيانات.");
 }catch(error){
  root.textContent="تعذر تحميل قائمة الخدمات: "+(error.message||"خطأ غير معروف");
  adminNotice("تعذر تحميل الخدمات: "+(error.message||""),true);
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
 $("adminServiceCost").value="";
 $("adminServiceRequestMode").value="diagnostics";
 $("adminServiceStatus").value="draft";
 $("adminServiceImage").value="";
}
$("adminServiceNewBtn")?.addEventListener("click",()=>{
 resetAdminServiceForm();
 $("adminServiceEditorTitle").textContent="إضافة خدمة جديدة";
 openOwnerEditor("adminServiceEditor");
 const contextCategory=adminCatalogSelectedId||adminCatalogRootId;
 if(contextCategory) $("adminServiceCategory").value=contextCategory;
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
  await adminCall("admin_set_service_cost",{p_service_id:serviceId,p_cost_price:$("adminServiceCost").value===""?null:Number($("adminServiceCost").value)});
  const requestMode=$("adminServiceRequestMode").value;
  const requestPresets={
   diagnostics:{mode:"diagnostics",fields:[]},
   rental:{mode:"rental",fields:[{key:"rental_duration",label:"مدة الإيجار المطلوبة",type:"select",required:true},{key:"account_email",label:"البريد المرتبط بالحساب إن لزم",type:"text",required:false},{key:"notes",label:"ملاحظات",type:"textarea",required:false}]},
   manual:{mode:"manual",fields:[{key:"device_model",label:"نوع الجهاز أو الخدمة",type:"text",required:true},{key:"contact_phone",label:"رقم التواصل",type:"phone",required:true},{key:"details",label:"اشرح المطلوب",type:"textarea",required:true}]},
   account:{mode:"account",fields:[{key:"account_type",label:"نوع الحساب",type:"select",required:true},{key:"proof_note",label:"وصف إثبات الملكية أو التفويض (لا تكتب كلمة مرور)",type:"text",required:false},{key:"details",label:"تفاصيل الطلب",type:"textarea",required:true}]},
   serial_code:{mode:"serial_code",fields:[{key:"serial_number",label:"الرقم التسلسلي (SN)",type:"text",required:true},{key:"device_model",label:"موديل الجهاز",type:"text",required:false},{key:"request_note",label:"ملاحظات إضافية",type:"textarea",required:false}]},
   mobile_number:{mode:"mobile_number",fields:[{key:"phone_number",label:"رقم الموبايل مع مفتاح البلد",type:"phone",required:true},{key:"image_url",label:"رابط الصورة هنا",type:"url",required:false}]}
  };
  await adminCall("admin_set_service_request_form",{p_service_id:serviceId,p_config:requestPresets[requestMode]});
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
  closeOwnerEditor("adminServiceEditor");
  adminNotice(currentId?"تم تحديث بيانات الخدمة بنجاح.":"تمت إضافة الخدمة كمسودة/بالحالة التي اخترتها.");
  await Promise.all([loadAdminServices(),loadServices()]);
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
let adminCatalogRootId=null;
let adminCatalogSelectedId=null;
function adminCategoryChildren(parentId){
 return adminCategoryRows.filter(c=>(c.parent_id||null)===(parentId||null)).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
}
function adminCatalogEditCategory(category){
 const catalogModal=$("adminCatalogModal");if(catalogModal)catalogModal.hidden=true;document.body.classList.remove("admin-modal-open");saveAdminWorkspaceState({catalogOpen:false});
 $("adminCategoryId").value=category.id;
 $("adminCategoryName").value=category.name_ar||"";
 $("adminCategoryNameEn").value=category.name_en||"";
 $("adminCategoryDescription").value=category.description_ar||"";
 $("adminCategoryImage").value="";$("adminCategoryRemoveImage").checked=false;adminCategoryImagePreview(category.image_path||null);
 $("adminCategorySlug").value=category.slug||"";
 $("adminCategorySort").value=category.sort_order??10;
 $("adminCategoryActive").checked=!!category.is_active;
 populateAdminCategoryParentOptions(category.id);
 $("adminCategoryParent").value=category.parent_id||"";
 $("adminCategoryEditorTitle").textContent="تعديل بيانات القسم";
 openOwnerEditor("adminCategoryEditor");
 
 $("adminCategoryName").focus({preventScroll:true});
}
function adminCatalogOpenCategory(category){
 adminCatalogSelectedId=category.id;
 saveAdminWorkspaceState({catalogOpen:true,catalogRootId:adminCatalogRootId,catalogSelectedId:adminCatalogSelectedId});
 renderAdminCatalogHierarchy();
}
const adminSelectedCategoryIds=new Set();
const adminSelectedServiceIds=new Set();
function adminBulkButton(label,handler,kind="btn-ghost"){const b=document.createElement("button");b.type="button";b.className="btn "+kind;b.textContent=label;b.addEventListener("click",handler);return b;}
function adminBulkToolbar(type,ids){
 const bar=document.createElement("div");bar.className="admin-bulk-toolbar";
 const selected=type==="category"?adminSelectedCategoryIds:adminSelectedServiceIds;
 const scopedSelected=ids.filter(id=>selected.has(id));
 const count=document.createElement("strong");count.textContent="تم تحديد "+scopedSelected.length+" من "+ids.length;
 bar.append(count,adminBulkButton("تحديد الكل",()=>{ids.forEach(id=>selected.add(id));saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds],selectedCategoryIds:[...adminSelectedCategoryIds]});adminRefreshCatalogSelectionView();}),adminBulkButton("إلغاء التحديد",()=>{ids.forEach(id=>selected.delete(id));saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds],selectedCategoryIds:[...adminSelectedCategoryIds]});adminRefreshCatalogSelectionView();}));
 if(type==="category"){bar.append(adminBulkButton("إظهار للعملاء",()=>runAdminCategoryBulk(true),"btn"),adminBulkButton("إخفاء عن العملاء",()=>runAdminCategoryBulk(false)));}
 else {
  bar.append(adminBulkButton("نقل إلى قسم",()=>adminOpenMoveServicesDialog(),"btn"));
  [["تحويل لمسودة","draft"],["إتاحة الخدمات","active"],["إيقاف الخدمات","paused"],["وضع الصيانة","maintenance"]].forEach(([label,status])=>bar.append(adminBulkButton(label,()=>runAdminServiceBulk(status,ids),status==="active"?"btn":"btn-ghost")));
 }
 return bar;
}

function adminOpenMoveServicesDialog(){
 const ids=[...adminSelectedServiceIds];
 if(!ids.length){adminNotice("حدد خدمة واحدة على الأقل قبل النقل.",true);return;}
 const backdrop=document.createElement("div");
 backdrop.className="admin-catalog-modal-backdrop";
 backdrop.style.zIndex="1200";
 const dialog=document.createElement("section");
 dialog.className="admin-catalog-modal";
 dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");
 dialog.style.maxWidth="560px";dialog.style.margin="8vh auto";dialog.style.maxHeight="84vh";
 const head=document.createElement("div");head.className="admin-modal-heading";
 const title=document.createElement("h3");title.textContent="نقل الخدمات المحددة";
 const close=adminBulkButton("إغلاق",()=>backdrop.remove());
 head.append(title,close);
 const body=document.createElement("div");body.className="admin-service-detail-panel";
 const note=document.createElement("p");note.textContent="سيتم نقل "+ids.length+" خدمة إلى القسم المختار، مع الاحتفاظ بالأسعار والتكلفة وطريقة الطلب وسجلات الطلبات السابقة.";
 const label=document.createElement("label");label.textContent="القسم المستهدف";
 const select=document.createElement("select");select.className="admin-form-control";select.style.cssText="display:block;width:100%;margin-top:8px;padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--panel);color:var(--text)";
 adminCategoryRows.slice().sort((a,b)=>adminCategoryPath(a).localeCompare(adminCategoryPath(b),"ar")).forEach(c=>select.add(new Option(adminCategoryPath(c),c.id)));
 const actions=document.createElement("div");actions.className="admin-editor-actions";
 const cancel=adminBulkButton("إلغاء",()=>backdrop.remove());
 const submit=adminBulkButton("تأكيد النقل",async()=>{
  if(!select.value){adminNotice("اختر القسم المستهدف.",true);return;}
  if(!confirm("تأكيد نقل "+ids.length+" خدمة إلى القسم المحدد؟"))return;
  submit.disabled=true;
  try{
   const count=await adminCall("admin_move_services_to_category",{p_service_ids:ids,p_category_id:select.value});
   ids.forEach(id=>adminSelectedServiceIds.delete(id));
   saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds]});
   backdrop.remove();adminNotice("تم نقل "+count+" خدمة بنجاح.");
   await Promise.all([loadAdminServices(),loadServices()]);
   if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();
  }catch(error){adminNotice("فشل نقل الخدمات: "+(error.message||error),true);submit.disabled=false;}
 },"btn");
 actions.append(cancel,submit);label.append(select);body.append(note,label,actions);dialog.append(head,body);backdrop.append(dialog);
 backdrop.addEventListener("click",e=>{if(e.target===backdrop)backdrop.remove();});
 document.body.append(backdrop);
 select.focus();
}
async function runAdminCategoryBulk(isActive){
 const ids=[...adminSelectedCategoryIds];if(!ids.length){adminNotice("حدد قسمًا واحدًا على الأقل.",true);return;}
 if(!confirm("تأكيد "+(isActive?"إظهار":"إخفاء")+" "+ids.length+" قسم؟"))return;
 try{const n=await adminCall("admin_bulk_set_category_visibility",{p_category_ids:ids,p_is_active:isActive});adminSelectedCategoryIds.clear();adminNotice("تم تحديث ظهور "+n+" قسم.");await Promise.all([loadAdminCategories(),loadServices()]);}
 catch(e){adminNotice("تعذر تحديث الأقسام: "+(e.message||e),true);}
}
async function runAdminServiceBulk(status,scopeIds=null){
 const ids=(scopeIds||[...adminSelectedServiceIds]).filter(id=>adminSelectedServiceIds.has(id));
 if(!ids.length){adminNotice("حدد خدمة واحدة على الأقل من القائمة الحالية.",true);return;}
 const labels={draft:"تحويل لمسودة",active:"إتاحة",paused:"إيقاف",maintenance:"وضع الصيانة"};
 if(!confirm("تأكيد "+labels[status]+" لـ "+ids.length+" خدمة؟"))return;
 try{
  const n=await adminCall("admin_bulk_set_service_status",{p_service_ids:ids,p_status:status});
  ids.forEach(id=>adminSelectedServiceIds.delete(id));
  saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds]});
  adminNotice("تم تحديث حالة "+n+" خدمة.");
  await Promise.all([loadAdminServices(),loadServices()]);
  if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();
 }catch(e){adminNotice("تعذر تحديث الخدمات: "+(e.message||e),true);}
}
function adminRefreshCatalogSelectionView(){
 if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();
 else renderAdminCatalogHierarchy();
}
function adminSelectionCheckbox(id,set){
 const label=document.createElement("label");label.className="admin-bulk-check";
 const input=document.createElement("input");input.type="checkbox";input.checked=set.has(id);
 input.addEventListener("click",e=>e.stopPropagation());input.addEventListener("change",()=>{if(input.checked)set.add(id);else set.delete(id);saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds],selectedCategoryIds:[...adminSelectedCategoryIds]});adminRefreshCatalogSelectionView();});
 label.append(input,document.createTextNode("تحديد"));return label;
}
let adminCatalogDetailServiceId=null;
function adminOpenServiceEditor(s){
 const modal=$("adminCatalogModal");if(modal)modal.hidden=true;document.body.classList.remove("admin-modal-open");saveAdminWorkspaceState({catalogOpen:false});
 showAdminPanel("services");
 resetAdminServiceForm();
 $("adminServiceId").value=s.id;
 $("adminServiceName").value=s.name_ar||"";
 $("adminServiceDescription").value=s.description_ar||"";
 $("adminServicePrice").value=s.price??"";
 $("adminServiceCurrency").value=s.currency||"EGP";
 $("adminServiceStatus").value=s.status||"draft";
 $("adminServiceCategory").value=s.category_id||"";
 $("adminServiceType").value=s.service_type||"diagnostics";
 const providerSelect=$("adminServiceProvider");
 const providerId=s.provider_id||"";
 if(providerId&&!Array.from(providerSelect.options).some(option=>option.value===providerId)){
  const provider=adminProviderRows.find(item=>item.id===providerId);
  providerSelect.add(new Option((provider?.name||"مزود مرتبط")+" · غير نشط",providerId));
 }
 providerSelect.value=providerId;
 $("adminServiceForm").dataset.originalProviderId=providerId;
 $("adminServiceEditorTitle").textContent="تعديل الخدمة: "+(s.name_ar||"بدون اسم");
 openOwnerEditor("adminServiceEditor");
 
 $("adminServiceName").focus({preventScroll:true});
 adminNotice("تم فتح نموذج تعديل الخدمة: "+(s.name_ar||""));
}
function adminShowServiceDetails(service){
 adminCatalogDetailServiceId=service.id;
 const body=$("adminCatalogModalBody");if(!body)return;body.replaceChildren();
 const head=document.createElement("div");head.className="admin-modal-heading";
 const title=document.createElement("h3");title.textContent="تفاصيل الخدمة";
 const close=adminBulkButton("إغلاق",()=>{adminCatalogDetailServiceId=null;$("adminCatalogModal").hidden=true;document.body.classList.remove("admin-modal-open");});
 head.append(title,close);
 const panel=document.createElement("article");panel.className="admin-service-detail-panel";
 const name=document.createElement("h2");name.textContent=service.name_ar||"خدمة بدون اسم";
 const desc=document.createElement("p");desc.textContent=service.description_ar||"لا يوجد وصف مضاف لهذه الخدمة.";
 const grid=document.createElement("dl");grid.className="admin-service-detail-grid";
 const details=[["السعر",service.price==null?"غير محدد":service.price+" "+(service.currency||"EGP")],["الحالة",adminServiceStatusLabel(service.status)],["نوع الخدمة",service.service_type||"غير محدد"],["القسم",adminCategoryPath(adminCategoryRows.find(c=>c.id===service.category_id)||{name_ar:"غير محدد"})],["مدة التنفيذ",service.estimated_hours?service.estimated_hours+" ساعة":"تحدد بعد المراجعة"],["متطلبات الخدمة",service.requirements||"لا توجد متطلبات مسجلة"]];
 details.forEach(([label,value])=>{const wrap=document.createElement("div");const dt=document.createElement("dt");dt.textContent=label;const dd=document.createElement("dd");dd.textContent=value;wrap.append(dt,dd);grid.append(wrap);});
 const actions=document.createElement("div");actions.className="admin-modal-actions";
 actions.append(adminBulkButton("تعديل الخدمة",()=>{adminOpenServiceEditor(service);$("adminCatalogModal").hidden=true;document.body.classList.remove("admin-modal-open");},"btn"));
 actions.append(adminBulkButton("العودة للقسم",()=>{adminCatalogDetailServiceId=null;renderAdminCatalogModal();}));
 panel.append(name,desc,grid,actions);body.append(head,panel);
}
function adminRenderServiceSelection(root,services){
 const heading=document.createElement("h4");heading.textContent="الخدمات والأسعار ("+services.length+")";root.append(heading,adminBulkToolbar("service",services.map(s=>s.id)));
 if(!services.length){const empty=document.createElement("p");empty.className="admin-hierarchy-empty";empty.textContent="لا توجد خدمات في هذا القسم حتى الآن.";root.append(empty);return;}
 const list=document.createElement("div");list.className="admin-service-card-list";
 services.forEach(s=>{
  const card=document.createElement("article");card.className="admin-service-row-card";
  const select=adminSelectionCheckbox(s.id,adminSelectedServiceIds);
  const info=document.createElement("div");info.className="admin-service-row-info";
  const name=document.createElement("strong");name.textContent=(s.archived_at?"[مؤرشفة] ":"")+(s.name_ar||"خدمة بدون اسم");
  const price=document.createElement("span");price.className="admin-service-row-price";price.textContent=s.price==null?"السعر غير محدد":new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(s.price))+" "+(s.currency||"EGP");
  const status=document.createElement("small");status.className="admin-service-row-status";status.textContent=adminServiceStatusLabel(s.status);
  info.append(name,price,status);
  const actions=document.createElement("div");actions.className="admin-service-row-actions";
  actions.append(adminBulkButton("تعديل الخدمة",()=>adminOpenServiceEditor(s),"btn"));
  actions.append(adminBulkButton(s.archived_at?"استعادة":"أرشفة",()=>adminArchiveService(s.id,!!s.archived_at),"btn-ghost"));
  actions.append(adminBulkButton("حذف نهائي",()=>adminDeleteService(s.id),"btn-ghost"));
  card.append(select,info,actions);list.append(card);
 });
 root.append(list);
}
async function adminArchiveCategory(id,restore=false){
 if(!confirm(restore?"استعادة القسم وكل فروعه وخدماته؟":"أرشفة القسم وكل فروعه وخدماته؟"))return;
 try{await adminCall("admin_archive_category",{p_category_id:id,p_restore:restore});adminNotice(restore?"تمت استعادة القسم وفروعه.":"تمت أرشفة القسم وفروعه وخدماته.");await Promise.all([loadAdminCategories(),loadAdminServices(),loadServices()]);if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();}
 catch(e){adminNotice("تعذر تنفيذ العملية: "+(e.message||e),true);}
}
async function adminDeleteCategoryTree(id){
 if(!confirm("حذف نهائي للقسم وجميع أقسامه الفرعية وخدماته؟ ستبقى الطلبات القديمة محفوظة دون ارتباط بالخدمة المحذوفة."))return;
 if(!confirm("تأكيد أخير: لا يمكن استعادة الأقسام والخدمات بعد الحذف. هل تتابع؟"))return;
 try{const n=await adminCall("admin_delete_category_tree",{p_category_id:id});adminNotice("تم حذف "+n+" قسمًا نهائيًا مع الحفاظ على سجل الطلبات.");adminSelectedCategoryIds.clear();await Promise.all([loadAdminCategories(),loadAdminServices(),loadServices()]);if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();}
 catch(e){adminNotice("تعذر حذف القسم: "+(e.message||e),true);}
}
async function adminArchiveService(id,restore=false){
 if(!confirm(restore?"استعادة الخدمة وإرجاع حالتها السابقة؟":"أرشفة الخدمة وإخفاؤها عن العملاء؟"))return;
 try{await adminCall("admin_archive_service",{p_service_id:id,p_restore:restore});adminNotice(restore?"تمت استعادة الخدمة.":"تمت أرشفة الخدمة.");await Promise.all([loadAdminServices(),loadServices()]);if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();}
 catch(e){adminNotice("تعذر تنفيذ العملية: "+(e.message||e),true);}
}
async function adminDeleteService(id){
 if(!confirm("حذف نهائي لهذه الخدمة؟ ستظل الطلبات القديمة محفوظة، وسيُفصل ارتباطها بالخدمة المحذوفة."))return;
 try{await adminCall("admin_delete_service",{p_service_id:id});adminSelectedServiceIds.delete(id);saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds]});adminNotice("تم حذف الخدمة نهائيًا مع الحفاظ على سجل الطلبات.");await Promise.all([loadAdminServices(),loadServices()]);if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();}
 catch(e){adminNotice("تعذر حذف الخدمة: "+(e.message||e),true);}
}

async function adminDeleteServicesInCategories(categoryIds,label){
 const ids=adminServiceRows.filter(service=>categoryIds.has(service.category_id)).map(service=>service.id);
 if(!ids.length){adminNotice("لا توجد خدمات داخل "+label+".",true);return;}
 const prompt="سيتم حذف "+ids.length+" خدمة حذفًا نهائيًا من "+label+". ستظل الطلبات السابقة محفوظة، لكن لن تبقى الخدمات في الكتالوج. هل تريد المتابعة؟";
 if(!confirm(prompt))return;
 if(!confirm("تأكيد أخير: حذف "+ids.length+" خدمة نهائيًا؟ لا يمكن التراجع عن الحذف."))return;
 const button=document.activeElement;
 if(button&&"disabled" in button)button.disabled=true;
 let deleted=0;
 try{
  for(const id of ids){
   await adminCall("admin_delete_service",{p_service_id:id});
   deleted++;
   adminSelectedServiceIds.delete(id);
  }
  saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds]});
  adminNotice("تم حذف "+deleted+" خدمة من "+label+" نهائيًا، مع الحفاظ على سجلات الطلبات القديمة.");
 }catch(error){
  saveAdminWorkspaceState({selectedServiceIds:[...adminSelectedServiceIds]});
  adminNotice("تم حذف "+deleted+" من "+ids.length+" خدمة. توقف التنفيذ بسبب خطأ: "+(error.message||error)+". أعد المحاولة لإكمال الباقي.",true);
 }finally{
  if(button&&"disabled" in button)button.disabled=false;
  await Promise.all([loadAdminServices(),loadServices()]);
  if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();
 }
}
function adminCategoryDescendants(categoryId){
 const found=[];const queue=[categoryId];const seen=new Set(queue);
 while(queue.length){const parentId=queue.shift();adminCategoryChildren(parentId).forEach(child=>{if(!seen.has(child.id)){seen.add(child.id);found.push(child);queue.push(child.id);}});}
 return found;
}
function renderAdminCatalogModal(){
 const body=$("adminCatalogModalBody");if(!body)return;body.replaceChildren();
 const selected=adminCategoryRows.find(c=>c.id===adminCatalogSelectedId)||adminCategoryRows.find(c=>c.id===adminCatalogRootId);
 if(!selected)return;
 const head=document.createElement("div");head.className="admin-modal-heading";
 const heading=document.createElement("div");const title=document.createElement("h2");title.id="adminCatalogModalTitle";title.textContent=selected.name_ar||"القسم";const path=document.createElement("p");path.textContent=adminCategoryPath(selected);heading.append(title,path);
 const controls=document.createElement("div");controls.className="admin-modal-actions";
 controls.append(adminBulkButton("رجوع",()=>{if(selected.id===adminCatalogRootId){adminCatalogRootId=null;adminCatalogSelectedId=null;$("adminCatalogModal").hidden=true;document.body.classList.remove("admin-modal-open");renderAdminCatalogHierarchy();}else{adminCatalogSelectedId=selected.parent_id||adminCatalogRootId;saveAdminWorkspaceState({catalogSelectedId:adminCatalogSelectedId});renderAdminCatalogModal();}},"btn-ghost"));
 controls.append(adminBulkButton("تعديل القسم",()=>adminCatalogEditCategory(selected),"btn-ghost"));
 controls.append(adminBulkButton(selected.archived_at?"استعادة القسم":"أرشفة القسم",()=>adminArchiveCategory(selected.id,!!selected.archived_at),"btn-ghost"));
 controls.append(adminBulkButton("حذف نهائي",()=>adminDeleteCategoryTree(selected.id),"btn-ghost"));
 controls.append(adminBulkButton("إغلاق",()=>{$("adminCatalogModal").hidden=true;document.body.classList.remove("admin-modal-open");},"btn-ghost"));
 head.append(heading,controls);body.append(head);
 const childSection=document.createElement("section");childSection.className="admin-catalog-level-children";
 const childHead=document.createElement("div");childHead.className="admin-catalog-level-heading";
 const subHead=document.createElement("h3");subHead.textContent="الأقسام الفرعية";
 const childCount=document.createElement("span");childCount.className="admin-catalog-count";childCount.textContent=adminCategoryChildren(selected.id).length+" قسم";
 childHead.append(subHead,childCount);childSection.append(childHead);
 const children=adminCategoryChildren(selected.id);
 const addChild=adminBulkButton("＋ إضافة قسم فرعي",()=>{
  resetAdminCategoryForm();
  const parentSelect=$("adminCategoryParent");
  if(parentSelect&&!Array.from(parentSelect.options).some(option=>option.value===selected.id)){
   parentSelect.add(new Option(adminCategoryPath(selected),selected.id));
  }
  if(parentSelect)parentSelect.value=selected.id;
  $("adminCategoryEditorTitle").textContent="إضافة قسم فرعي داخل: "+(selected.name_ar||"القسم");
  openOwnerEditor("adminCategoryEditor");
  $("adminCatalogModal").hidden=true;
  document.body.classList.remove("admin-modal-open");
  saveAdminWorkspaceState({catalogOpen:false});
  
  $("adminCategoryName").focus({preventScroll:true});
 },"btn");
 childSection.append(addChild);
 if(children.length){const grid=document.createElement("div");grid.className="admin-subcategory-grid";children.forEach(child=>{
  const card=document.createElement("article");card.className="admin-subcategory-card";
  if(child.image_path){const cover=document.createElement("img");cover.className="admin-category-thumb";cover.loading="lazy";cover.alt=child.name_ar||"صورة القسم";cover.src=supabase.storage.from("service-media").getPublicUrl(child.image_path).data.publicUrl;card.append(cover);}
  const label=document.createElement("strong");label.className="admin-subcategory-label";label.textContent=child.name_ar||"قسم";
  const count=document.createElement("small");count.textContent=categoryServiceCountAdmin(child)+" خدمة";
  const actions=document.createElement("div");actions.className="admin-subcategory-actions";
  actions.append(adminBulkButton("فتح القسم",()=>{adminCatalogSelectedId=child.id;saveAdminWorkspaceState({catalogSelectedId:adminCatalogSelectedId});renderAdminCatalogModal();},"btn"));
  actions.append(adminBulkButton("تعديل",()=>adminCatalogEditCategory(child),"btn-ghost"));
  actions.append(adminBulkButton(child.archived_at?"استعادة":"أرشفة",()=>adminArchiveCategory(child.id,!!child.archived_at),"btn-ghost"));
  actions.append(adminBulkButton("حذف نهائي",()=>adminDeleteCategoryTree(child.id),"btn-ghost"));
  card.append(label,count,actions);grid.append(card);
 });childSection.append(grid);}else{const empty=document.createElement("p");empty.className="admin-hierarchy-empty";empty.textContent="لا توجد أقسام فرعية داخل هذا المستوى.";childSection.append(empty);}
 body.append(childSection);
 const directServices=adminServiceRows.filter(service=>service.category_id===selected.id);
 const serviceSection=document.createElement("section");serviceSection.className="admin-catalog-level-services";
 const serviceHead=document.createElement("div");serviceHead.className="admin-catalog-level-heading";
 const serviceTitle=document.createElement("h3");serviceTitle.textContent="خدمات هذا المستوى";
 const serviceCount=document.createElement("span");serviceCount.className="admin-catalog-count";serviceCount.textContent=directServices.length+" خدمة";
 serviceHead.append(serviceTitle,serviceCount);serviceSection.append(serviceHead);
 if(directServices.length){
  const deleteDirect=adminBulkButton("حذف خدمات هذا القسم ("+directServices.length+")",()=>adminDeleteServicesInCategories(new Set([selected.id]),adminCategoryPath(selected)),"btn-ghost");
  deleteDirect.classList.add("admin-danger-action");serviceSection.append(deleteDirect);
  adminRenderServiceSelection(serviceSection,directServices);
 }else{
  const empty=document.createElement("p");empty.className="admin-hierarchy-empty";empty.textContent="لا توجد خدمات مباشرة في هذا المستوى. افتح قسمًا فرعيًا لعرض خدماته.";serviceSection.append(empty);
 }
 body.append(serviceSection);
}

function renderAdminCatalogHierarchy(){
 const root=$("adminCategories");if(!root)return;root.replaceChildren();
 const knownRootMeta={
  "apple-services":{title:"خدمات Apple",icon:""},
  "tools-rental":{title:"أدوات للإيجار",icon:"▣"},
  "software-hub":{title:"تفعيل البوكسات وبرامج السوفت وير",icon:"⌘"},
  "other-services":{title:"باقي الخدمات",icon:"✦"}
 };
 const heading=document.createElement("div");heading.className="admin-hierarchy-heading";
 const title=document.createElement("h3");title.textContent="الأقسام الرئيسية";
 const hint=document.createElement("p");hint.textContent="كل قسم رئيسي محفوظ في قاعدة البيانات يظهر هنا تلقائيًا. اضغط على أي قسم لإدارة أقسامه الفرعية وخدماته.";
 heading.append(title,hint);root.append(heading);
 const top=document.createElement("div");top.className="admin-hierarchy-actions";
 top.append(adminBulkButton("＋ إضافة قسم جديد",()=>$("adminCategoryNewBtn").click(),"btn"),adminBulkButton("＋ إضافة خدمة جديدة",()=>$("adminServiceNewBtn").click()));
 root.append(top);
 const rootRows=adminCategoryRows
  .filter(category=>!category.parent_id)
  .sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||String(a.name_ar||a.name_en||"").localeCompare(String(b.name_ar||b.name_en||""),"ar"))
  .map(category=>({category,meta:knownRootMeta[category.slug]||{title:category.name_ar||category.name_en||"قسم جديد",icon:"✦"}}));
 const cards=document.createElement("div");cards.className="admin-root-category-grid";
 rootRows.forEach(({category,meta})=>{
  const card=document.createElement("article");card.className="admin-root-category-card-wrap";
  const open=document.createElement("button");open.type="button";open.className="admin-root-category-card";
  if(category.image_path){const cover=document.createElement("img");cover.className="admin-category-thumb";cover.loading="lazy";cover.alt=category.name_ar||"صورة القسم";cover.src=supabase.storage.from("service-media").getPublicUrl(category.image_path).data.publicUrl;open.append(cover);}
  const icon=document.createElement("span");icon.className="admin-root-category-icon";icon.textContent=meta.icon;
  const name=document.createElement("strong");name.textContent=(category.name_ar||category.name_en||meta.title)+(category.archived_at?" · مؤرشف":"");
  const count=document.createElement("small");count.textContent=categoryServiceCountAdmin(category)+" خدمة";
  const action=document.createElement("span");action.textContent="فتح القسم في نافذة مستقلة ←";
  open.append(icon,name,count,action);
  open.addEventListener("click",()=>{
   adminCatalogRootId=category.id;adminCatalogSelectedId=category.id;
   $("adminCatalogModal").hidden=false;document.body.classList.add("admin-modal-open");
   saveAdminWorkspaceState({catalogOpen:true,catalogRootId:adminCatalogRootId,catalogSelectedId:adminCatalogSelectedId});
   renderAdminCatalogModal();
  });
  card.append(open);
  const rootActions=document.createElement("div");rootActions.className="admin-subcategory-actions";
  rootActions.append(adminBulkButton(category.archived_at?"استعادة":"أرشفة",()=>adminArchiveCategory(category.id,!!category.archived_at),"btn-ghost"));
  rootActions.append(adminBulkButton("حذف نهائي",()=>adminDeleteCategoryTree(category.id),"btn-ghost"));
  card.append(rootActions);cards.append(card);
 });
 root.append(cards);
 if(!rootRows.length){
  const empty=document.createElement("p");empty.className="admin-hierarchy-empty";
  empty.textContent="لا توجد أقسام رئيسية حتى الآن. يمكنك إضافة قسم جديد من الزر أعلاه.";
  root.append(empty);
 }
}
function categoryServiceCountAdmin(category){
 const childIds=adminCategoryRows.filter(c=>c.parent_id===category.id);
 return adminServiceRows.filter(s=>s.category_id===category.id).length+childIds.reduce((n,c)=>n+categoryServiceCountAdmin(c),0);
}
async function loadAdminCategories(){
 const root=$("adminCategories"),select=$("adminServiceCategory");if(!root)return;
 try{
  const rows=await adminCall("admin_list_categories");adminCategoryRows=Array.isArray(rows)?rows:[];
  [...adminSelectedCategoryIds].forEach(id=>{if(!adminCategoryRows.some(c=>c.id===id))adminSelectedCategoryIds.delete(id);});
  if(select){select.replaceChildren(new Option("اختر القسم",""));adminCategoryRows.forEach(c=>select.add(new Option(adminCategoryPath(c),c.id)));}
  populateAdminCategoryParentOptions($("adminCategoryId").value||null);
  if(adminCatalogRootId&&!adminCategoryRows.some(c=>c.id===adminCatalogRootId)){adminCatalogRootId=null;adminCatalogSelectedId=null;}
  renderAdminCatalogHierarchy();
 }catch(e){root.textContent=e.message;}
}
function adminCategoryImagePreview(path=null){const root=$("adminCategoryImagePreview");if(!root)return;root.replaceChildren();if(!path)return;const img=document.createElement("img");img.alt="الصورة الحالية للقسم";img.src=supabase.storage.from("service-media").getPublicUrl(path).data.publicUrl;root.append(img);}
$("adminCategoryImage")?.addEventListener("change",()=>{const file=$("adminCategoryImage").files?.[0];if(!file)return;const url=URL.createObjectURL(file);adminCategoryImagePreview();const img=document.createElement("img");img.alt="معاينة الصورة الجديدة";img.src=url;$("adminCategoryImagePreview").append(img);});
function resetAdminCategoryForm(){
 $("adminCategoryForm").reset();
 $("adminCategoryImage").value="";$("adminCategoryRemoveImage").checked=false;adminCategoryImagePreview();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;$("adminCategorySort").value=10;$("adminCategoryEditorTitle").textContent="إضافة قسم جديد";populateAdminCategoryParentOptions(null);
}
$("adminCategoryNewBtn")?.addEventListener("click",()=>{resetAdminCategoryForm();openOwnerEditor("adminCategoryEditor");$("adminCategoryName").focus({preventScroll:true});});
$("adminCategoryEditorClose")?.addEventListener("click",()=>{closeOwnerEditor("adminCategoryEditor");});
$("adminServiceEditorClose")?.addEventListener("click",()=>{closeOwnerEditor("adminServiceEditor");});
$("adminCategoryClear")?.addEventListener("click",()=>{
 $("adminCategoryForm").reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;
 populateAdminCategoryParentOptions(null);
});
function adminCategorySlugValue(){
 const field=$("adminCategorySlug");
 let slug=(field.value||"").trim().toLowerCase().replace(/\s+/g,"-");
 if(!/^[a-z0-9-]{2,80}$/.test(slug)){
  const english=($("adminCategoryNameEn").value||"").trim().toLowerCase()
   .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,55);
  slug=english.length>=2?english:"category-"+Date.now().toString(36);
  field.value=slug;
 }
 return slug;
}
function adminCategorySaveFeedback(message,type="info"){
 const form=$("adminCategoryForm");if(!form)return;
 let status=$("adminCategorySaveFeedback");
 if(!status){status=document.createElement("div");status.id="adminCategorySaveFeedback";status.className="admin-save-feedback";status.setAttribute("role","status");form.querySelector(".admin-editor-actions")?.before(status);}
 status.textContent=message;status.dataset.state=type;status.hidden=false;
}
$("adminCategoryForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const form=e.currentTarget;
 const btn=e.submitter||form.querySelector('button[type="submit"]');
 if(btn?.disabled)return;
 const slug=adminCategorySlugValue();
 if(!form.reportValidity())return;
 const originalLabel=btn?.textContent||"حفظ القسم";
 if(btn){btn.disabled=true;btn.textContent="جاري الحفظ...";}
 adminCategorySaveFeedback("جاري حفظ بيانات القسم وربطه بالقسم الأعلى...","loading");
 try{
  const savedId=await adminCall("admin_save_category",{
   p_category_id:$("adminCategoryId").value||null,
   p_name_ar:$("adminCategoryName").value.trim(),
   p_name_en:$("adminCategoryNameEn").value.trim(),
   p_description_ar:$("adminCategoryDescription").value.trim(),
   p_slug:slug,
   p_sort_order:Number($("adminCategorySort").value||0),
   p_is_active:$("adminCategoryActive").checked,
   p_parent_id:$("adminCategoryParent").value||null
  });
  const imageFile=$("adminCategoryImage").files?.[0];
  if(imageFile){if(imageFile.size>5*1024*1024)throw new Error("صورة القسم أكبر من 5 ميجابايت.");if(!["image/png","image/jpeg","image/webp"].includes(imageFile.type))throw new Error("صيغة الصورة غير مدعومة.");const ext=imageFile.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"");if(!ext)throw new Error("تعذر تحديد امتداد الصورة.");const path=savedId+"/category-cover."+ext;const {error}=await supabase.storage.from("service-media").upload(path,imageFile,{upsert:true,contentType:imageFile.type});if(error)throw error;await adminCall("admin_set_category_image",{p_category_id:savedId,p_image_path:path});}
  else if($("adminCategoryRemoveImage").checked){await adminCall("admin_set_category_image",{p_category_id:savedId,p_image_path:null});}
  adminCategorySaveFeedback("تم الحفظ بنجاح ✓","success");
  adminNotice("تم حفظ القسم بنجاح وربطه بمكانه في شجرة الأقسام.");
  await Promise.all([loadAdminCategories(),loadServices()]);
  if($("adminCatalogModal")&&!$("adminCatalogModal").hidden)renderAdminCatalogModal();
  setTimeout(()=>closeOwnerEditor("adminCategoryEditor"),650);
  form.reset();$("adminCategoryId").value="";$("adminCategoryActive").checked=true;
  populateAdminCategoryParentOptions(null);
 }catch(err){
  const raw=err?.message||String(err);
  const friendly=raw.includes("invalid_category")
   ?"تعذر الحفظ: راجع اسم القسم ومعرّف القسم. تم إنشاء معرّف تلقائي إذا كان المعرف غير صالح."
   :raw.includes("duplicate")||raw.includes("unique")
    ?"معرّف القسم مستخدم بالفعل. غيّره إلى معرّف آخر ثم حاول الحفظ."
    :raw.includes("permission_denied")
     ?"حسابك لا يملك صلاحية إدارة الأقسام."
     :"فشل الحفظ: "+raw;
  adminCategorySaveFeedback(friendly,"error");
  adminNotice(friendly,true);
 }finally{
  if(btn){btn.disabled=false;btn.textContent=originalLabel;}
 }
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

async function loadAdminManualPayments(){
 const root=$("adminManualPayments");if(!root)return;root.textContent="جاري تحميل التحويلات...";
 try{
  const data=await adminCall("admin_list_manual_payments");
  if(!data?.length){root.textContent="لا توجد تحويلات حتى الآن.";return;}
  const rows=data.map(p=>{
   const amount=document.createElement("input");amount.type="number";amount.min="0.01";amount.step="0.01";amount.value=String(p.claimed_amount);amount.style.maxWidth="100px";
   const actions=document.createElement("div");actions.className="admin-actions";
   const proof=document.createElement("button");proof.type="button";proof.textContent="عرض الإيصال";
   proof.addEventListener("click",async()=>{const {data:d,error}=await supabase.storage.from("manual-payment-proofs").createSignedUrl(p.proof_path,120);if(error)adminNotice(error.message,true);else window.open(d.signedUrl,"_blank","noopener");});actions.append(proof);
   if(p.status==="pending"){
    const approve=document.createElement("button");approve.type="button";approve.textContent="تأكيد التحويل";
    approve.addEventListener("click",async()=>{approve.disabled=true;try{const r=await adminCall("admin_review_manual_payment",{p_request_id:p.id,p_decision:"approve",p_received_amount:Number(amount.value),p_note:"تمت مراجعة التحويل يدويًا"});adminNotice("تم تأكيد استلام "+r.received_amount+" "+p.currency+" واعتماد "+r.applied_to_order+" للطلب. "+(Number(r.wallet_credit)>0?"تم إضافة "+r.wallet_credit+" "+p.currency+" إلى رصيد رقم "+p.payer_phone+".":"لا توجد زيادة أو دفعة جزئية لإضافتها للمحفظة."));await Promise.all([loadAdminManualPayments(),loadAdminOrders()]);}catch(e){adminNotice(e.message,true);approve.disabled=false;}}); 
    const reject=document.createElement("button");reject.type="button";reject.textContent="رفض التحويل";
    reject.addEventListener("click",async()=>{reject.disabled=true;try{await adminCall("admin_review_manual_payment",{p_request_id:p.id,p_decision:"reject",p_received_amount:null,p_note:"لم يتم تأكيد التحويل"});adminNotice("تم رفض إثبات التحويل.");await loadAdminManualPayments();}catch(e){adminNotice(e.message,true);reject.disabled=false;}});
    actions.append(amount,approve,reject);
   }else{amount.disabled=true;actions.append(amount);}
   return [p.order_number,p.service_name,p.payer_phone,p.payment_method==="instapay"?"إنستا باي":"فودافون كاش",p.expected_amount+" "+p.currency,p.claimed_amount+" "+p.currency,p.status==="pending"?"بانتظار المراجعة":p.status==="approved"?"تم التأكيد":"مرفوض",new Date(p.created_at).toLocaleString("ar-EG"),actions];
  });
  root.replaceChildren(table(["رقم الطلب","الخدمة","رقم التحويل","الوسيلة","المطلوب","المعلن","الحالة","التاريخ","إجراء"],rows));
 }catch(e){root.textContent="تعذر تحميل التحويلات: "+(e.message||e);}
}
$("adminDepositsRefresh")?.addEventListener("click",()=>void loadAdminDeposits());
async function loadAdminOverviewDeposits(){
 const root=$("adminOverviewDeposits");if(!root)return;
 root.textContent="جاري تحميل طلبات الإيداع...";
 try{
  const data=await adminCall("admin_list_deposits");
  const pending=data.filter(d=>d.status==="pending");
  if(!pending.length){root.textContent="لا توجد إيداعات معلّقة حاليًا.";return;}
  const rows=pending.map(d=>{
   const row=document.createElement("div");row.className="admin-stat";
   const name=document.createElement("b");name.textContent=d.customer_name||d.customer_email||"عميل";
   const detail=document.createElement("span");detail.textContent=Number(d.amount).toLocaleString("ar-EG")+" "+d.currency+" · "+d.payment_method+" · "+new Date(d.created_at).toLocaleString("ar-EG");
   row.append(name,detail);return row;
  });
  root.replaceChildren(...rows);
 }catch(e){root.textContent="تعذر تحميل الإيداعات: "+(e.message||e);}
}
$("adminOverviewFinanceBtn")?.addEventListener("click",()=>{showAdminPanel("finance");void loadAdminDeposits();});
async function loadAdminDeposits(){
 const root=$("adminDeposits");if(!root)return;root.replaceChildren();
 const statusLabel=$("adminDepositsStatus");if(statusLabel)statusLabel.textContent="جاري تحديث طلبات الإيداع...";
 try{
  const data=await adminCall("admin_list_deposits");
  if(!data.length){root.textContent="لا توجد طلبات إيداع.";if(statusLabel)statusLabel.textContent="لا توجد طلبات مسجلة.";return;}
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
  root.append(table(["العميل","المبلغ","الوسيلة","الحالة","التاريخ","إجراء"],rows));if(statusLabel)statusLabel.textContent="تم تحديث القائمة · "+data.length.toLocaleString("ar-EG")+" طلب";
 }catch(e){root.textContent=e.message;if(statusLabel)statusLabel.textContent="تعذر تحديث الإيداعات: "+(e.message||e);}
}
$("adminStaffForm")?.addEventListener("submit",async(e)=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;
 try{
  const permissions={};document.querySelectorAll(".admin-permissions input").forEach(c=>permissions[c.value]=c.checked);if($("staffRole").value==="technician")permissions["orders.manage"]=true;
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

async function loadAdminLoyaltySettings(){
 const root=$("adminLoyaltyStatus");if(!root)return;
 try{const rows=await adminCall("owner_list_loyalty_settings");const s=rows?.[0];if(!s)throw new Error("لا توجد إعدادات.");
 $("loyaltyEnabled").checked=s.is_enabled;$("loyaltyRate").value=String(s.points_per_egp);$("loyaltyMinimum").value=String(s.minimum_order_egp);
 root.textContent=s.is_enabled?"برنامج الولاء مفعّل. النقاط تُضاف بعد اكتمال طلب EGP مؤهل.":"برنامج الولاء متوقف؛ لن تُحتسب نقاط حتى تفعيله.";
 }catch(e){root.textContent="تعذر تحميل إعدادات الولاء: "+e.message;}
}
$("adminLoyaltyForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const b=e.submitter;b.disabled=true;
 try{await adminCall("owner_set_loyalty_settings",{p_enabled:$("loyaltyEnabled").checked,p_points_per_egp:Number($("loyaltyRate").value),p_minimum_order_egp:Number($("loyaltyMinimum").value)});
 adminNotice("تم حفظ إعدادات الولاء. التغييرات تطبق على الطلبات التي تكتمل بعد الحفظ.");await loadAdminLoyaltySettings();
 }catch(err){adminNotice("تعذر حفظ إعدادات الولاء: "+err.message,true);}finally{b.disabled=false;}
});
function dateForInput(value){if(!value)return "";const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
async function loadAdminPassports(){
 const root=$("adminPassports");if(!root)return;root.textContent="جاري تحميل السجلات...";
 try{const rows=await adminCall("owner_list_service_passports");root.replaceChildren();
 if(!rows?.length){root.textContent="لا توجد سجلات حتى الآن.";return;}
 root.append(table(["العميل","السجل","النوع","الحالة","البداية","الانتهاء","إجراء"],rows.map(p=>{
  const edit=document.createElement("button");edit.type="button";edit.textContent="تعديل";
  edit.addEventListener("click",()=>{
   $("passportRecordId").value=p.id;$("passportCustomerId").value=p.customer_id;$("passportOrderId").value=p.order_id||"";
   $("passportKind").value=p.service_kind;$("passportTitle").value=p.title;$("passportReference").value=p.reference_code||"";
   $("passportStatus").value=p.status;$("passportStart").value=dateForInput(p.started_at);$("passportExpiry").value=dateForInput(p.expires_at);
   $("passportCustomerNote").value=p.customer_note||"";$("passportOwnerNote").value=p.owner_note||"";
   $("adminPassportForm").scrollIntoView({behavior:"smooth",block:"center"});
  });
  return [p.customer_name||p.customer_email||p.customer_id,p.title,p.service_kind,p.status,p.started_at?new Date(p.started_at).toLocaleString("ar-EG"):"—",p.expires_at?new Date(p.expires_at).toLocaleString("ar-EG"):"—",edit];
 })));
 }catch(e){root.textContent="تعذر تحميل السجلات: "+e.message;}
}
$("adminPassportForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const b=e.submitter;b.disabled=true;
 try{
  const parseDate=id=>$(id).value?new Date($(id).value).toISOString():null;
  await adminCall("owner_upsert_service_passport",{p_id:$("passportRecordId").value||null,p_customer_id:$("passportCustomerId").value.trim(),p_order_id:$("passportOrderId").value.trim()||null,p_service_kind:$("passportKind").value,p_title:$("passportTitle").value.trim(),p_reference_code:$("passportReference").value.trim()||null,p_status:$("passportStatus").value,p_started_at:parseDate("passportStart"),p_expires_at:parseDate("passportExpiry"),p_customer_note:$("passportCustomerNote").value.trim()||null,p_owner_note:$("passportOwnerNote").value.trim()||null});
  adminNotice("تم حفظ سجل العميل.");$("adminPassportForm").reset();$("passportRecordId").value="";await loadAdminPassports();
 }catch(err){adminNotice("تعذر حفظ السجل: "+err.message,true);}finally{b.disabled=false;}
});
async function loadTechnicianWorkspace(){
 const assignedRoot=$("adminTechnicianAssignments"),mineRoot=$("technicianMyOrders");
 if(mineRoot){mineRoot.textContent="جاري تحميل مهام حسابك...";try{const mine=await adminCall("technician_my_orders");mineRoot.replaceChildren();if(!mine?.length)mineRoot.textContent="لا توجد مهام مسندة إلى حسابك.";else mineRoot.append(table(["رقم الطلب","الخدمة","الجهاز","العميل","الحالة","ملاحظة التكليف"],mine.map(o=>[o.order_number,o.service_name,o.device_model||"—",o.customer_name||"—",statusLabel(o.status),o.assignment_note||"—"])));}catch(e){mineRoot.textContent="لا توجد صلاحية فني أو تعذر تحميل المهام: "+e.message;}}
 if(!assignedRoot)return;
 assignedRoot.textContent="جاري تحميل الطلبات والفنيين...";
 try{
  const [orders,staff]=await Promise.all([adminCall("admin_list_orders"),adminCall("owner_list_technicians")]);
  const eligible=(staff||[]).filter(s=>s.is_active&&(s.role==="technician"||s.role==="support"||s.role==="manager"||s.permissions?.["orders.manage"]));
  if(!orders?.length){assignedRoot.textContent="لا توجد طلبات مسجلة.";return;}
  const rows=orders.map(o=>{
   const select=document.createElement("select");select.add(new Option("اختر فنيًا",""));
   eligible.forEach(t=>select.add(new Option((t.display_name||t.email)+" · "+t.role,t.user_id)));
   const assign=document.createElement("button");assign.type="button";assign.textContent="إسناد الطلب";
   assign.addEventListener("click",async()=>{if(!select.value){adminNotice("اختر فنيًا لديه صلاحية إدارة الطلبات.",true);return;}assign.disabled=true;try{await adminCall("owner_assign_technician",{p_order_id:o.id,p_technician_id:select.value,p_note:"تكليف من مساحة المالك"});adminNotice("تم إسناد الطلب للفني.");}catch(e){adminNotice("تعذر الإسناد: "+e.message,true);}finally{assign.disabled=false;}});
   const actions=document.createElement("div");actions.className="admin-actions";actions.append(select,assign);
   return [o.order_number,o.service_name,o.customer_name||o.customer_email,o.status,actions];
  });
  assignedRoot.replaceChildren(table(["الطلب","الخدمة","العميل","الحالة","توزيع"],rows));
  if(!eligible.length)assignedRoot.append(document.createTextNode(" لا يوجد موظف نشط بصلاحية orders.manage؛ أضف فنيًا وفعّل الصلاحية أولًا."));
 }catch(e){assignedRoot.textContent="تعذر تحميل مساحة التوزيع: "+e.message;}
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

async function loadAdminProfitSummary(){
 const root=$("adminProfitSummary");if(!root)return;
 root.textContent="جاري حساب الأرباح...";
 try{
  const data=await adminCall("admin_finance_summary");
  const items=[
   ["الطلبات المكتملة",data.orders_count],
   ["طلبات بلا تكلفة مسجلة",data.orders_with_unknown_cost]
  ];
  (data.by_currency||[]).forEach(row=>{
   items.push(["الإيرادات · "+row.currency,Number(row.revenue||0).toLocaleString("ar-EG")+" "+row.currency]);
   items.push(["التكاليف · "+row.currency,Number(row.cost||0).toLocaleString("ar-EG")+" "+row.currency]);
   items.push(["الربح الإجمالي · "+row.currency,Number(row.gross_profit||0).toLocaleString("ar-EG")+" "+row.currency]);
  });
  root.replaceChildren();
  items.forEach(([label,value])=>{const card=document.createElement("div");card.className="admin-stat";const b=document.createElement("b");b.textContent=String(value??0);const span=document.createElement("span");span.textContent=label;card.append(b,span);root.append(card);});
 }catch(error){root.textContent="تعذر تحميل حساب الأرباح: "+(error.message||error);}
}
async function loadAdminCustomers(){
 const root=$("adminCustomers");root.replaceChildren();
 try{const data=await adminCall("admin_list_customers");if(!data.length){root.textContent="لا يوجد عملاء.";return;}
 root.append(table(["البريد","الاسم","الهاتف","الحالة","معرّف الحساب","تاريخ التسجيل"],data.map(c=>[c.email,c.display_name,c.phone,c.account_status,c.user_id,new Date(c.created_at).toLocaleDateString("ar-EG")])));}
 catch(e){root.textContent=e.message;}
}
$("adminRefreshBtn")?.addEventListener("click",refreshAdmin);

async function openTechnicianPortal(){
 const site=$("view-site"),owner=$("view-owner"),login=$("view-owner-login"),portal=$("view-technician");
 if(!currentUser){if(portal)portal.style.display="none";site.style.display="";openAuth("login");return;}
 try{
  const rows=await adminCall("technician_my_orders");
  site.style.display="none";owner.style.display="none";login.style.display="none";portal.style.display="";
  const root=$("techPortalOrders");root.replaceChildren();
  if(!rows?.length){root.textContent="لا توجد مهام مسندة لحسابك حاليًا.";return;}
  root.append(table(["رقم الطلب","الخدمة","الجهاز","العميل","الحالة","ملاحظة"],rows.map(o=>{
   const status=document.createElement("select");
   [["in_progress","قيد التنفيذ"],["waiting_customer","بانتظار العميل"],["completed","مكتمل"]].forEach(([v,t])=>status.add(new Option(t,v)));
   status.value=["in_progress","waiting_customer","completed"].includes(o.status)?o.status:"in_progress";
   const save=document.createElement("button");save.type="button";save.textContent="حفظ الحالة";
   save.addEventListener("click",async()=>{save.disabled=true;try{await adminCall("technician_update_assigned_order_status",{p_order_id:o.order_id,p_status:status.value,p_note:"تحديث من مساحة الفني"});adminNotice("تم تحديث الطلب.");await openTechnicianPortal();}catch(e){alert("تعذر تحديث الطلب: "+e.message);save.disabled=false;}});
   const action=document.createElement("div");action.className="admin-actions";action.append(status,save);
   return [o.order_number,o.service_name,o.device_model||"—",o.customer_name||"—",statusLabel(o.status),action];
  })));
 }catch(e){if(portal)portal.style.display="none";site.style.display="";openAuth("login");console.warn("Technician portal access:",e);}
}
$("techRefreshBtn")?.addEventListener("click",()=>void openTechnicianPortal());
$("techLogoutBtn")?.addEventListener("click",async()=>{await supabase.auth.signOut({scope:"local"});currentUser=null;location.hash="";$("view-technician").style.display="none";$("view-site").style.display="";});

function isOwnerWorkspaceRoute(){
 return location.hash==="#owner" || location.hash==="#owner-login" || new URLSearchParams(location.search).get("workspace")==="owner";
}
function showOwnerLogin(text=""){
 const login=$("view-owner-login");
 if(login){login.hidden=false;login.style.display="";}
 $("view-site").style.display="none";
 $("view-owner").style.display="none";
 const feedback=$("ownerLoginMessage");
 if(feedback&&text){feedback.className="owner-auth-feedback";feedback.textContent=text;}
}
async function openOwnerWorkspace(){
 if(ownerWorkspaceOpening)return;
 ownerWorkspaceOpening=true;
 $("view-owner").style.display="none";
 if(!currentUser){showOwnerLogin();ownerWorkspaceOpening=false;return;}
 try{
  const {error:ownerError}=await supabase.rpc("owner_security_get_sessions");
  if(ownerError)throw new Error("هذا الحساب لا يملك صلاحية المالك. استخدم حساب المالك المعتمد.");
  await adminCall("admin_dashboard_summary");
  $("view-owner-login").hidden=true;
  $("view-owner-login").style.display="none";
  $("view-site").style.display="none";
  $("view-owner").style.display="";
  const saved=readAdminWorkspaceState();
  if(Array.isArray(saved.selectedServiceIds)){adminSelectedServiceIds.clear();saved.selectedServiceIds.forEach(id=>adminSelectedServiceIds.add(id));}
  if(Array.isArray(saved.selectedCategoryIds)){adminSelectedCategoryIds.clear();saved.selectedCategoryIds.forEach(id=>adminSelectedCategoryIds.add(id));}
  showAdminPanel(saved.panel&&adminTitles[saved.panel]?saved.panel:"overview");
  await refreshAdmin();
  const restored=readAdminWorkspaceState();
  if(restored.catalogOpen&&restored.catalogRootId&&adminCategoryRows.some(c=>c.id===restored.catalogRootId)){
   adminCatalogRootId=restored.catalogRootId;
   adminCatalogSelectedId=adminCategoryRows.some(c=>c.id===restored.catalogSelectedId)?restored.catalogSelectedId:restored.catalogRootId;
   $("adminCatalogModal").hidden=false;document.body.classList.add("admin-modal-open");renderAdminCatalogModal();
   if(Number.isFinite(restored.catalogScrollTop))requestAnimationFrame(()=>{$("adminCatalogModal").scrollTop=restored.catalogScrollTop;adminUpdateScrollRail();});
  }
  if(Number.isFinite(restored.scrollY))requestAnimationFrame(()=>window.scrollTo({top:restored.scrollY,behavior:"instant"}));
  if((saved.panel||"overview")==="security")await loadOwnerSecurityCenter();
 }catch(error){
  $("view-owner").style.display="none";
  showOwnerLogin(String(error?.message||"تعذر التحقق من صلاحية المالك."));
  console.warn("Unlocly owner access denied",error);
 }finally{ownerWorkspaceOpening=false;}
}
function handleOwnerWorkspaceNavigation(){
 if(location.hash==="#technician"){if(currentUser)void openTechnicianPortal();else{ $("view-site").style.display="";$("view-technician").style.display="none";openAuth("login");}return;}
 $("view-technician").style.display="none";
 if(isOwnerWorkspaceRoute()){
  if(currentUser)void openOwnerWorkspace();else showOwnerLogin();
  return;
 }
 $("view-owner-login").hidden=true;
 $("view-owner-login").style.display="none";
 $("view-site").style.display="";
 $("view-owner").style.display="none";
}
window.addEventListener("hashchange",handleOwnerWorkspaceNavigation);
window.addEventListener("popstate",handleOwnerWorkspaceNavigation);
if(isOwnerWorkspaceRoute()){if(currentUser)void openOwnerWorkspace();else showOwnerLogin();}else if(location.hash==="#technician"){if(currentUser)void openTechnicianPortal();}
window.addEventListener("pagehide",()=>saveAdminWorkspaceState({scrollY:window.scrollY}));
window.addEventListener("pageshow",event=>{
 if(event.persisted&&isOwnerWorkspaceRoute()){
  const state=readAdminWorkspaceState();if(state.panel)showAdminPanel(state.panel);
  if(Number.isFinite(state.scrollY))window.scrollTo({top:state.scrollY,behavior:"instant"});
 }
});
window.addEventListener("scroll",()=>{if(isOwnerWorkspaceRoute())saveAdminWorkspaceState({scrollY:window.scrollY});},{passive:true});

function adminActiveScrollTarget(){
 const modal=$("adminCatalogModal");
 return modal&&!modal.hidden?modal:document.scrollingElement||document.documentElement;
}
function adminScrollMetrics(){
 const target=adminActiveScrollTarget();
 const isPage=target===document.scrollingElement||target===document.documentElement;
 const viewport=isPage?window.innerHeight:target.clientHeight;
 const full=isPage?Math.max(document.documentElement.scrollHeight,document.body.scrollHeight):target.scrollHeight;
 const top=isPage?window.scrollY:target.scrollTop;
 return {target,isPage,viewport,full,top,max:Math.max(0,full-viewport)};
}
function adminScrollToPosition(value){
 const m=adminScrollMetrics(),top=Math.max(0,Math.min(m.max,value));
 if(m.isPage)window.scrollTo({top,behavior:"auto"});else m.target.scrollTo({top,behavior:"auto"});
}
function adminUpdateScrollRail(){
 const rail=$("adminScrollRail"),track=$("adminScrollTrack"),thumb=$("adminScrollThumb");
 if(!rail||!track||!thumb)return;
 const m=adminScrollMetrics(),trackHeight=track.clientHeight;
 const ratio=m.full>0?Math.min(1,m.viewport/m.full):1;
 const thumbHeight=Math.max(28,Math.min(trackHeight,trackHeight*ratio));
 const maxThumb= Math.max(0,trackHeight-thumbHeight);
 const top=m.max?maxThumb*(m.top/m.max):0;
 thumb.style.height=thumbHeight+"px";thumb.style.top=top+"px";
 track.setAttribute("aria-valuenow",String(m.max?Math.round(100*m.top/m.max):0));
 rail.classList.toggle("is-scrollable",m.max>0);
}
function adminScrollBy(direction){
 const m=adminScrollMetrics();adminScrollToPosition(m.top+direction*Math.max(180,m.viewport*.72));
}
$("adminScrollUp")?.addEventListener("click",()=>adminScrollBy(-1));
$("adminScrollDown")?.addEventListener("click",()=>adminScrollBy(1));
$("adminScrollTrack")?.addEventListener("click",event=>{
 if(event.target===$("adminScrollThumb"))return;
 const rect=event.currentTarget.getBoundingClientRect(),fraction=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
 const m=adminScrollMetrics();adminScrollToPosition(fraction*m.max);
});
$("adminScrollTrack")?.addEventListener("keydown",event=>{
 if(event.key==="ArrowUp"||event.key==="ArrowDown"){event.preventDefault();adminScrollBy(event.key==="ArrowUp"?-1:1);}
 if(event.key==="Home"){event.preventDefault();adminScrollToPosition(0);}
 if(event.key==="End"){event.preventDefault();adminScrollToPosition(adminScrollMetrics().max);}
});
(()=>{
 const track=$("adminScrollTrack"),thumb=$("adminScrollThumb");if(!track||!thumb)return;
 let dragging=false,startY=0,startTop=0;
 thumb.addEventListener("pointerdown",event=>{
  dragging=true;startY=event.clientY;startTop=thumb.offsetTop;thumb.setPointerCapture(event.pointerId);event.preventDefault();
 });
 thumb.addEventListener("pointermove",event=>{
  if(!dragging)return;
  const trackHeight=track.clientHeight,thumbHeight=thumb.offsetHeight,maxThumb=Math.max(1,trackHeight-thumbHeight);
  const next=Math.max(0,Math.min(maxThumb,startTop+event.clientY-startY));
  adminScrollToPosition((next/maxThumb)*adminScrollMetrics().max);
 });
 const stop=()=>{dragging=false;};
 thumb.addEventListener("pointerup",stop);thumb.addEventListener("pointercancel",stop);
})();
window.addEventListener("scroll",adminUpdateScrollRail,{passive:true});
window.addEventListener("resize",adminUpdateScrollRail);
$("adminCatalogModal")?.addEventListener("scroll",()=>{
 const modal=$("adminCatalogModal");
 saveAdminWorkspaceState({catalogScrollTop:modal.scrollTop});
 adminUpdateScrollRail();
},{passive:true});
// Keep the page and the dialog as two independent native scroll areas.
// Wheel events over the dialog scroll its own content; events on the dimmed page
// continue to scroll the owner workspace behind the fixed dialog.
document.addEventListener("keydown",event=>{
 const modal=$("adminCatalogModal");
 if(!modal||modal.hidden)return;
 if(["ArrowDown","ArrowUp","PageDown","PageUp","Home","End"].includes(event.key)){
  const active=document.activeElement;
  if(active&&/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(active.tagName))return;
  const amount=Math.max(140,modal.clientHeight*.72);
  if(event.key==="ArrowDown")modal.scrollTop+=70;
  if(event.key==="ArrowUp")modal.scrollTop-=70;
  if(event.key==="PageDown")modal.scrollTop+=amount;
  if(event.key==="PageUp")modal.scrollTop-=amount;
  if(event.key==="Home")modal.scrollTop=0;
  if(event.key==="End")modal.scrollTop=modal.scrollHeight;
  event.preventDefault();
 }
});
if("MutationObserver"in window&&$("adminCatalogModal")){
 new MutationObserver(()=>{
  const modal=$("adminCatalogModal");
  if(modal.hidden)saveAdminWorkspaceState({catalogOpen:false});
  adminUpdateScrollRail();
 }).observe($("adminCatalogModal"),{attributes:true,attributeFilter:["hidden"]});
}
requestAnimationFrame(adminUpdateScrollRail);

