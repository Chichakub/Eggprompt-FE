<script setup>
defineProps({ model: { type: Object, required: true }, houses: Array, placeholder: String, partial: Boolean });
</script>
<template>
  <div class="records">
    <form class="criteria" @submit.prevent="model.load()">
      <label>ค้นหา<input v-model="model.filters.search" type="search" maxlength="100" :placeholder="placeholder" /></label>
      <label>ตั้งแต่วันที่<input v-model="model.filters.from" type="date" /></label>
      <label>ถึงวันที่<input v-model="model.filters.to" type="date" /></label>
      <label>โรงเรือน<select v-model="model.filters.houseId" aria-label="กรองโรงเรือน">
        <option value="">ทุกโรงเรือน</option>
        <option v-for="h in houses" :key="h.houseId" :value="h.houseId">{{ h.houseName }}</option>
      </select></label>
      <slot name="extra" />
      <button type="submit">ค้นหา</button>
      <button type="button" @click="model.clear()">ล้างตัวกรอง</button>
    </form>
    <p v-if="model.loading" role="status">กำลังโหลดประวัติ…</p>
    <p v-else-if="model.error" role="alert">{{ model.error }} <button type="button" @click="model.load()">ลองใหม่</button></p>
    <template v-else-if="!model.data?.items.length">
      <p v-if="!model.refreshError && !partial" role="status">ไม่พบรายการที่ตรงกับตัวกรอง</p>
    </template>
    <slot v-else :rows="model.data.items" />
    <nav v-if="model.data?.items.length || (model.refreshError && model.data?.totalItems)" aria-label="หน้าประวัติ">
      <span>{{ model.data.totalItems }} รายการ</span>
      <button type="button" :disabled="model.data.page <= 1" @click="model.load(model.data.page - 1)">ก่อนหน้า</button>
      <span aria-live="polite">หน้า {{ model.data.page }} / {{ model.data.totalPages }}</span>
      <button type="button" :disabled="model.data.page >= model.data.totalPages" @click="model.load(model.data.page + 1)">ถัดไป</button>
    </nav>
  </div>
</template>
<style scoped>
.records{min-width:0;max-width:100%;color:#35432f;font-size:.9rem}
.criteria,nav{display:flex;flex-wrap:wrap;align-items:end;gap:.7rem;padding:1rem}
.criteria label,.criteria :deep(label){display:grid;gap:.3rem;min-width:135px;flex:1;color:#58644e;font-size:.83rem}
.criteria label:first-child{flex:2;min-width:180px}
.criteria input,.criteria :deep(select),button{box-sizing:border-box;min-width:0;border:1px solid #dadfce;background:white;color:#35432f;border-radius:.65rem;padding:.55rem .7rem;font:inherit}
button{cursor:pointer}button[type=submit]{background:#405a31;color:white}button:disabled{opacity:.45;cursor:default}
nav{align-items:center;justify-content:flex-end}nav span:first-child{margin-right:auto}
p{padding:1.3rem;text-align:center}p[role=alert]{color:#973326}
</style>
