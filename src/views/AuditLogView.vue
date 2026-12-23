<script setup>
import { computed, ref, reactive, watch, onUnmounted } from "vue";
import { History, RotateCcw, ChevronDown, ChevronRight, X, Search } from "lucide-vue-next";
import { useAuthStore } from "@/stores/authStore";
import { todayInBangkok } from "@/composables/houseUtils";
import { fields, display, auditPage } from "@/composables/auditSummary";
import { auditApi } from "@/services/api";

const auth = useAuthStore();
const showFarm = computed(() => auth.isSuperAdmin && !auth.isInspecting && !auth.effectiveFarmId);
const searchHint = computed(() => showFarm.value ? 'ค้นหาฟาร์มหรือรายละเอียด'
  : auth.isFarmAdmin || auth.isSuperAdmin ? 'ค้นหาชื่อผู้ใช้หรือรายละเอียด' : 'ค้นหารายละเอียด');
const modules = {
  users:"บัญชีผู้ใช้", farms:"ฟาร์ม", houses:"โรงเรือน", breeds:"สายพันธุ์", flocks:"ฝูงไก่",
  daily_egg_logs:"ผลผลิตไข่", daily_feed_logs:"อาหารสัตว์", daily_health_logs:"สุขภาพไก่",
  daily_treatment_logs:"การรักษา", finance_categories:"หมวดหมู่การเงิน",
  finance_records:"รายรับ - รายจ่าย", finance_requests:"คำขอยกเลิก"
};
const personal = computed(() => auth.isFarmStaff || auth.isFinanceStaff);
const visibleModules = computed(() => {
  if (!personal.value) return modules;
  const allowed = auth.isFarmStaff
    ? ["users","houses","flocks","breeds","daily_egg_logs","daily_feed_logs","daily_health_logs","daily_treatment_logs"]
    : ["users","finance_categories","finance_records","finance_requests"];
  return Object.fromEntries(allowed.map(key => [key, modules[key]]));
});
const actions = {
  CREATE:"เพิ่มข้อมูล", UPDATE:"แก้ไข", DELETE:"ลบข้อมูล",
  LOGIN:"เข้าสู่ระบบ", LOGOUT:"ออกจากระบบ", PASSWORD_CHANGED:"เปลี่ยนรหัสผ่าน",
  EMAIL_VERIFIED:"ยืนยันอีเมล", VERIFICATION_SENT:"สร้างคำขอยืนยันอีเมล",
  CANCEL_REQUEST:"ขอยกเลิก", CANCEL_APPROVED:"อนุมัติการยกเลิก", CANCEL_REJECTED:"ปฏิเสธการยกเลิก"
};
const visibleActions = computed(() => {
  if (!personal.value) return actions;
  return Object.fromEntries(Object.entries(actions).filter(([key]) =>
    !key.startsWith("CANCEL_") || (auth.isFinanceStaff && key === "CANCEL_REQUEST")
  ));
});
const format = new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"medium",timeZone:"Asia/Bangkok"});
function defaultFilters() {
  const today = todayInBangkok();
  return {search:"",entity:"",action:"",from:today,to:today};
}
const filters = reactive(defaultFilters());
const rows = ref([]), busy = ref(false), error = ref(""), more = ref(false), dialog = ref(), detail = ref();
let request = 0, applied = {};
onUnmounted(() => { request++; });
async function load(append=false) {
  const id = ++request;
  if(!append) {
    rows.value=[]; more.value=false;
    applied=Object.fromEntries(Object.entries(filters).filter(([,v])=>v));
  }
  if (applied.from && applied.to && applied.from > applied.to) {
    busy.value=false;
    error.value="วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด";
    return;
  }
  if (auth.isInspecting && !auth.inspectionVerified) {
    busy.value=false;
    error.value="กรุณารอการตรวจสอบสิทธิ์ฟาร์ม";
    return;
  }
  busy.value=true; error.value="";
  try {
    const page = await auditPage(auditApi.list, applied, append ? rows.value.at(-1)?.id : undefined,
      auth.userRole, () => id === request, auth.isInspecting);
    if (!page || id !== request) return;
    more.value = page.more;
    rows.value.push(...page.rows);
  } catch {
    if(id===request) error.value="โหลดประวัติไม่สำเร็จ กรุณาตรวจสอบสิทธิ์และการเชื่อมต่อ";
  } finally { if(id===request) busy.value=false; }
}
function show(row) {
  detail.value=row;
  dialog.value.showModal();
}
watch([()=>auth.effectiveFarmId,()=>auth.inspectionVerified,()=>auth.user?.user_id,()=>auth.userRole,()=>auth.user?.username],()=>{
  dialog.value?.close(); detail.value=null;
  resetFilters();
},{immediate:true});
function resetFilters() {
  Object.assign(filters, defaultFilters());
  load();
}
</script>
<template>
<section class="audit">
  <h1><History/> ประวัติการใช้งาน</h1>
  <p v-if="showFarm">แสดงเฉพาะกิจกรรมของคุณ</p>
  <form @submit.prevent="load()">
    <label>ค้นหา<input type="search" :placeholder="searchHint"  v-model.trim="filters.search"/></label>
    <label>หมวดงาน<span class="picker"><select v-model="filters.entity"><option value="">ทั้งหมด</option><option v-for="(v,k) in visibleModules" :key="k" :value="k">{{v}}</option></select><ChevronDown :size="18" aria-hidden="true"/></span></label>
    <label>กิจกรรม<span class="picker"><select v-model="filters.action"><option value="">ทั้งหมด</option><option v-for="(v,k) in visibleActions" :key="k" :value="k">{{v}}</option></select><ChevronDown :size="18" aria-hidden="true"/></span></label>
    <label>ตั้งแต่<input type="date" v-model="filters.from"/></label>
    <label>ถึง<input type="date" v-model="filters.to"/></label>
    <div class="buttons">
      <button type="submit" :disabled="busy"><Search :size="16"/>ค้นหา</button>
      <button type="button" class="reset" @click="resetFilters"><RotateCcw :size="16"/>รีเซ็ต</button>
    </div>
  </form>
  <article :class="{ scopedFarm: !showFarm }">
    <div class="line head"><span>วันและเวลา</span><span>ผู้ดำเนินการ</span><span v-if="showFarm">ฟาร์ม</span><span>หมวดงาน</span><span>กิจกรรม</span><span>รายละเอียด</span></div>
    <button v-for="row in rows" :key="row.id" class="line" @click="show(row)">
      <span>{{format.format(new Date(row.occurred_at))}}</span>
      <span>{{row.actor_name || 'ระบบ / ไม่ระบุ'}}<small>{{row.actor_role}}</small></span>
      <span v-if="showFarm">{{row.farm_id || 'ส่วนกลาง'}}</span>
      <span>{{modules[row.entity]}}</span>
      <span><b class="activity" :class="row.action">{{actions[row.action] || row.action}}</b></span>
      <span class="summary">
        <span v-if="row.summary">{{row.summary}}</span>
        <span v-for="k in row.changes.slice(0,2)" :key="k" class="change">
          {{fields[k] || k}} <template v-if="!row.hidden.includes(k)"><span class="old">{{display(k,row.old[k])}}</span> → <span class="new">{{display(k,row.next[k])}}</span></template>
        </span>
        <small v-if="row.changes.length>2">+ อีก {{row.changes.length-2}} รายการ</small>
      </span><ChevronRight :size="16"/>
    </button>
    <p v-if="error" role="alert">{{error}}</p>
    <p v-else-if="busy">กำลังโหลด…</p>
    <p v-else-if="!rows.length">ไม่พบประวัติการใช้งาน</p>
  </article>
  <button class="more" v-if="more" :disabled="busy" @click="load(true)">ดูเพิ่มเติม</button>
  <dialog ref="dialog" aria-label="รายละเอียดประวัติ">
    <template v-if="detail">
      <header><h2><span class="activity" :class="detail.action">{{actions[detail.action]}}</span> · {{modules[detail.entity]}}</h2><button aria-label="ปิด" @click="dialog.close()"><X :size="18"/></button></header>
      <p>{{detail.actor_name || 'ระบบ / ไม่ระบุ'}} {{detail.actor_role}}<template v-if="showFarm"> · {{detail.farm_id || 'ส่วนกลาง'}}</template></p>
      <p>{{format.format(new Date(detail.occurred_at))}}</p>
      <template v-if="detail.keys.length">
        <div class="diff head"><span>ข้อมูล</span><span>ก่อน</span><span>หลัง</span></div>
        <div class="diff" v-for="k in detail.keys" :key="k"><span>{{fields[k] || k}}</span><span>{{display(k,detail.old[k])}}</span><span>{{display(k,detail.next[k])}}</span></div>
      </template>
      <p v-else-if="detail.action === 'UPDATE'">ประวัติรายการนี้ไม่ได้ระบุว่าแก้ไขข้อมูลส่วนใด</p>
    </template>
  </dialog>
