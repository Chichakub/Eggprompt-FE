<script setup>
import RecordHistory from '@/components/RecordHistory.vue';
import { useRecordHistory } from '@/composables/useRecordHistory';
import HouseSelector from '@/components/houses/HouseSelector.vue';
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue';
import { ClipboardList, Pencil, Trash2, X, Egg, TriangleAlert } from 'lucide-vue-next';
import { eggProductionApi, flockApi, houseApi } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useModalStore } from '@/stores/modalStore';
import { eggFields, emptyEggEntry, eggSummary, roundLabels } from '@/composables/eggProduction';
const auth=useAuthStore(),modal=useModalStore();
const displayToday = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(new Date());
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const houses=ref([]),emptyHouseId=ref(null);
const form=ref(emptyEggEntry(today())),flocks=ref([]),loading=ref(false),busy=ref(false),error=ref('');
const flocksReady=ref(false);
const selected=ref(null),editing=ref(null);
const records = useRecordHistory('eggs', {
  getErrorMessage: (err) => err.response?.status === 404
    ? 'API ประวัติผลผลิตไข่ยังไม่พร้อม (404) กรุณา Stop/Run Backend ใหม่ แล้วโหลดข้อมูลอีกครั้ง'
    : 'โหลดประวัติผลผลิตไข่ไม่สำเร็จ กรุณาลองอีกครั้ง',
});
const logsReady=computed(() => records.ready);
const confirmDialog=ref(null),deleteDialog=ref(null),detailDialog=ref(null),target=ref(null),formTop=ref(null);
const canManage=computed(()=>auth.isFarmAdmin||auth.isSuperAdmin);
const available=computed(()=>flocks.value.filter(f=>f.status!=='RETIRED'));
const chosen=computed(()=>flocks.value.find(f=>f.flockId===selected.value));
const selectedHouseId=computed({get:()=>chosen.value?.houseId??emptyHouseId.value,set:id=>{emptyHouseId.value=id;pick(available.value.find(f=>f.houseId===id)?.flockId??null);}});
const summary=computed(()=>eggSummary(form.value));
const dayTotal = ref(null);
const logsRevision = ref(0);
const historySummary = computed(() => records.data?.totals);

async function loadDayTotal([id, date], _, onCleanup) {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  dayTotal.value = null;
  if (!id || !date || !auth.effectiveFarmId) return;
  try {
    const { data } = await eggProductionApi.day(id, date, controller.signal);
    if (!controller.signal.aborted) dayTotal.value = data.summary.totalEggCount;
  } catch {
    // The daily total is independent of the filtered history and save permission.
    if (!controller.signal.aborted) dayTotal.value = null;
  }
}
watch([selected, () => form.value.recordDate, logsRevision, () => auth.effectiveFarmId], loadDayTotal);

const number=(v,d=0)=>new Intl.NumberFormat('th-TH',{maximumFractionDigits:d}).format(v||0);
let generation=0;
async function load(){
 const g=++generation;if(!auth.isAuthenticated){flocks.value=[];flocksReady.value=false;return;}
 loading.value=true;error.value='';flocksReady.value=false;
 const params=auth.isSuperAdmin?{farmId:auth.effectiveFarmId}:{};
 const [f,h]=await Promise.allSettled([flockApi.list(params),houseApi.list(params)]);
 if(g!==generation)return;
 const errors=[];
 if(h.status==='fulfilled')houses.value=h.value.data;else{houses.value=[];errors.push('โหลดข้อมูลโรงเรือนไม่สำเร็จ กรุณาลองอีกครั้ง');}
 if(f.status==='fulfilled'){
   flocks.value=f.value.data;flocksReady.value=true;
   if(!flocks.value.some(x=>x.flockId===selected.value))selected.value=available.value[0]?.flockId??null;
 }else{flocks.value=[];errors.push('โหลดข้อมูลฝูงไก่ไม่สำเร็จ กรุณาลองอีกครั้ง');}
 logsRevision.value++;
 error.value=errors.join(' • ');loading.value=false;
}

