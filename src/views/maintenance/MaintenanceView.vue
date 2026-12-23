<script setup>
import { computed, ref, watch } from 'vue';
import { useAuthStore } from '@/stores/authStore';
import { houseApi, maintenanceApi } from '@/services/api';
import { validateMaintenance } from '@/composables/maintenanceValidation';

const auth = useAuthStore();
const houses = ref([]);
const rows = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const success = ref('');
const money = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' });

function blank() {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return { houseId: '', maintenanceDate: today, description: '', cost: '' };
}
const form = ref(blank());
const submitted = ref(false);
const errors = computed(() => submitted.value ? validateMaintenance(form.value, houses.value) : {});
let version = 0;

async function load() {
  const farm = auth.effectiveFarmId;
  const id = ++version;
  error.value = '';
  loading.value = !!farm;
  if (!farm) return;
  try {
    const [options, history] = await Promise.all([houseApi.list({ farmId: farm }), maintenanceApi.list(farm)]);
    if (id !== version) return;
    houses.value = options.data;
    rows.value = history.data;
  } catch {
    if (id === version) error.value = 'โหลดโรงเรือนและประวัติไม่สำเร็จ';
  } finally {
    if (id === version) loading.value = false;
  }
}

watch(() => auth.effectiveFarmId, () => {
  submitted.value = false;
  houses.value = [];
  rows.value = [];
  form.value = blank();
  success.value = '';
  saving.value = false;
  load();
}, { immediate: true });

async function save() {
  const id = version;
  if (saving.value || loading.value || !auth.effectiveFarmId) return;
  success.value = '';
  error.value = '';
  submitted.value = true;
  if (Object.keys(errors.value).length) return;
  const description = form.value.description.trim();
  saving.value = true;
  try {
    await maintenanceApi.create(auth.effectiveFarmId, { ...form.value, description });
    if (id !== version) return;
    submitted.value = false;
    form.value = blank();
    success.value = 'บันทึกการบำรุงรักษาแล้ว';
    rows.value = [];
  } catch (e) {
    if (id === version) error.value = e.response?.data?.message || 'บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูล';
    return;
  } finally {
    if (id === version) saving.value = false;
  }
  await load();
}
</script>

<template>
  <div class="maintenance">
    <h1>การบำรุงรักษา</h1>
    <p v-if="!auth.effectiveFarmId">กรุณาเลือกฟาร์มก่อนบันทึกข้อมูล</p>
    <template v-else>
      <form novalidate @submit.prevent="save">
        <h2>บันทึกการบำรุงรักษา</h2>
        <fieldset :disabled="loading || saving || !houses.length">
          <label>โรงเรือน
            <select v-model="form.houseId" :aria-invalid="!!errors.houseId" required>
              <option disabled value="">เลือกโรงเรือน</option>
              <option v-for="h in houses" :key="h.houseId" :value="h.houseId">{{ h.houseName }}</option>
            </select>
            <small v-if="errors.houseId" role="alert">{{ errors.houseId }}</small>
          </label>
          <label>วันที่บำรุงรักษา
            <input v-model="form.maintenanceDate" type="date" :aria-invalid="!!errors.maintenanceDate" required />
            <small v-if="errors.maintenanceDate" role="alert">{{ errors.maintenanceDate }}</small>
          </label>
          <label>ค่าใช้จ่าย (บาท)
            <input v-model.number="form.cost" type="number" min="0" max="9999999999.99" step="0.01" placeholder="ไม่มีค่าใช้จ่ายให้กรอก 0" :aria-invalid="!!errors.cost" required />
            <small v-if="errors.cost" role="alert">{{ errors.cost }}</small>
          </label>
          <label class="wide">รายละเอียด
            <textarea v-model="form.description" rows="3" maxlength="2000" :aria-invalid="!!errors.description" required placeholder="เช่น เปลี่ยนพัดลมระบายอากาศ"></textarea>
            <small v-if="errors.description" role="alert">{{ errors.description }}</small>
          </label>
          <button type="submit">{{ saving ? 'กำลังบันทึก…' : 'บันทึก' }}</button>
        </fieldset>
        <p v-if="!loading && !error && !houses.length">ยังไม่มีโรงเรือนในฟาร์มนี้</p>
        <p v-if="success" role="status">{{ success }}</p>
        <p v-if="error" role="alert">{{ error }} <button type="button" :disabled="saving" @click="load">โหลดข้อมูลใหม่</button></p>
      </form>
      <section>
        <h2>ประวัติการบำรุงรักษา</h2>
        <p v-if="loading" role="status">กำลังโหลดข้อมูล…</p>
        <p v-else-if="!rows.length && !error">ยังไม่มีรายการบำรุงรักษา</p>
        <div v-else-if="rows.length" class="scroll">
          <table>
            <thead><tr><th>วันที่</th><th>โรงเรือน</th><th>รายละเอียด</th><th>ผู้บันทึก</th><th>ค่าใช้จ่าย (บาท)</th></tr></thead>
            <tbody>
              <tr v-for="row in rows" :key="row.maintenanceId">
                <td>{{ dateFormat.format(new Date(row.maintenanceDate + 'T00:00:00')) }}</td>
                <td>{{ row.houseName }}</td><td>{{ row.description }}</td><td>{{ row.recorder }}</td>
                <td>{{ money.format(row.cost) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.maintenance { display:grid; gap:20px; color:#20332e; min-width:0; grid-template-columns:minmax(0,1fr) }
h1 { display:flex; align-items:center; gap:10px; margin:0; font-size:24px }
form,section { background:white; border:1px solid #dfe7e4; border-radius:16px; padding:clamp(16px,3vw,26px); min-width:0 }
h2 { margin:0 0 18px; font-size:18px }
fieldset { margin:0; padding:0; border:0; min-width:0; display:grid; gap:16px; grid-template-columns:repeat(3,minmax(0,1fr)) }
label { display:grid; align-content:start; gap:6px; font-weight:500; min-width:0 }
[aria-invalid=true] { border-color:#ab3125 }
input,select,textarea,button { font:inherit; border-radius:9px; padding:10px 12px }
input,select,textarea { min-width:0; border:1px solid #cddad5; background:white; color:inherit }
textarea { resize:vertical }
.wide,button { grid-column:1/-1 }
button { justify-self:end; color:white; background:#157354; border:0; padding-inline:24px; cursor:pointer }
button:disabled { opacity:.55; cursor:default }
[role=alert] { color:#ab3125 }
[role=status] { color:#157354 }
.scroll { overflow:auto }
table { width:100%; border-collapse:collapse; text-align:left; min-width:660px }
th,td { padding:12px; border-bottom:1px solid #e4ebe8; vertical-align:top }
th { background:#f2f7f5; white-space:nowrap }
td:nth-child(3) { white-space:pre-wrap; overflow-wrap:anywhere; min-width:180px }
th:last-child,td:last-child { text-align:right; font-variant-numeric:tabular-nums }
@media(max-width:760px) { fieldset { grid-template-columns:minmax(0,1fr) } button { justify-self:stretch } }
</style>