</section>
</template>
<style scoped>
.audit{padding:clamp(10px,2vw,28px);max-width:1280px;margin:auto;color:#252c20;font-size:14px;overflow-wrap:anywhere}
h1,header,form,button{display:flex;align-items:center;gap:10px}h1{font-size:24px;font-weight:700}h2{font-size:18px;font-weight:600}header{justify-content:space-between}
p,small{display:block;color:#686653;margin:6px 0}.audit{container-type:inline-size}
form{display:grid;align-items:end;grid-template-columns:minmax(248px,1.55fr) 1.05fr 1.25fr repeat(2,minmax(146px,1fr)) auto;margin:22px 0}
label{min-width:0;font-size:12px}
.picker{display:block;position:relative;margin-top:4px}
.picker select{appearance:none;margin:0;padding:0 38px 0 12px;text-overflow:ellipsis}
.picker svg{position:absolute;right:12px;top:50%;transform:translateY(-50%);pointer-events:none;color:#3b4a2a}
form :is(input,select,button){height:44px;min-width:0}
form :focus-visible{outline:2px solid #3b4a2a;outline-offset:2px}
@container(max-width:1080px){form{grid-template-columns:repeat(3,minmax(0,1fr))}form button{justify-content:center}}
@container(max-width:630px){form{grid-template-columns:repeat(2,minmax(0,1fr))}form label:first-child,.buttons{grid-column:1/-1}}
@container(max-width:355px){form{grid-template-columns:1fr}}
input,select,form button,.more{display:block;width:100%;padding:10px;border:1px solid #e6dfcb;border-radius:10px;background:#fffef8;font-size:14px;min-height:44px;margin-top:4px}
button{cursor:pointer}form button,.more{display:flex;width:auto;background:#3b4a2a;color:white;padding:10px 18px}.more{margin:16px auto}
article,dialog{background:#fffdf7;border:1px solid #e6dfcb;border-radius:16px;overflow:hidden}article p{padding:18px}
.line,.diff{display:grid;grid-template-columns:1.35fr 1.1fr .9fr 1fr 1.1fr 2fr 16px;width:100%;gap:10px;text-align:left;padding:16px;border-bottom:1px solid #eee8da;align-items:center}
.head,.line:hover{background:#f4efdf}.head{font-weight:600}.diff{grid-template-columns:repeat(3,minmax(0,1fr));padding:12px}
.activity{display:inline-flex;align-items:center;gap:8px;font-weight:500;--dot:#2776d2}
.activity::before{content:"";width:11px;height:11px;flex:none;border-radius:50%;background:var(--dot);box-shadow:inset 0 0 0 1px #0001}
.CREATE{--dot:#169447}
.UPDATE,.UPDATE_PRIVATE,.CANCEL_REQUEST{--dot:#f5bc13}
.DELETE,.CANCEL_APPROVED,.CANCEL_REJECTED{--dot:#d13930}
.LOGOUT{--dot:#77808c}
dialog{margin:auto;padding:22px;width:min(600px,94vw);max-height:88dvh;overflow:auto;color:inherit}dialog::backdrop{background:#17200e70}dialog p:last-of-type{margin-bottom:18px}
.buttons{display:flex;gap:8px}
.buttons button{flex:1;justify-content:center;white-space:nowrap;padding:10px 12px;gap:6px}
.buttons .reset{background:#fffef8;color:#3b4a2a}
@media(min-width:801px){.scopedFarm .line{grid-template-columns:1.35fr 1.1fr 1fr 1.1fr 2fr 16px}}
@media(max-width:800px){.line.head{display:none}.line{grid-template-columns:1fr 1fr}.line svg{display:none}form button{width:100%;justify-content:center}}
.change{display:block}.old{color:#a43e32}.new{color:#38632b;font-weight:600}
@container(max-width:790px){.line.head,.line svg{display:none}.audit article .line:not(.head){grid-template-columns:1fr 1fr}.summary{grid-column:1/-1}}
</style>
