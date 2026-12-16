<script setup>
import ThaiDatePicker from './ThaiDatePicker.vue';
import { ref } from 'vue';
import { treatmentLogApi } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { labels } from '@/composables/treatmentEntry.js';

const props = defineProps({ houseId: Number, mode: String, today: String });
const auth = useAuthStore();
const from = ref(''), to = ref(''), page = ref(1);
const rows = ref([]), hasNext = ref(false), busy = ref(false), failed = ref(false);
const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' });
const recordedFormat = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
});
const amount = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 });
let version = 0;

async function load(target = 1) {
  const id = ++version;
  page.value = target;
  rows.value = [];
  hasNext.value = failed.value = busy.value = false;
  if (from.value && to.value && from.value > to.value) return;
  busy.value = true;
  try {
    const { data } = await treatmentLogApi.history({
      houseId: props.houseId, group: props.mode.toUpperCase(), page: target,
      from: from.value || undefined, to: to.value || undefined,
      farmId: auth.isSuperAdmin ? auth.effectiveFarmId : undefined,
    });
    if (id !== version) return;
    rows.value = data.items;
    hasNext.value = data.hasNext;
  } catch {
    if (id === version) failed.value = true;
  } finally {
    if (id === version) busy.value = false;
  }
}
function clearDates() {
  from.value = to.value = '';
  load();
}
function refresh(date) {
  if ((from.value && date < from.value) || (to.value && date > to.value)) clearDates();
  else load();
}
defineExpose({ refresh });
load();
</script>

<template>
  <section class="history" :aria-busy="busy">
    <h2>ประวัติการให้{{ mode === 'vaccine' ? 'วัคซีน' : 'ยาและวิตามิน' }}</h2>
    <div class="filters">
      <ThaiDatePicker :model-value="from" label="ตั้งแต่วันที่" :max="today" clearable @update:model-value="from = $event; load()" />
      <ThaiDatePicker :model-value="to" label="ถึงวันที่" :max="today" clearable @update:model-value="to = $event; load()" />
      <button type="button" @click="clearDates">ทั้งหมด</button>
    </div>
    <p v-if="from && to && from > to" role="alert">วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด</p>
    <p v-else-if="busy" role="status">กำลังโหลดประวัติ…</p>
    <p v-else-if="failed" role="alert">โหลดประวัติไม่สำเร็จ <button type="button" @click="load(page)">ลองใหม่</button></p>
    <p v-else-if="!rows.length" role="status">{{ from || to ? 'ไม่พบรายการในช่วงวันที่เลือก' : 'ยังไม่มีประวัติในโรงเรือนนี้' }}</p>
    <div v-else class="scroll">
      <table>
        <thead><tr><th>วันที่ให้</th><th>ฝูงไก่</th><th>ประเภท</th><th>ชื่อสินค้า</th><th>ปริมาณที่ใช้</th><th>ผู้บันทึก</th><th>รายละเอียด</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.treatmentLogId">
            <td>{{ dateFormat.format(new Date(row.recordDate + 'T00:00:00')) }}</td>
            <td>{{ row.flockCode }}</td>
            <td><span>{{ labels[row.productType] }}</span></td>
            <td>{{ row.productName }}</td>
            <td>{{ amount.format(row.quantity) }} {{ row.unit }}</td>
            <td>{{ row.recordedBy }}</td>
            <td><details><summary>ดูรายละเอียด</summary>
              <dl>
                <dt>วันที่และเวลาที่บันทึก</dt>
                <dd>{{ row.createdAt ? recordedFormat.format(new Date(row.createdAt)) + ' น.' : '—' }}</dd>
                <dt>ผู้บันทึก</dt>
                <dd>{{ row.recordedBy || '—' }}</dd>
                <dt>หมายเหตุ</dt>
                <dd>{{ row.remark || '—' }}</dd>
              </dl>
            </details></td>
          </tr>
        </tbody>
      </table>
    </div>
    <nav v-if="page > 1 || hasNext" aria-label="หน้าประวัติ">
      <button type="button" :disabled="busy || page === 1" @click="load(page - 1)">ก่อนหน้า</button>
      หน้า {{ page }}
      <button type="button" :disabled="busy || !hasNext" @click="load(page + 1)">ถัดไป</button>
    </nav>
  </section>
</template>

<style scoped>
.history { margin-top:1.5rem; border:1px solid #dfd5bf; border-radius:1.25rem; background:#fffcf6; padding:clamp(.9rem,3vw,1.5rem); }
h2 { font-size:1.2rem; font-weight:700; }
.filters, nav { display:flex; align-items:end; flex-wrap:wrap; gap:.75rem; margin:1rem 0; }
label { display:grid; gap:.3rem; font-size:.9rem; }
button, input { padding:.5rem .75rem; border:1px solid #ded3bc; border-radius:.65rem; background:white; }
button, span { background:#e5ecd9; color:#405329; }
button, summary { cursor:pointer; }
button:disabled { opacity:.45; cursor:default; }
.scroll { overflow-x:auto; }
table { width:100%; font-size:.9rem; text-align:left; }
th, td { padding:.8rem .6rem; border-bottom:1px solid #eee9da; vertical-align:top; }
th { background:#f3efdf; }
th, span, summary, td:first-child { white-space:nowrap; }
td { min-width:5rem; max-width:15rem; overflow-wrap:anywhere; }
span { border-radius:1rem; padding:.2rem .55rem; }
summary { color:#465831; text-decoration:underline; }
details[open] { min-width:12rem; }
dt { margin-top:.6rem; font-size:.8rem; color:#605e50; }
dd { white-space:pre-wrap; font-weight:600; }
nav { justify-content:center; align-items:center; margin-bottom:0; }
p { padding:1rem 0; text-align:center; color:#605e50; }
[role=alert] { color:#9a2626; }
</style>