function reset(){editing.value=null;form.value=emptyEggEntry(today());}
function pick(id){if(busy.value||editing.value)return;selected.value=id;}
function step(key,amount){form.value[key]=Math.max(0,Math.min(100000000,(Number(form.value[key])||0)+amount));}
function validate(){
 if(!logsReady.value)return 'กรุณาโหลดประวัติผลผลิตให้สำเร็จก่อนบันทึก';
 if(!selected.value)return 'กรุณาเลือกโรงเรือนที่มีฝูงไก่';
 if(!form.value.recordDate||form.value.recordDate>today()||form.value.recordDate<chosen.value?.receivedDate)return 'วันที่ต้องไม่ก่อนรับฝูงไก่และไม่เป็นอนาคต';
 if(eggFields.some(f=>!Number.isInteger(Number(form.value[f.key]))||Number(form.value[f.key])<0||Number(form.value[f.key])>100000000))return 'จำนวนไข่ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 100,000,000';
 return '';
}
async function confirm(){error.value=validate();if(error.value)return;await nextTick();confirmDialog.value.showModal();}
async function save(){if(busy.value)return;
 error.value=validate();
 if(error.value){confirmDialog.value.close();return;}
 busy.value=true;
 try{const payload={...form.value,flockId:selected.value};for(const f of eggFields)payload[f.key]=Number(payload[f.key]);
 if(editing.value)await eggProductionApi.update(editing.value,payload);else await eggProductionApi.create(payload);
 confirmDialog.value.close();reset();records.load();await load();modal.openSuccess({title:'บันทึกสำเร็จ',message:'บันทึกผลผลิตไข่แล้ว'});
 }catch(e){error.value=e.response?.data?.message||'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';confirmDialog.value.close();}finally{busy.value=false;}
}
async function edit(log){if(!canManage.value||busy.value)return;editing.value=log.eggLogId;selected.value=log.values.flockId;form.value={...log.values};error.value='';await nextTick();formTop.value.scrollIntoView({behavior:'smooth',block:'start'});}
async function askDelete(log){if(!canManage.value)return;target.value=log;await nextTick();deleteDialog.value.showModal();}
async function remove(){if(!canManage.value||busy.value)return;busy.value=true;error.value='';try{await eggProductionApi.remove(target.value.eggLogId);deleteDialog.value.close();if(editing.value===target.value.eggLogId)reset();records.load(records.data?.page);await load();modal.openSuccess({title:'ลบสำเร็จ',message:'นำบันทึกออกจากรายการแล้ว'});}catch(e){error.value=e.response?.data?.message||'ลบไม่สำเร็จ';deleteDialog.value.close();}finally{busy.value=false;}}
async function details(log){target.value=log;await nextTick();detailDialog.value.showModal();}
watch(()=>auth.effectiveFarmId,()=>{detailDialog.value?.close();deleteDialog.value?.close();confirmDialog.value?.close();target.value=null;reset();selected.value=null;emptyHouseId.value=null;flocks.value=[];houses.value=[];load();},{immediate:true});
onBeforeUnmount(()=>generation++);
</script>
<template>
<section class="egg-page">
 <header ref="formTop"><div><h1>จัดการผลผลิตไข่</h1><p>บันทึกไข่แยกตามเบอร์และรอบเก็บ พร้อมสรุปผลผลิตประจำวัน</p></div><span class="date-chip">วันนี้ {{ displayToday }}</span></header>
 <p v-if="error" role="alert" class="error">{{ error }} <button v-if="!busy" @click="load">โหลดข้อมูลใหม่</button></p>
 <p v-if="loading" role="status">กำลังโหลดข้อมูล…</p>
 <template v-else>
 <HouseSelector v-model="selectedHouseId" class="houses" :houses="houses" :flocks="available" :status-ready="flocksReady" :disabled="busy||!!editing||!flocksReady" />
 <p v-if="flocksReady&&!chosen" class="empty">โรงเรือนนี้ว่าง ยังไม่มีฝูงที่กำลังเลี้ยง กรุณาเพิ่มข้อมูลฝูงไก่ก่อนบันทึกผลผลิต</p>
 <form v-if="flocksReady&&chosen" class="entry-panel" @submit.prevent="confirm">
 <div class="panel-heading"><div><h2><Egg :size="19" />{{ editing?'แก้ไขบันทึก':'บันทึกผลผลิต' }}: {{ chosen.houseName }}</h2><p>กรอกจำนวนไข่ของรอบนี้ ยอดทั้งหมดคำนวณให้อัตโนมัติ</p></div><button v-if="editing" type="button" class="outline" :disabled="busy" @click="reset">ยกเลิกการแก้ไข</button></div>
 <div class="metadata"><label>วันที่บันทึก<input v-model="form.recordDate" aria-label="วันที่บันทึก" type="date" :max="today()" :min="chosen.receivedDate" :disabled="busy||!!editing" required /></label><label>ผู้บันทึก<input :value="editing?logs.find(l=>l.eggLogId===editing)?.recorder:auth.user?.username" readonly /></label></div>
 <div class="egg-grid"><div v-for="field in eggFields" :key="field.key" class="egg-card" :class="{defective:field.key==='defectiveQty'}"><div class="grade"><span><Trash2 v-if="field.key==='defectiveQty'" :size="20" :stroke-width="2" aria-hidden="true" /><template v-else>{{ field.badge }}</template></span><div><strong>{{ field.label }}</strong><small>{{ field.note }}</small></div></div><div class="counter"><button type="button" :aria-label="`ลด ${field.label} 10 ฟอง`" :disabled="busy" @click="step(field.key,-10)">−10</button><input v-model.number="form[field.key]" :aria-label="field.label" type="number" min="0" max="100000000" step="1" required :disabled="busy" /><button type="button" :aria-label="`เพิ่ม ${field.label} 10 ฟอง`" :disabled="busy" @click="step(field.key,10)">+10</button></div></div></div>
 <div class="metadata"><label>รอบการเก็บ<select v-model="form.collectionRound" :disabled="busy" required><option v-for="(label,key) in roundLabels" :key="key" :value="key" :disabled="key==='DAILY'&&!editing">{{ label }}</option></select></label><label>เลขล็อตไข่ (Lot Number)<input v-model="form.eggLotNumber" maxlength="50" placeholder="เช่น EGG-1121-H1" :disabled="busy" /></label></div>
 <div class="summary-strip" aria-live="polite"><div><span>ไข่ดีรอบนี้</span><strong>{{ number(summary.saleableEggCount) }} ฟอง</strong></div><div><span>รวมไข่ทั้งหมดรอบนี้</span><strong>{{ number(summary.totalEggCount) }} ฟอง</strong></div><div><span>จำนวนแผงไข่ดี (30 ฟอง)</span><strong>{{ number(summary.totalTrayCount,2) }}</strong></div><div><span>ไข่เสีย</span><strong>{{ number(summary.defectivePercent,2) }}%</strong></div><div><span>ยอดที่บันทึกแล้ววันนี้</span><strong>{{ dayTotal!==null?`${number(dayTotal)} ฟอง`:'ยังโหลดไม่สำเร็จ' }}</strong></div></div>
 <button class="primary save-button" :disabled="busy||loading||!logsReady">{{ editing?'ตรวจสอบการแก้ไข':'บันทึกข้อมูลโรงเรือนนี้' }}</button>
 </form>
 <div v-if="historySummary" class="stat-grid"><article><span>ไข่ทั้งหมดในรายการ</span><strong>{{ number(historySummary.totalEggCount) }} ฟอง</strong></article><article><span>ไข่ขายได้</span><strong>{{ number(historySummary.saleableEggCount) }} ฟอง</strong></article><article><span>ไข่เสีย / คัดทิ้ง</span><strong>{{ number(historySummary.defectiveQty) }} ฟอง</strong></article><article><span>สัดส่วนไข่เสีย</span><strong>{{ number(historySummary.defectivePercent,2) }}%</strong></article></div>
 <section class="history">
 <div class="history-heading"><h2><ClipboardList :size="21" />ประวัติการบันทึกไข่</h2></div>
 <RecordHistory :model="records" :houses="houses" placeholder="ล็อต ฝูง หรือผู้บันทึก" v-slot="{ rows }">
 <div class="table-scroll"><table><thead><tr><th>รหัส / วันที่ / รอบ</th><th>โรงเรือน / ฝูง</th><th>ล็อต / ผู้บันทึก</th><th>ไข่ดี</th><th>ไข่เสีย</th><th>รวม</th><th>จัดการ</th></tr></thead><tbody><tr v-for="log in rows" :key="log.eggLogId"><td><strong>EGG-{{ log.eggLogId }}</strong><small>{{ log.values.recordDate }} · {{ roundLabels[log.values.collectionRound] }}</small></td><td><strong>{{ log.houseName }}</strong><small>{{ log.flockCode }}</small></td><td>{{ log.values.eggLotNumber||'—' }}<small>บันทึกโดย {{ log.recorder }}</small></td><td>{{ number(log.summary.saleableEggCount) }}</td><td><span class="bad-badge">{{ number(log.summary.defectiveQty) }}</span></td><td><strong>{{ number(log.summary.totalEggCount) }}</strong></td><td><div class="actions"><button class="outline" @click="details(log)">รายละเอียด</button><button v-if="canManage" class="icon" :aria-label="`แก้ไข EGG-${log.eggLogId}`" :disabled="busy" @click="edit(log)"><Pencil :size="17" /></button><button v-if="canManage" class="icon danger-text" :aria-label="`ลบ EGG-${log.eggLogId}`" :disabled="busy" @click="askDelete(log)"><Trash2 :size="17" /></button></div></td></tr></tbody></table></div>
 </RecordHistory>
 <p v-if="!canManage" class="staff-note">หากต้องการแก้ไขหรือลบบันทึก กรุณาติดต่อ Farm Admin</p>
 </section></template>
 <Teleport to="body">
 <dialog ref="confirmDialog" class="egg-dialog" aria-labelledby="egg-confirm-title" @cancel="busy&&$event.preventDefault()"><div class="dialog-symbol"><ClipboardList :size="28" /></div><h2 id="egg-confirm-title">ตรวจสอบก่อนบันทึก</h2><p>{{ chosen?.houseName }} · {{ form.recordDate }} · {{ roundLabels[form.collectionRound] }}</p><dl><template v-for="field in eggFields.filter(f=>Number(form[f.key])>0)" :key="field.key"><dt>{{ field.label }}</dt><dd>{{ number(form[field.key]) }} ฟอง</dd></template><dt>รวมทั้งหมด</dt><dd>{{ number(summary.totalEggCount) }} ฟอง</dd><dt>เลขล็อต</dt><dd>{{ form.eggLotNumber||'—' }}</dd></dl><div class="dialog-actions"><button class="outline" :disabled="busy" @click="confirmDialog.close()">ยกเลิก</button><button class="primary" :disabled="busy" @click="save">{{ busy?'กำลังบันทึก…':'ยืนยันและบันทึก' }}</button></div></dialog>
 <dialog ref="deleteDialog" class="egg-dialog egg-delete-dialog" aria-labelledby="egg-delete-title" @cancel="busy&&$event.preventDefault()"><div class="dialog-symbol red"><Trash2 :size="28" /></div><h2 id="egg-delete-title">ลบบันทึกไข่นี้ใช่ไหม?</h2><p>EGG-{{ target?.eggLogId }} · {{ target?.houseName }}</p><p>บันทึกนี้จะถูกนำออกจากประวัติและยอดสรุป</p><p class="delete-warning"><TriangleAlert :size="16" />โปรดตรวจสอบข้อมูลก่อนยืนยันการลบ</p><div class="dialog-actions"><button class="outline" :disabled="busy" @click="deleteDialog.close()">ยกเลิก</button><button class="danger" :disabled="busy" @click="remove">{{ busy?'กำลังลบ…':'ยืนยัน' }}</button></div></dialog>
 <dialog ref="detailDialog" class="egg-dialog egg-detail-dialog" aria-labelledby="egg-detail-title"><button class="close icon" aria-label="ปิดรายละเอียด" @click="detailDialog.close()"><X :size="18" /></button><h2 id="egg-detail-title">รายละเอียด EGG-{{ target?.eggLogId }}</h2><p>{{ target?.houseName }} · {{ target?.values.recordDate }}</p><dl v-if="target"><template v-for="field in eggFields" :key="field.key"><dt>{{ field.label }}</dt><dd>{{ number(target.values[field.key]) }} ฟอง</dd></template><dt>รอบเก็บ</dt><dd>{{ roundLabels[target.values.collectionRound] }}</dd><dt>ผู้บันทึก</dt><dd>{{ target.recorder }}</dd><dt>ล็อต</dt><dd>{{ target.values.eggLotNumber||'—' }}</dd></dl><button class="primary" @click="detailDialog.close()">ปิด</button></dialog>
 </Teleport>
