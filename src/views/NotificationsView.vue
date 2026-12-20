<script setup>
import { useRouter } from 'vue-router';
import { Bell, ChevronRight } from 'lucide-vue-next';
import { useFinanceNotices } from '@/stores/financeNotices';
import { useAuthStore } from '@/stores/authStore';
import PlaceholderView from './PlaceholderView.vue';
const auth = useAuthStore();
const notices = useFinanceNotices();
const router = useRouter();
const labels = { APPROVED:'อนุมัติคำขอยกเลิกแล้ว', REJECTED:'ปฏิเสธคำขอยกเลิกแล้ว', PENDING:'รออนุมัติการยกเลิก' };
const time = new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'});
function view(item) {
  notices.read(item);
  router.push({ name:'finance-records', query:{ month:item.date.slice(0,7), record:String(item.record_id) } });
}
</script>
<template>
  <PlaceholderView v-if="auth.isFarmStaff"/>
  <section v-else class="inbox">
    <h1><Bell :size="22"/> การแจ้งเตือน</h1>
    <p v-if="notices.error" role="alert">โหลดการแจ้งเตือนไม่สำเร็จ <button @click="notices.refresh()">ลองอีกครั้ง</button></p>
    <p v-else-if="!notices.ready">กำลังโหลด…</p>
    <p v-else-if="!notices.items.length">ยังไม่มีการแจ้งเตือนเกี่ยวกับคำขอยกเลิก</p>
    <button class="item" v-for="item in notices.items" :key="item.id" @click="view(item)">
      <span>
        <strong :class="item.status">{{labels[item.status]}}</strong>
        <b v-if="notices.unread(item) && item.status!=='PENDING'">ใหม่</b>
        <small>{{time.format(new Date(item.event_time))}}</small>
        {{item.kind==='INCOME'?'รายรับ':'รายจ่าย'}} · {{item.name}} · {{Number(item.amount).toLocaleString('th-TH',{minimumFractionDigits:2})}} บาท
        <small>{{item.status==='PENDING'?item.requester+' · '+item.reason:item.response || 'ดูรายละเอียดรายการ'}}</small>
      </span>
      <ChevronRight :size="18"/>
    </button>
  </section>
</template>
<style scoped>
.inbox{max-width:1000px;margin:auto;padding:clamp(12px,3vw,32px);color:#252c20}
h1,.item{display:flex;align-items:center;gap:12px}
h1{font-size:23px;font-weight:700;margin-bottom:22px}
.item{width:100%;text-align:left;justify-content:space-between;border-radius:14px;border:1px solid #e6dfcb;background:#fffdf7;padding:17px;margin:10px 0;overflow-wrap:anywhere}
button{cursor:pointer}.item:hover{border-color:#3b4a2a}small{display:block;color:#686653;margin:4px 0}
strong{color:#3b4a2a}.REJECTED{color:#b63a21}.PENDING{color:#88530c}
b{margin-left:10px;background:#ffe4b0;border-radius:12px;padding:2px 8px;font-size:12px}
svg{flex:none}
</style>
