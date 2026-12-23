<script setup>
import { computed, ref, watch } from "vue";
import { useFinanceNotices } from "@/stores/financeNotices";
import { useRoute } from "vue-router";
import { CirclePlus, CircleMinus, X, Wallet, Banknote, Landmark, ChevronDown, ChevronRight } from "lucide-vue-next";
import { financeApi as api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { FARM_ADMIN, SUPER_ADMIN, FINANCE_STAFF } from "@/constants/roles";
import { todayInBangkok, fmtDate, apiMessage } from "@/composables/houseUtils";

const auth = useAuthStore();
const route = useRoute();
const notices = useFinanceNotices();
const day = ref(/^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : todayInBangkok());
const monthly = ref(!route.query.date && /^\d{4}-\d{2}$/.test(route.query.month));
const chosenMonth = ref(monthly.value ? route.query.month : day.value.slice(0,7));
const month = computed(() => monthly.value ? chosenMonth.value : day.value.slice(0,7));
function togglePeriod() {
  if (monthly.value) {
    const today = todayInBangkok();
    day.value = today.startsWith(chosenMonth.value) ? today : chosenMonth.value + "-01";
  } else chosenMonth.value = day.value.slice(0,7) || todayInBangkok().slice(0,7);
  monthly.value = !monthly.value;
}
let target = Number(route.query.record);
const rows = ref([]), categories = ref([]), query = ref("");
const tab = ref("ALL");
watch(() => route.query.tab, value => {
  tab.value = ["INCOME", "EXPENSE"].includes(value) ? value : "ALL";
}, { immediate: true });
const tabs = { ALL:"ทั้งหมด", INCOME:"รายรับ", EXPENSE:"รายจ่าย", PENDING:"รออนุมัติ", APPROVED:"ยกเลิกแล้ว" };
const canReview = computed(() =>
  auth.userRole === FARM_ADMIN ||
  (auth.userRole === SUPER_ADMIN && auth.inspectionVerified && !!auth.currentFarmId)
);
const editable = computed(() => canReview.value || auth.userRole === FINANCE_STAFF);
const busy = ref(false), loading = ref(false), error = ref(""), notice = ref("");
const modal = ref(), categoryModal = ref(), draft = ref({}), selected = ref(null);
const newName = ref(""), categoryError = ref(""), action = ref(""), reason = ref("");
const money = n => Number(n).toLocaleString("th-TH",{minimumFractionDigits:2,maximumFractionDigits:2});
const choices = computed(() => categories.value.filter(c => c.kind === draft.value.kind));
const visibleRows = computed(() => monthly.value ? rows.value : rows.value.filter(r => r.date === day.value));
const totals = computed(() => {
  const cents = [0,0];
  for (const row of visibleRows.value) if(row.status !== "APPROVED")
    cents[row.kind === "INCOME" ? 0 : 1] += Math.round(row.amount * 100);
  return [...cents,cents[0]-cents[1]].map(n => money(n/100));
});
const pendingCount = computed(() =>
  visibleRows.value.filter(row => row.status === "PENDING").length
);
const filtered = computed(() => visibleRows.value.filter(r =>
  (tab.value === "ALL" || tab.value === r.status || (r.status !== "APPROVED" && tab.value === r.kind))
  && [r.name,r.party,r.reference,r.details].join(" ").toLowerCase().includes(query.value.trim().toLowerCase())));
let revision = 0, liveRequest = 0, liveApplied = false;
async function load() {
  const seq = ++revision;
  liveApplied = false;
  loading.value = true;
  error.value = "";
  rows.value = [];
  categories.value = [];
  try {
    if(!month.value) return;
    const [records,cats] = await Promise.all([api.list(month.value),api.categories()]);
    if(seq === revision) { if (!liveApplied) rows.value = records.data; categories.value = cats.data;
      if (target) {
        const record = rows.value.find(r => r.id === target);
        target = 0;
        if (record) open(record);
        else notice.value = "ไม่พบรายการที่เลือก";
      }
    }
  } catch(e) {
    if(seq === revision) error.value = apiMessage(e,"โหลดข้อมูลการเงินไม่สำเร็จ");
  } finally { if(seq === revision) loading.value = false; }
}
watch([month,()=>auth.effectiveFarmId],async ()=>{
  modal.value?.close(); categoryModal.value?.close(); notice.value=""; await load();
},{immediate:true});

// Background updates leave open entry forms and category selections intact.
watch(() => notices.change, async () => {
  const seq = revision, request = ++liveRequest;
  if (!month.value) return;
  try {
    const { data } = await api.list(month.value);
    if (seq !== revision || request !== liveRequest) return;
    liveApplied = true;
    rows.value = data;
    if (selected.value && modal.value?.open && !busy.value) {
      const latest = data.find(row => row.id === selected.value.id);
      if (latest && latest.status !== selected.value.status) {
        selected.value = latest;
        action.value = reason.value = "";
      }
    }
  } catch {
    if (seq === revision) notice.value = "อัปเดตรายการไม่สำเร็จ";
  }
});

const formKey = ref(0);
function pick(event) {
  if (event.target.selectedOptions[0].dataset.add) {
    event.target.value = draft.value.name;
    newName.value = categoryError.value = "";
    categoryModal.value.showModal();
  } else draft.value.name = event.target.value;
}
function open(row,kind) {
  formKey.value++;
  selected.value = row;
  action.value = reason.value = error.value = notice.value = "";

  const today = todayInBangkok();
  draft.value = {kind,name:"",payment:"CASH",date:!monthly.value ? day.value : today.startsWith(month.value)?today:month.value+"-01"};
  modal.value.showModal();
}
async function addCategory() {
  const name = newName.value.trim().replace(/\s+/g," ");
  if(!name || busy.value) return;
  busy.value = true;
  try {
    const {data} = await api.addCategory({name,kind:draft.value.kind});
    categories.value.push(data);
    draft.value.name = data.name;
    categoryModal.value.close();
  } catch(e) { categoryError.value = apiMessage(e,"เพิ่มหมวดหมู่ไม่สำเร็จ"); }
  finally { busy.value = false; }
}
async function save() {
  if(busy.value) return;
  busy.value = true;
  error.value = "";
  const d = draft.value;
  try {
    if(selected.value) {
      await api.cancel(selected.value.id,{status:action.value,reason:reason.value.trim()});
      notice.value = {DIRECT:"ยกเลิกรายการแล้ว",DIRECT_PENDING:"ยกเลิกรายการแล้ว",PENDING:"ส่งคำขอแล้ว",APPROVED:"ยกเลิกรายการแล้ว",REJECTED:"ปฏิเสธคำขอแล้ว"}[action.value];
    } else {
      const {kind,name,...body} = d;
      await api.create({...body,category:{kind,name}});
      notice.value="บันทึก"+tabs[kind]+"สำเร็จ";
      query.value=""; tab.value="ALL";
    }
    modal.value.close();
    const previousMonth = month.value;
    if (!selected.value) {
      day.value = d.date;
      chosenMonth.value = d.date.slice(0,7);
    }
    if (previousMonth === month.value) await load();
  } catch(e) { error.value=apiMessage(e,"บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูล"); }
  finally { busy.value=false; }
}
</script>
<template>
<section class="ledger">
  <header><div><h1>รายรับ - รายจ่ายฟาร์ม</h1><div class="actions">
      <input v-if="monthly" aria-label="เดือนที่แสดง" type="month" v-model="chosenMonth" :max="todayInBangkok().slice(0,7)" />
      <input v-else aria-label="วันที่แสดง" type="date" v-model="day" :max="todayInBangkok()" />
      <button @click="togglePeriod">{{monthly ? 'ดูรายวัน' : 'ดูทั้งเดือน'}}</button>
    </div></div>
    <div class="actions" v-if="editable"><button v-for="kind in ['INCOME','EXPENSE']" :key="kind" :class="kind" :disabled="loading || busy || !month" @click="open(null,kind)">
      <component :is="kind==='INCOME'?CirclePlus:CircleMinus" :size="17"/>บันทึก{{tabs[kind]}}</button></div>
  </header>
  <div class="stats"><article v-for="(title,i) in ['รายรับ','รายจ่าย','เงินสุทธิ']" :key="title">
    <span class="flex items-center gap-2"><Wallet v-if="i===2" :size="17"/>{{title}}</span>
    <strong>{{loading || error && !rows.length ? '—' : totals[i]+' ฿'}}</strong></article></div>
  <p role="status">{{notice}}</p>
  <p class="err" v-if="error && !modal?.open">{{error}} <button @click="load">ลองอีกครั้ง</button></p>
  <article class="history">
    <header><h2>ประวัติรายการ</h2><input type="search" v-model="query" placeholder="ค้นหารายการ คู่ค้า เลขอ้างอิง" aria-label="ค้นหารายการ"/></header>
    <nav><button v-for="(label,key) in tabs" :key="key" :aria-pressed="tab===key" @click="tab=key">{{label}}
      <span v-if="key === 'PENDING' && canReview && pendingCount" class="pending-count" aria-live="polite">{{ pendingCount }}</span>
    </button></nav>
    <p v-if="loading">กำลังโหลด…</p><p v-else-if="!filtered.length && !error">{{monthly ? 'ไม่พบรายการในเดือนนี้' : 'ไม่พบรายการในวันที่เลือก'}}</p>
    <button class="row" v-for="r in filtered" :key="r.id" @click="open(r)">
      <small>{{fmtDate(r.date)}}</small><span>{{r.name}}<small>{{r.party || r.reference}}</small></span>
      <b :class="{red:r.kind==='EXPENSE',voided:r.status==='APPROVED'}">{{r.kind==='INCOME'?'+':'−'}}{{money(r.amount)}} ฿</b>
      <small>{{r.status==='REJECTED'?'ปฏิเสธการยกเลิก':tabs[r.status] || (r.kind==='INCOME'?'รับแล้ว':'จ่ายแล้ว')}}</small><ChevronRight :size="16"/>
    </button>
  </article>
  <dialog ref="modal" @cancel="busy && $event.preventDefault()" @close="error=''">
    <header><h2>{{selected?'รายละเอียดรายการ':'บันทึก'+tabs[draft.kind]}}</h2><button aria-label="ปิด" :disabled="busy" @click="modal.close()"><X :size="18"/></button></header>
    <form v-if="!selected" :key="formKey" @submit.prevent="save">
      <label class="wide">หมวดหมู่ *
        <span class="category-field"><select :key="draft.name" required :value="draft.name" @change="pick" :disabled="busy">
          <option disabled value="">เลือกหมวดหมู่</option>
          <option v-for="c in choices" :key="c.name">{{c.name}}</option>
        <option data-add="yes" value="__add_category__">＋ เพิ่มหมวดหมู่ใหม่</option></select><ChevronDown aria-hidden="true" :size="18"/></span>
      </label>
      <button v-if="!choices.length" class="wide add" type="button" :disabled="busy" @click="newName=''; categoryError=''; categoryModal.showModal()">＋ เพิ่มหมวดหมู่ใหม่</button>
      <label>{{draft.kind==='INCOME'?'ลูกค้า':'ผู้ขาย'}}<input v-model.trim="draft.party" maxlength="120"/></label>
      <label>จำนวนเงิน (บาท) *<input v-model="draft.amount" required type="number" min="0.01" max="999999999999.99" step="0.01" placeholder="0.00"/></label>
      <label>วันที่ *<input type="date" required v-model="draft.date" :max="todayInBangkok()"/></label>
      <label>เลขที่ใบเสร็จ / อ้างอิง<input maxlength="120" v-model.trim="draft.reference"/></label>
      <div class="wide">ช่องทางชำระเงิน<div class="actions">
        <button type="button" v-for="p in ['CASH','TRANSFER']" :key="p" :aria-pressed="draft.payment===p" @click="draft.payment=p">
          <component :is="p==='CASH'?Banknote:Landmark" :size="18"/>{{p==='CASH'?'เงินสด':'เงินโอน'}}</button></div></div>
      <label class="wide">รายละเอียด<textarea maxlength="500" v-model.trim="draft.details" rows="2"/></label>
      <button class="wide" :class="draft.kind" :disabled="busy">บันทึก{{tabs[draft.kind]}}</button>
    </form>
    <template v-else>
      <article class="summary"><b>{{tabs[selected.kind]}} · {{selected.name}} · {{money(selected.amount)}} ฿</b>
        <p>{{fmtDate(selected.date)}} · {{selected.payment==='CASH'?'เงินสด':'เงินโอน'}} · {{selected.party}}</p>
        <p>อ้างอิง {{selected.reference || '—'}} · {{selected.details}}</p>
        <small>บันทึกโดย {{selected.username}}</small>
      </article>
      <p v-if="selected.status==='APPROVED' && !selected.reviewer">ยกเลิกโดย {{selected.requester}} · {{selected.response || selected.reason}}
        <small>{{selected.reviewed_at}}</small></p>
      <p v-else-if="selected.status">{{tabs[selected.status] || 'ปฏิเสธการยกเลิก'}} · {{selected.requester}} ขอเพราะ {{selected.reason}}
        <small v-if="selected.reviewer">{{selected.reviewer}} · {{selected.reviewed_at}} {{selected.response}}</small></p>
      <div class="actions" v-if="editable && !action">
        <button v-if="!selected.status || selected.status==='REJECTED'" class="red" @click="action=canReview?'DIRECT':'PENDING'">{{canReview?'ยกเลิกรายการ':'ขอยกเลิกรายการ'}}</button>
        <button v-if="selected.status==='PENDING' && canReview && selected.requester===auth.user.username" class="red"
          @click="action='DIRECT_PENDING';reason=selected.reason">ยกเลิกรายการ</button>
        <template v-if="selected.status==='PENDING' && canReview && selected.requester!==auth.user.username">
          <button @click="action='REJECTED'">ปฏิเสธ</button><button class="INCOME" @click="action='APPROVED'">อนุมัติการยกเลิก</button>
        </template>
      </div>
      <form v-if="action" @submit.prevent="save">
        <p class="wide" v-if="action.startsWith('DIRECT')">เมื่อยืนยัน ยอด{{tabs[selected.kind]}}จะลดลง {{money(selected.amount)}} บาททันที</p>
        <label class="wide">{{action==='APPROVED'?'ยอด'+tabs[selected.kind]+'จะลดลง '+money(selected.amount)+' บาท · หมายเหตุ (ถ้ามี)':'เหตุผล *'}}
          <textarea v-model.trim="reason" maxlength="500" :required="action!=='APPROVED'"/></label>
        <button type="button" :disabled="busy" @click="action='';reason=''">กลับ</button>
        <button class="EXPENSE" :disabled="busy || (action!=='APPROVED' && !reason)">{{ {DIRECT:'ยืนยันยกเลิกรายการ',DIRECT_PENDING:'ยืนยันยกเลิกรายการ',PENDING:'ส่งคำขอ',REJECTED:'ยืนยันปฏิเสธ',APPROVED:'ยืนยันยกเลิกรายการ'}[action] }}</button>
      </form>
    </template>
    <p role="alert" class="err">{{error}}</p>
  </dialog>
  <dialog ref="categoryModal" @cancel="busy && $event.preventDefault()">
    <h2>เพิ่มหมวดหมู่{{tabs[draft.kind]}}</h2>
    <form @submit.prevent="addCategory"><label class="wide">ชื่อหมวดหมู่ *<input autofocus required v-model.trim="newName" maxlength="80"/></label>
      <button :disabled="busy" type="button" @click="categoryModal.close()">ยกเลิก</button>
      <button class="INCOME" :disabled="busy || !newName">เพิ่มหมวดหมู่</button></form>
    <p class="err" role="alert">{{categoryError}}</p>
  </dialog>
</section>
</template>
<style scoped>
.ledger{color:#252c20;font-size:14px;max-width:1160px;margin:auto;padding:clamp(10px,2vw,30px);--line:#e6dfcb;--green:#3b4a2a}
h1,h2,strong{font-weight:700}h1{font-size:1.45rem}h2{font-size:1.08rem}
header,.actions,nav{display:flex;gap:10px;align-items:center;flex-wrap:wrap}header{justify-content:space-between}
button,input,select,textarea{background:#fffef8;border:1px solid var(--line);border-radius:10px;padding:10px 12px;min-width:0}
button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;font-weight:500}
button:hover{filter:brightness(.96)}button:disabled{opacity:.55;cursor:default}
.INCOME,.EXPENSE,button[aria-pressed=true]{background:var(--green);color:white;border-color:transparent}.EXPENSE{background:#ba3a22}
.stats,form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:22px 0}
article{background:#f5efdf;border:1px solid var(--line);border-radius:16px;padding:18px}
strong{display:block;font-size:clamp(16px,2vw,25px);margin-top:9px;overflow-wrap:anywhere}
.stats article:first-child,b,.add{color:var(--green)}.stats article:nth-child(2),.red,.err{color:#b63a21}.stats article:last-child{background:var(--green);color:white}
.history{background:#fffdf7;padding:0;overflow:hidden}.history header,.history p{padding:18px}
nav{padding:0 14px;gap:3px}nav button,nav button[aria-pressed=true]{background:transparent;border:0;border-radius:0;color:#736e61}
nav button[aria-pressed=true]{color:var(--green);box-shadow:inset 0 -3px var(--green)}
.row{display:grid;grid-template-columns:1fr 1.7fr 1.3fr 1fr 18px;border:0;border-top:1px solid var(--line);border-radius:0;width:100%;text-align:left;font-weight:400;padding:16px;overflow-wrap:anywhere}
.row b{text-align:right;font-variant-numeric:tabular-nums}.row>small:last-of-type{text-align:center}
small{display:block;color:#736e61;font-size:12px}.voided{text-decoration:line-through;color:#777}
dialog{margin:auto;background:#faf8ef;color:inherit;width:min(550px,95vw);max-height:92dvh;border-radius:19px;padding:22px;box-shadow:0 20px 65px #18200c30}
dialog:last-child{width:min(410px,95vw)}dialog::backdrop{background:#18210f70}
form{grid-template-columns:repeat(2,minmax(0,1fr));margin:16px 0 0;gap:12px}
.wide{grid-column:1/-1}label>*{display:block;width:100%;margin-top:4px}
.actions button{flex:1;white-space:nowrap}.actions{margin-top:6px}
.summary,dialog p:not(:empty){margin:14px 0;overflow-wrap:anywhere}
@media(max-width:700px){
.stats{grid-template-columns:1fr 1fr;gap:7px}.stats article:last-child{grid-column:1/-1}article{padding:12px}
.row{grid-template-columns:1.3fr 1fr 16px}.row>small:first-child{grid-area:2/1}.row>small:last-of-type{grid-area:2/2;text-align:right}
.row svg{grid-area:1/3/3/4}nav button{padding:9px 6px;font-size:12px}form{grid-template-columns:1fr}
dialog{padding:16px}.history input,.actions{width:100%}
}
.category-field{position:relative}
.category-field select{width:100%;appearance:none;padding-right:42px}
.category-field svg{position:absolute;right:14px;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--green)}
.ledger :focus-visible{outline:2px solid var(--green);outline-offset:2px}
.pending-count {
  display:inline-grid;
  place-items:center;
  min-width:21px;
  height:21px;
  padding:0 5px;
  border-radius:999px;
  background:#ba3a22;
  color:white;
  font-size:12px;
  font-weight:600;
  line-height:1;
  font-variant-numeric:tabular-nums;
}
</style>
