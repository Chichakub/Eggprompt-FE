<script setup>
import ThaiDatePicker from './ThaiDatePicker.vue';
import { labels, useTreatmentEntry } from '@/composables/treatmentEntry.js';
import { treatmentLogApi } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

const props = defineProps({ mode: String, houseId: Number, today: String });
const auth = useAuthStore();
const { type, flocks, products, flockId, date, choice, name, unit, quantity, loading, failed,
  manualOnly, flock, options, manual, units, customUnit, validAmount, dateError, entry, clearProduct } = useTreatmentEntry(props);

async function reload() {
  loading.value = true;
  failed.value = false;
  const params = auth.isSuperAdmin ? { farmId: auth.effectiveFarmId } : {};
  const [herds, items] = await Promise.allSettled([
    treatmentLogApi.flocks(params), treatmentLogApi.products(params),
  ]);
  failed.value = herds.status === 'rejected';
  flocks.value = failed.value ? [] : herds.value.data.filter(f => f.houseId === props.houseId);
  if (!flock.value) flockId.value = flocks.value.length === 1 ? flocks.value[0].flockId : null;
  manualOnly.value = items.status === 'rejected';
  products.value = manualOnly.value ? [] : items.value.data;
  loading.value = false;
}

function reset() {
  clearProduct();
  date.value = props.today;
  reload();
}
defineExpose({ entry, reset, reload });
reload();
</script>

<template>
  <p v-if="loading" role="status">กำลังโหลดฝูงไก่และสินค้า…</p>
  <p v-else-if="failed || !flocks.length" role="alert">
    {{ failed ? 'โหลดฝูงไก่ไม่สำเร็จ' : 'โรงเรือนนี้ไม่มีฝูงที่พร้อมรับยาและวัคซีน' }}
    <button type="button" @click="reload">ลองใหม่</button>
  </p>
  <div v-else class="treatment">
    <label>ฝูงไก่
      <select v-model="flockId" required>
        <option :value="null" disabled>เลือกฝูงไก่</option>
        <option v-for="f in flocks" :key="f.flockId" :value="f.flockId">
          {{ f.flockCode }} · {{ f.currentCount.toLocaleString('th-TH') }} ตัว
        </option>
      </select>
    </label>
    <div>
      <ThaiDatePicker v-model="date" label="วันที่ให้" :min="flock?.receivedDate" :max="today" />
      <small v-if="dateError" role="alert">{{ dateError }}</small>
    </div>
    <div v-if="mode === 'medicine'" class="wide types">
      <span>ประเภทสินค้า</span>
      <label v-for="key in ['MEDICINE', 'VITAMIN']" :key="key">
        <input v-model="type" type="radio" name="productType" :value="key" />
        {{ labels[key] }}
      </label>
    </div>
    <p v-if="manualOnly" class="wide" role="status">โหลดรายการสินค้าไม่ได้ กรอกชื่อและหน่วยเองได้</p>
    <label v-if="options.length" class="wide">เลือก{{ labels[type] }}
      <select v-model="choice" required>
        <option :value="null" disabled>เลือกจากรายการ</option>
        <option v-for="p in options" :key="JSON.stringify(p)" :value="p">{{ p.productName }} ({{ p.unit }})</option>
        <option value="new">+ กรอกสินค้าใหม่</option>
      </select>
    </label>
    <label v-if="manual" class="wide">ชื่อ{{ labels[type] }}
      <input v-model="name" required maxlength="255" :placeholder="'ระบุชื่อ' + labels[type]" />
    </label>
    <label>ปริมาณที่ใช้ทั้งหมด
      <input v-model="quantity" inputmode="decimal" placeholder="0.000" required maxlength="13" />
      <small v-if="quantity && !validAmount" role="alert">ระบุค่ามากกว่า 0 สูงสุด 9 หลัก ทศนิยมไม่เกิน 3 ตำแหน่ง</small>
    </label>
    <label>หน่วย
      <select v-model="unit" required :disabled="!manual && !choice">
        <option value="" disabled>เลือกหน่วย</option>
        <option v-for="item in units" :key="item" :value="item">{{ item === 'มล.' ? 'มิลลิลิตร (มล.)' : item }}</option>
        <option :value="null">อื่น ๆ (ระบุเอง)</option>
      </select>
    </label>
    <label v-if="unit === null" class="wide">ระบุหน่วยอื่น
      <input v-model="customUnit" required maxlength="50" placeholder="ระบุชื่อหน่วย" />
    </label>
  </div>
</template>

<style scoped>
.treatment { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; padding:1rem; background:#fffcf6; border-radius:1rem; }
.wide { grid-column:1/-1; }
label { display:grid; min-width:0; gap:.45rem; align-content:start; font-weight:600; }
select, input:not([type=radio]) { width:100%; min-width:0; padding:.6rem .75rem; background:white; border:1px solid #ded3bc; border-radius:.65rem; font-weight:400; }
select:disabled { background:#f0ebdf; }
.types, .types label { display:flex; align-items:center; flex-wrap:wrap; gap:.65rem; }
.types label { padding:.4rem .85rem; border:1px solid #ded3bc; border-radius:2rem; cursor:pointer; }
.types label:has(:checked) { background:#e2ebd8; border-color:#657a4c; }
input[type=radio] { accent-color:#465831; }
button { text-decoration:underline; cursor:pointer; }
small, [role=alert] { color:#9a2626; }
@media(max-width: 38rem) { .treatment { grid-template-columns:minmax(0,1fr); } }
</style>
