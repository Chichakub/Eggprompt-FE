<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import {inventoryApi} from '@/services/api';
import {useAuthStore} from '@/stores/authStore';
const auth=useAuthStore();
import { Search, Plus, Phone, Pencil, X, Building2, PackageOpen } from 'lucide-vue-next';

const categories = ['ทั้งหมด', 'อาหารสัตว์', 'ยาและวัคซีน', 'วิตามินและอาหารเสริม', 'น้ำยาฆ่าเชื้อ', 'ไก่รุ่น', 'บรรจุภัณฑ์', 'อุปกรณ์'];
const suppliers=ref([]), loading=ref(false), saving=ref(false), loadError=ref('');
let loadVersion=0, searchTimer;
async function load(){
 clearTimeout(searchTimer);
 const version=++loadVersion;loading.value=true;loadError.value='';
 try{
  const [partners,history]=await Promise.all([inventoryApi.suppliers({ search: search.value.trim() }),inventoryApi.movements()]);
  if(version!==loadVersion)return;
  suppliers.value=partners.data.map(s=>{
   const receipts=history.data.filter(m=>m.kind==='RECEIPT'&&m.supplierId===s.id);
   const products=[...new Map(receipts.map(m=>[m.itemId,{name:m.name,price:Number(m.price),unit:m.unit}]).reverse()).values()];
   return {...s,products,receipts,certificates:[]};
  });
 }catch(e){if(version===loadVersion){suppliers.value=[];loadError.value=e.response?.data?.message||'โหลดข้อมูลซัพพลายเออร์ไม่สำเร็จ';}}
 finally{if(version===loadVersion)loading.value=false;}
}
onMounted(load);
watch(()=>auth.effectiveFarmId,()=>{editing.value=false;suppliers.value=[];load()});
const search = ref(''), category = ref('ทั้งหมด'), selectedId = ref(1), editing = ref(false), editingId = ref(null);
watch(search,()=>{clearTimeout(searchTimer);++loadVersion;loading.value=true;suppliers.value=[];searchTimer=setTimeout(load,300)});
onBeforeUnmount(()=>{clearTimeout(searchTimer);++loadVersion});
const notice = ref('');
const filtered = computed(() => suppliers.value.filter(s => category.value === 'ทั้งหมด' || s.category === category.value));
const selected = computed(() => filtered.value.find(s => s.id === selectedId.value) || filtered.value[0]);

const money = value => new Intl.NumberFormat('th-TH', {maximumFractionDigits:0}).format(value);
const draft = ref({});
function openForm(supplier) {
  editingId.value = supplier?.id ?? null; formError.value='';
  draft.value = { name: '', category: 'อาหารสัตว์', contact: '', phone: '', line: '', address: '', taxId: '', credit: '', payment: '', leadTime: '', active:true, ...supplier };
  editing.value = true;
}
async function save() {
 if(saving.value||!draft.value.name.trim())return;
 saving.value=true;notice.value='';const farm=auth.effectiveFarmId;
 try{
  const {name,category:supplierCategory,contact,phone,line,address,taxId,credit,payment,leadTime,active}=draft.value;
  const payload={name,category:supplierCategory,contact,phone,line,address,taxId,credit,payment,leadTime,active};
  const result=editingId.value!==null?await inventoryApi.updateSupplier(editingId.value,payload):await inventoryApi.createSupplier(payload);
  if(farm!==auth.effectiveFarmId)return;
  selectedId.value=result.data.id;search.value='';category.value='ทั้งหมด';editing.value=false;
  notice.value='บันทึกข้อมูลเรียบร้อยแล้ว';await load();
 }catch(e){if(farm===auth.effectiveFarmId)formError.value=e.response?.data?.message||'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่';}
 finally{saving.value=false;}
}
const formError=ref('');
const contactFields = [['contact','ผู้ติดต่อ'],['phone','โทรศัพท์'],['line','LINE'],['address','ที่อยู่'],['taxId','เลขผู้เสียภาษี'],['credit','เครดิต'],['payment','วิธีชำระ'],['leadTime','ระยะเวลาจัดส่ง']];
</script>