</section>
</template>
<style scoped>
.egg-page{max-width:1450px;margin:auto;color:#293823;font-size:14px}header,.panel-heading,.history-heading{display:flex;align-items:center;justify-content:space-between;gap:18px}header{margin:8px 0 30px;scroll-margin-top:20px}h1{font-size:24px;font-weight:800;margin:0 0 7px}h2{font-size:18px;font-weight:750;margin:0;display:flex;align-items:center;gap:8px}h3{font-size:16px;margin-bottom:12px}p{color:#625f52;line-height:1.7}header p,.panel-heading p{margin:7px 0;font-size:14px}.date-chip{padding:7px 13px;border-radius:22px;background:#e0e9d4;white-space:nowrap;font-size:14px}.houses{margin-bottom:18px}.houses button{background:#fffdf8;border:1px solid #e4dbc9;border-radius:16px;padding:24px 15px;color:inherit;cursor:pointer}.houses button.selected{background:#4c5e30;color:white;border-color:#4c5e30}.houses span{display:block;font-size:14px;margin-top:7px;opacity:.75}.entry-panel{background:#eeebdf;border-radius:22px;padding:25px;margin-bottom:35px}.egg-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:18px 0}.egg-card{border-radius:15px;padding:16px;background:#fffdf8;border:1px solid transparent}.egg-card.defective{background:#fff8f3;border-color:#f0c8b9}.grade{font-size:16px;display:flex;align-items:center;gap:9px;margin-bottom:12px}.grade>span{display:grid;place-items:center;min-width:36px;height:34px;background:#fff0c3;color:#8a621e;border-radius:8px;font-weight:700}.defective .grade>span{background:#fbe1d8;color:#b44336}.grade small{display:block;color:#635e4f;font-size:14px;margin-top:2px}.counter{display:flex;gap:7px}.counter input{min-width:0;width:100%;text-align:center;font-size:20px;font-weight:700;min-height:44px}.counter button{background:white;border:1px solid #e5dccb;border-radius:8px;padding:10px;min-width:44px;min-height:44px;cursor:pointer;font-size:14px}.metadata{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin:16px 0}label{display:flex;flex-direction:column;gap:7px;font-size:14px;font-weight:600}input,select{min-height:44px;box-sizing:border-box;font:inherit;border:1px solid #e2d9c7;border-radius:9px;padding:11px 13px;background:white;color:#293823;min-width:0}select{appearance:none;-webkit-appearance:none;padding-right:48px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%23293823' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 15px center;background-size:20px 20px}input:read-only{background:#f8f6ef;color:#7b7e70}.summary-strip{background:#fff2ca;border-radius:13px;display:grid;grid-template-columns:repeat(3,1fr);padding:17px;gap:15px}.summary-strip span,.stat-grid span{font-size:14px;color:#625c48}.summary-strip strong{display:block;margin-top:5px;font-size:14px}.primary,.outline,.danger,.icon{min-height:44px;font:inherit;cursor:pointer;border-radius:10px;padding:10px 15px;font-weight:650;border:1px solid #dfd7c5;background:#fbf8f1;color:#293823}.primary{background:#f6d390;border-color:#f6d390}.save-button{display:block;margin:20px auto 0;min-width:260px;padding:14px}.icon{display:inline-flex;align-items:center;justify-content:center;padding:9px}.danger{background:#c94747;color:white;border-color:#c94747}.danger-text{color:#b44336}.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:30px 0}.stat-grid article{padding:23px;background:#fffdf9;border:1px solid #e7dece;border-radius:18px}.stat-grid strong{display:block;margin-top:12px;font-size:18px}.history{background:white;border:1px solid #e5dece;border-radius:19px;overflow:hidden}.history-heading{flex-wrap:wrap;padding:22px}.table-scroll{overflow:auto}table{width:100%;border-collapse:collapse;min-width:950px;text-align:left}th{padding:17px;background:#faf8f2;color:#625f52;font-size:14px}td{padding:20px 17px;border-top:1px solid #f0ece1;font-size:14px}td small{display:block;color:#626b54;margin-top:6px}.actions{display:flex;gap:7px;align-items:center}.bad-badge{padding:4px 10px;border-radius:15px;background:#fff1da;color:#ad6c22}.staff-note{padding:0 22px 15px;font-size:14px}.error{padding:14px;background:#fff0eb;border:1px solid #efc3b6;color:#a3372c;border-radius:10px}.error button{background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer}.empty{text-align:center;padding:30px;color:#625f52}.egg-dialog{font-size:14px;position:fixed;inset:0;margin:auto;width:520px;max-width:calc(100vw - 32px);max-height:calc(100dvh - 40px);overflow:auto;box-sizing:border-box;border:1px solid #e5ddce;border-radius:24px;background:#faf7f2;padding:30px;color:#293823;box-shadow:0 20px 45px #29382340;text-align:center}.egg-dialog::backdrop{background:#f3eedbd0}.egg-dialog h2{justify-content:center;margin:10px 0}.egg-dialog p{font-size:14px;line-height:1.7}.egg-dialog dl{display:grid;grid-template-columns:1fr 1fr;text-align:left;padding:16px;background:#f4efdf;border-radius:12px;gap:12px;font-size:14px}.egg-dialog dd{text-align:right;margin:0;font-weight:700;overflow-wrap:anywhere}.egg-dialog dt{color:#625c48}.dialog-symbol{display:grid;place-items:center;border-radius:50%;background:#f6e6b8;color:#826122;width:65px;height:65px;margin:auto auto 20px}.dialog-symbol.red{background:#fbe0d8;color:#b44336}.dialog-actions{display:flex;gap:12px;margin-top:22px}.dialog-actions button{flex:1}.egg-delete-dialog{width:420px;padding:32px 24px;border-radius:24px}.egg-delete-dialog .dialog-symbol{width:76px;height:76px;background:#fce5df;border:1px solid #fad5cc;margin-bottom:24px}.egg-delete-dialog h2{font-size:22px;font-weight:800}.egg-delete-dialog .delete-warning{display:flex;align-items:center;justify-content:center;gap:7px;margin:22px 0 26px;color:#b13826;font-size:13px;font-weight:600}.egg-delete-dialog .dialog-actions{gap:12px}.egg-delete-dialog .dialog-actions button{min-height:46px;border-radius:12px}.egg-delete-dialog::backdrop{backdrop-filter:blur(3px)}.egg-detail-dialog dl{margin-bottom:24px}.egg-detail-dialog>button.primary{min-width:100px}.close{position:absolute;right:12px;top:12px}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #b38e3e;outline-offset:3px}@media(max-width:1000px){.egg-grid,.metadata{grid-template-columns:1fr}.summary-strip{grid-template-columns:repeat(3,1fr)}.stat-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:600px){header{align-items:flex-start;flex-direction:column}h1{font-size:18px}.entry-panel{padding:15px}.egg-grid,.metadata{grid-template-columns:1fr}.summary-strip{grid-template-columns:repeat(2,1fr)}.stat-grid{gap:9px}.stat-grid article{padding:16px}.stat-grid strong{font-size:16px}.panel-heading{align-items:flex-start;flex-direction:column}.save-button{min-width:0;width:100%}.history-heading{padding:16px}}
</style>
