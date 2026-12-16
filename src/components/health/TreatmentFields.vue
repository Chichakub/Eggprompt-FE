<script setup>
import { ChevronDown } from 'lucide-vue-next';
import BaseButton from '@/components/form/BaseButton.vue';
import BaseInput from '@/components/form/BaseInput.vue';
import { labels } from '@/composables/treatmentEntry.js';

const props = defineProps({
  fields: { type: Object, required: true },
  mode: { type: String, required: true },
  today: { type: String, required: true },
});
const emit = defineEmits(['retry']);
const {
  type, flocks, flockId, date, choice, name, unit, quantity, loading, failed, manualOnly,
  flock, manual, units, customUnit, validAmount, dateError,
  id, open, active, items, show, input, choose, keydown,
} = props.fields;
</script>

<template>
  <p v-if="loading" role="status">กำลังโหลดฝูงไก่และสินค้า…</p>
  <p v-else-if="failed || !flocks.length" role="alert">
    {{ failed ? 'โหลดฝูงไก่ไม่สำเร็จ' : 'โรงเรือนนี้ไม่มีฝูงที่พร้อมรับยาและวัคซีน' }}
    <BaseButton variant="secondary" @click="emit('retry')">ลองใหม่</BaseButton>
  </p>
  <div v-else class="treatment">
    <label class="treatment-select">ฝูงไก่ <span aria-hidden="true">*</span>
      <select v-model="flockId" required>
        <option :value="null" disabled>เลือกฝูงไก่</option>
        <option v-for="f in flocks" :key="f.flockId" :value="f.flockId">
          {{ f.flockCode }} · {{ f.currentCount.toLocaleString('th-TH') }} ตัว
        </option>
      </select>
    </label>
    <BaseInput id="treatment-date" v-model="date" type="date" label="วันที่ให้"
      :min="flock?.receivedDate" :max="today" :error="dateError" required />
    <div v-if="mode === 'medicine'" class="wide types">
      <span>ประเภทสินค้า</span>
      <label v-for="key in ['MEDICINE', 'VITAMIN']" :key="key">
        <input v-model="type" type="radio" name="productType" :value="key" />
        {{ labels[key] }}
      </label>
    </div>
    <p v-if="manualOnly" class="wide" role="status">โหลดรายการสินค้าไม่ได้ กรอกชื่อและหน่วยเองได้</p>
    <div class="wide relative min-w-0">
      <label :for="id" class="mb-2 block text-[11px] font-medium">
        ชื่อ{{ labels[type] }} <span class="text-red-600" aria-hidden="true">*</span>
      </label>
      <div class="relative">
        <input :id="id" :value="name" :placeholder="'ค้นหาหรือพิมพ์ชื่อ' + labels[type] + 'ใหม่'" maxlength="255" required
          role="combobox" autocomplete="off" aria-autocomplete="list" :aria-expanded="open && items.length > 0"
          :aria-controls="id + '-list'" :aria-activedescendant="open && active >= 0 ? id + '-' + active : undefined"
          class="min-h-10 w-full rounded-[9px] border border-[#e9dfd0] bg-[#fffdfa] py-2 pl-3 pr-9 text-xs outline-none focus:border-[#8b9a74] focus:ring-2 focus:ring-[#8b9a74]/20"
          @focus="show" @click="show" @input="input" @blur="open = false" @keydown="keydown" />
        <ChevronDown class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" :size="16" aria-hidden="true" />
      </div>
      <ul v-show="open && items.length" :id="id + '-list'" role="listbox" :aria-label="'ชื่อ' + labels[type]"
        class="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-[#ded3bc] bg-white p-1 text-xs shadow-lg">
        <li v-for="(item, i) in items" :id="id + '-' + i" :key="i" role="option" :aria-selected="active === i"
          class="cursor-pointer rounded-md px-3 py-2 [overflow-wrap:anywhere] hover:bg-[#e5ecd9]"
          :class="{ 'bg-[#e5ecd9]': active === i }" @mousedown.prevent @click="choose(item)">{{ item.label }}</li>
      </ul>
    </div>
    <BaseInput id="treatment-quantity" v-model="quantity" label="ปริมาณที่ใช้ทั้งหมด"
      inputmode="decimal" placeholder="0.000" required :maxlength="13"
      :error="quantity && !validAmount ? 'ระบุค่ามากกว่า 0 สูงสุด 9 หลัก ทศนิยมไม่เกิน 3 ตำแหน่ง' : ''" />
    <label class="treatment-select">หน่วย <span aria-hidden="true">*</span>
      <select v-model="unit" required :disabled="!manual && !choice">
        <option value="" disabled>เลือกหน่วย</option>
        <option v-for="item in units" :key="item" :value="item">{{ item === 'มล.' ? 'มิลลิลิตร (มล.)' : item }}</option>
        <option :value="null">อื่น ๆ (ระบุเอง)</option>
      </select>
    </label>
    <BaseInput v-if="unit === null" id="treatment-custom-unit" v-model="customUnit" class="wide"
      label="ระบุหน่วยอื่น" required :maxlength="50" placeholder="ระบุชื่อหน่วย" />
  </div>
</template>

<style scoped>
.treatment { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; padding:1rem; background:#fffcf6; border-radius:1rem; }
.treatment-select { min-width:0; font-size:11px; font-weight:500; }
.treatment-select span { color:#dc2626; }
.treatment-select select {
  display:block; width:100%; margin-top:.5rem; min-height:2.5rem; padding:.5rem .75rem;
  border:1px solid #e9dfd0; border-radius:9px; background:#fffdfa; font-size:.75rem; font-weight:400;
}
.treatment-select select:focus-visible { outline:2px solid #8b9a74; }
.treatment-select select:disabled { background:#f0ebdf; }
.wide { grid-column:1/-1; }
.types, .types label { display:flex; align-items:center; flex-wrap:wrap; gap:.65rem; }
.types label { padding:.4rem .85rem; border:1px solid #ded3bc; border-radius:2rem; cursor:pointer; }
.types label:has(:checked) { background:#e2ebd8; border-color:#657a4c; }
.types input[type=radio] { accent-color:#465831; }
@media(max-width: 38rem) { .treatment { grid-template-columns:minmax(0,1fr); } }
[role=alert] { color:#9a2626; }
</style>