<template>
  <section class="suppliers-page">
    <header class="page-heading"><div><h1>จัดการซัพพลายเออร์</h1><p>{{ suppliers.length }} ราย · ข้อมูลผู้จำหน่ายประจำฟาร์ม</p></div><button class="primary" @click="openForm()"><Plus :size="15"/> เพิ่มซัพพลายเออร์</button></header>
    <p v-if="loading" class="demo-note" role="status">กำลังโหลดข้อมูล…</p><p v-if="loadError" role="alert" class="notice">{{ loadError }} <button class="text-button" @click="load">ลองใหม่</button></p>
    <p v-if="notice" role="status" class="notice">{{ notice }}</p>
    <div class="supplier-layout">
      <aside class="supplier-directory" aria-label="รายการซัพพลายเออร์">
        <label class="search-field"><Search :size="16"/><input v-model="search" aria-label="ค้นหาซัพพลายเออร์" placeholder="ค้นหาชื่อ ผู้ติดต่อ โทรศัพท์ หรือเลขภาษี" type="search" maxlength="100"/></label>
        <div class="category-filters" aria-label="ประเภทซัพพลายเออร์"><button v-for="item in categories" :key="item" :aria-pressed="category === item" :class="{active:category === item}" @click="category = item">{{ item }}</button></div>
        <div class="supplier-list"><button v-for="supplier in filtered" :key="supplier.id" class="supplier-item" :class="{selected:selected?.id === supplier.id}" :aria-pressed="selected?.id === supplier.id" @click="selectedId = supplier.id"><strong>{{ supplier.name }}</strong><span class="category-tag">{{ supplier.category }}</span><span class="balance">{{ supplier.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน' }}</span></button><div v-if="!filtered.length && !loading && !loadError" class="empty"><Search :size="25"/><p>ไม่พบซัพพลายเออร์</p><button class="text-button" @click="search='';category='ทั้งหมด'">ล้างตัวกรอง</button></div></div>
      </aside>
      <main v-if="selected" class="supplier-detail" aria-label="รายละเอียดซัพพลายเออร์">
        <header class="detail-heading"><div><h2>{{ selected.name }}</h2><span class="category-tag">{{ selected.category }}</span></div><div class="detail-actions"><a v-if="selected.phone" class="secondary" :href="`tel:${selected.phone.replace(/[^+\d]/g,'')}`"><Phone :size="13"/> โทรหา</a><button class="secondary" @click="openForm(selected)"><Pencil :size="13"/> แก้ไขข้อมูล</button></div></header>
        <div class="detail-grid">
          <article class="panel contact-panel"><h3>ข้อมูลติดต่อและการค้า</h3><dl><div v-for="([key,label],index) in contactFields" :key="key" :class="{divider:index === 4}"><dt>{{ label }}</dt><dd>{{ selected[key] || 'ยังไม่ระบุ' }}</dd></div></dl></article>
          <article class="panel performance-panel"><h3>สรุปการรับสินค้า</h3><dl class="metrics"><div><dt>รายการรับเข้าล่าสุด</dt><dd>{{ selected.receipts.length }} รายการ</dd></div><div><dt>มูลค่ารับเข้าในรายการที่แสดง</dt><dd class="amount">฿{{ money(selected.receipts.reduce((n,m)=>n+Number(m.qty)*Number(m.price),0)) }}</dd></div><div><dt>สถานะผู้จำหน่าย</dt><dd>{{ selected.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน' }}</dd></div></dl><p class="muted">อ้างอิงประวัติเคลื่อนไหวล่าสุดไม่เกิน 100 รายการของฟาร์ม</p></article>
        </div>
        <article class="panel products-panel"><h3>สินค้าและราคาจากรายการรับเข้าล่าสุด</h3><div v-if="selected.products.length" class="table-scroll"><table><thead><tr><th>สินค้า</th><th>ราคาล่าสุด</th><th>หน่วย</th></tr></thead><tbody><tr v-for="product in selected.products" :key="product.name"><td><strong>{{ product.name }}</strong></td><td>฿{{ money(product.price) }}</td><td>{{ product.unit }}</td></tr></tbody></table></div><div v-else class="empty compact"><PackageOpen :size="24"/><p>ยังไม่มีข้อมูลสินค้าและราคา</p></div></article>
        <article class="panel orders-panel"><h3>ประวัติรับสินค้าจากซัพพลายเออร์</h3><div v-if="selected.receipts.length" class="table-scroll"><table><thead><tr><th>รหัสรับเข้า</th><th>สินค้า / ล็อต</th><th>จำนวน</th><th>มูลค่า</th><th>วันที่</th></tr></thead><tbody><tr v-for="order in selected.receipts" :key="order.id"><td><strong>RC-{{ order.id }}</strong></td><td>{{ order.name }}<small style="display:block">{{ order.lot }}</small></td><td>{{ money(order.qty) }} {{ order.unit }}</td><td>฿{{ money(Number(order.qty)*Number(order.price)) }}</td><td>{{ new Date(order.createdAt).toLocaleDateString('th-TH') }}</td></tr></tbody></table></div><div v-else class="empty compact"><PackageOpen :size="24"/><p>ยังไม่มีประวัติรับสินค้าจากซัพพลายเออร์</p></div></article>
      </main>
      <div v-else class="no-selection"><Building2 :size="42"/><p>ไม่พบข้อมูลที่ตรงกับการค้นหา</p></div>
    </div>
    <div v-if="editing" class="modal-backdrop" @click.self="!saving && (editing=false)" @keydown.esc="!saving && (editing=false)"><section class="supplier-modal" role="dialog" aria-modal="true" aria-labelledby="supplier-form-title"><header><h2 id="supplier-form-title">{{ editingId !== null ? 'แก้ไขข้อมูลซัพพลายเออร์' : 'เพิ่มซัพพลายเออร์' }}</h2><button aria-label="ปิดฟอร์ม" class="icon-button" @click="!saving && (editing=false)"><X :size="21"/></button></header><p class="muted">ข้อมูลจะบันทึกในฟาร์มที่กำลังใช้งาน</p><form @submit.prevent="save"><label class="full">ชื่อบริษัท / ซัพพลายเออร์ <span class="debt">*</span><input v-model="draft.name" required maxlength="255" autofocus/></label><label class="full">ประเภท<select v-model="draft.category"><option v-for="item in categories.slice(1)" :key="item">{{ item }}</option></select></label><label class="full">สถานะ<select v-model="draft.active"><option :value="true">ใช้งานอยู่</option><option :value="false">ปิดใช้งาน</option></select></label><label v-for="[key,label] in contactFields" :key="key" :class="{full:key === 'address'}">{{ label }}<input v-model="draft[key]" :type="key === 'phone' ? 'tel' : 'text'" :maxlength="key === 'address' ? 500 : 255"/></label><p v-if="formError" role="alert" class="debt full">{{ formError }}</p><footer class="full"><button type="button" class="secondary" @click="!saving && (editing=false)">ยกเลิก</button><button class="primary" type="submit" :disabled="saving">{{ saving ? 'กำลังบันทึก…' : 'บันทึกข้อมูล' }}</button></footer></form></section></div>
  </section>
</template>

<style scoped>
.suppliers-page{max-width:1440px;margin:0 auto;padding:18px 16px 40px;color:#292921;font-size:12px}.page-heading,.detail-heading{display:flex;justify-content:space-between;align-items:center;gap:18px}.page-heading{margin-bottom:10px}h1{font-size:25px;line-height:1.4;font-weight:700;margin:0 0 5px}h2{font-size:19px;font-weight:700;line-height:1.5;margin:0 0 5px}h3{font-size:13px;font-weight:600;margin:0 0 15px}.page-heading p{color:#858176;font-size:12px;margin:0}button,a,input,select{font:inherit}button,a{transition:background .15s,border-color .15s}button{cursor:pointer}button:focus-visible,a:focus-visible{outline:3px solid #c99744;outline-offset:3px}.primary,.secondary{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:8px;white-space:nowrap;text-decoration:none;color:inherit;font-weight:500}.primary{background:#f7d28b;border:1px solid #f7d28b;padding:11px 15px}.primary:hover{background:#f1c16a}.secondary{background:#eae6d8;border:1px solid #ddd6c3;padding:6px 11px}.secondary:hover{background:#e0dac8}.demo-note{font-size:11px;color:#867b64;margin:0 0 22px}.notice{padding:10px 14px;border-radius:8px;background:#e8efdf;margin-bottom:15px}.supplier-layout{display:grid;grid-template-columns:minmax(245px,32%) minmax(0,1fr);gap:24px}.supplier-directory,.supplier-detail{min-width:0}.search-field{display:flex;align-items:center;gap:9px;border:1px solid #ddd6c5;border-radius:11px;padding:9px 12px;color:#a09b90;background:#ffffff45}.search-field input{width:100%;min-width:0;outline:none;border:0;background:transparent;color:#333}.search-field:focus-within{outline:2px solid #a5ad88}.category-filters{display:flex;flex-wrap:wrap;gap:6px;margin:13px 0 16px}.category-filters button,.category-tag{border:0;border-radius:20px;background:#e1ddcd;padding:3px 11px;font-size:11px;line-height:1.5;display:inline-block}.category-filters button.active{background:#2e412f;color:white}.supplier-list{display:flex;flex-direction:column;gap:10px;max-height:780px;overflow-y:auto;padding:1px 3px 3px 0}.supplier-item{text-align:left;border:1px solid transparent;border-radius:13px;padding:15px;background:#e9e7dc;display:flex;align-items:flex-start;flex-direction:column;gap:7px;color:inherit}.supplier-item:hover{background:#e3e0d2}.supplier-item.selected{border-color:#efa63b;background:#fcf9f2}.supplier-item strong{font-size:13px;font-weight:600;line-height:1.6}.balance{font-size:11px;color:#8c897f}.debt{color:#df442d}.detail-heading{min-height:55px;margin-bottom:15px}.detail-actions{display:flex;gap:7px}.detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.panel{background:white;border:1px solid #e3ddcf;border-radius:17px;padding:18px;margin-bottom:16px}.contact-panel{min-height:270px}dl{margin:0}.contact-panel dl>div{display:grid;grid-template-columns:95px minmax(0,1fr);gap:9px;padding:4px 0;line-height:1.6}.contact-panel dt,.metrics dt{color:#888477;font-size:11px}dd{margin:0;overflow-wrap:anywhere}.divider{border-top:1px solid #e8dece;margin-top:5px;padding-top:8px!important}.metrics>div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #e8dece}.metrics>div:first-child{padding-top:0}.metrics dd{font-size:17px;font-weight:700;text-align:right}.metrics dd.amount{font-size:25px}.performance-panel h3{margin:14px 0 7px;font-size:11px}.certificate{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 0 0}.certificate strong{font-size:11px;font-weight:500;display:block}.certificate small{display:block;color:#8a847b;font-size:10px;margin-top:2px}.certificate>span{background:#dce8d7;color:#3a6e33;border-radius:4px;padding:3px 7px;white-space:nowrap;font-size:10px}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:12px;text-align:left}th{font-size:11px;color:#8c877b;font-weight:400;white-space:nowrap}th,td{padding:12px 15px;border-bottom:1px solid #e9e0d1}td{white-space:nowrap}td strong{font-weight:600}tbody tr:last-child td{border-bottom:0}.products-panel th:first-child,.products-panel td:first-child{width:37%}.price-change{color:#d87b12}.sparkline{width:110px;height:34px;display:block}.status-pill{display:inline-block;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:500}.good{background:#dce8d7;color:#347344}.warning{background:#f9dfb6;color:#9d611b}.muted{font-size:11px;color:#8c877b}.empty{padding:25px;text-align:center;color:#8b897b;display:flex;align-items:center;flex-direction:column;gap:7px}.empty p{margin:3px 0}.empty.compact{padding:20px}.text-button{background:none;border:0;color:#53663e;text-decoration:underline}.no-selection{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:350px;color:#8b897b}.modal-backdrop{position:fixed;inset:0;background:#17201565;z-index:100;display:flex;align-items:center;justify-content:center;padding:20px}.supplier-modal{background:#fcf9f2;border-radius:20px;padding:25px;max-height:90vh;overflow-y:auto;width:580px;max-width:100%;box-shadow:0 20px 80px #0003}.supplier-modal header{display:flex;justify-content:space-between;align-items:center;gap:15px}.icon-button{background:none;border:0;padding:5px}.supplier-modal form{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}.supplier-modal label{font-size:12px;display:block}.supplier-modal input,.supplier-modal select{display:block;width:100%;box-sizing:border-box;border:1px solid #dcd4c1;border-radius:8px;background:white;padding:10px;margin-top:5px}.full{grid-column:1/-1}.supplier-modal footer{display:flex;justify-content:flex-end;gap:9px;margin-top:8px}@media(min-width:1550px){.suppliers-page{padding-top:28px}}@media(max-width:1150px){.detail-grid{grid-template-columns:1fr}.contact-panel{min-height:0}.detail-heading{align-items:flex-start;flex-direction:column;gap:10px}.supplier-layout{grid-template-columns:minmax(220px,30%) minmax(0,1fr)}}@media(max-width:720px){.suppliers-page{padding:8px 0 25px}.page-heading{align-items:flex-start}h1{font-size:21px}.primary{padding:9px;font-size:11px}.supplier-layout{grid-template-columns:1fr}.supplier-list{max-height:265px}.detail-heading{flex-direction:row}.detail-grid{grid-template-columns:1fr}.panel{padding:15px}.supplier-modal form{grid-template-columns:1fr}.supplier-modal label{grid-column:1}.detail-actions{flex-wrap:wrap}}
</style>
