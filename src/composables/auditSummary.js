export const fields = {
  email:"อีเมล",full_name:"ชื่อ-นามสกุล",phone_number:"เบอร์โทรศัพท์",user_code:"รหัสผู้ใช้",
  address:"ที่อยู่ฟาร์ม",tax_id:"เลขประจำตัวผู้เสียภาษี",owner_name:"ชื่อเจ้าของฟาร์ม",
  livestock_reg_number:"เลขทะเบียนฟาร์ม",supplier:"ผู้จำหน่าย",health_certificate:"ใบรับรองสุขภาพ",
  description:"คำอธิบาย",egg_lot_number:"ล็อตไข่",remark:"หมายเหตุ",symptom_note:"บันทึกอาการ",
  party:"คู่ค้า",details:"รายละเอียด",reason:"เหตุผล",response:"ผลการพิจารณา",
  name:"ชื่อ", farm_name:"ชื่อฟาร์ม", username:"ชื่อผู้ใช้", user_role:"บทบาท", position:"ตำแหน่ง", is_active:"เปิดใช้งาน",
  house_name:"ชื่อโรงเรือน", capacity:"ความจุ", house_id:"รหัสโรงเรือน", flock_code:"รหัสฝูง", flock_id:"เลขฝูง",
  record_date:"วันที่", status:"สถานะ", current_count:"จำนวนปัจจุบัน", dead_count:"จำนวนตาย", cull_count:"จำนวนคัดออก",
  record_id:"เลขรายการ", category_id:"เลขหมวดหมู่", amount:"จำนวนเงิน", payment:"วิธีชำระ", reference:"เลขอ้างอิง",
  kind:"ประเภท", deleted_at:"วันที่ลบ", feed_weight_kg:"น้ำหนักอาหาร (กก.)", product_name:"ผลิตภัณฑ์", quantity:"จำนวน",
  width_m:"ความกว้าง (ม.)",length_m:"ความยาว (ม.)",breed_name:"สายพันธุ์",breed_code:"รหัสสายพันธุ์",
  breed_id:"เลขสายพันธุ์",initial_count:"จำนวนเริ่มต้น",live_hen_count:"ไก่มีชีวิต",total_egg_count:"ไข่ทั้งหมด",
  collection_round:"รอบเก็บไข่",defective_qty:"ไข่เสีย",lot_number:"ล็อต",unit:"หน่วย",product_type:"ประเภทผลิตภัณฑ์",
  vaccinated:"ได้รับวัคซีน",received_date:"วันที่รับ",initial_age_weeks:"อายุเริ่มต้น (สัปดาห์)",price_per_bird:"ราคาต่อตัว",
  initial_average_weight_g:"น้ำหนักเฉลี่ย (กรัม)",last_built_or_renovated_date:"วันที่ปรับปรุง",start_date:"วันเริ่มต้น",
  subscription_status:"สถานะสมาชิก",setup_completed_at:"ตั้งค่าเสร็จ",onboarding_required:"ต้องตั้งค่าบัญชี",
  grade_jumbo_qty:"ไข่จัมโบ้", ...Object.fromEntries([0,1,2,3,4,5].map(n => [`grade_${n}_qty`,`ไข่เบอร์ ${n}`]))
};
const values = {INCOME:"รายรับ",EXPENSE:"รายจ่าย",CASH:"เงินสด",TRANSFER:"โอนเงิน",PENDING:"รออนุมัติ",APPROVED:"อนุมัติ",REJECTED:"ปฏิเสธ"};
export const display = (key,v) => v?.hidden === true ? "ไม่มีข้อมูลย้อนหลัง" : v == null ? "—" : typeof v === "boolean" ? (v?"ใช่":"ไม่") :
  (["kind","payment","status"].includes(key) && Object.hasOwn(values,v) ? values[v] : v);

const priority = ['house_name','farm_name','username','breed_name','flock_code','name','product_name',
  'amount','feed_weight_kg','total_egg_count','dead_count','cull_count','quantity','capacity','initial_count',
  'user_role','kind','payment','collection_round','lot_number','record_date'];

export function prepareAudit(row) {
  if (row.action === 'UPDATE_PRIVATE') row = {...row, action:'UPDATE'};
  const old = JSON.parse(row.old_json) ?? {};
  const next = JSON.parse(row.new_json) ?? {};
  const keys = [...new Set([...Object.keys(old), ...Object.keys(next)])].filter(k =>
    (old[k] != null || next[k] != null) && (row.action !== "UPDATE" || old[k] !== next[k]));
  const changes = row.action === 'UPDATE' ? keys : [];
  const hidden = keys.filter(k => old[k]?.hidden === true || next[k]?.hidden === true);
  let summary = changes.length ? '' : '—';
  const original = row.action === 'DELETE' && row.created_json && Object.keys(old).every(k => k === 'deleted_at');
  const data = row.action === 'DELETE' ? (original ? JSON.parse(row.created_json) : old) : next;
  if (row.action.startsWith('CANCEL_') || (row.entity === 'finance_records' && !changes.length)) {
    const amount = data.amount ?? row.related_amount;
    summary = [values[row.finance_kind], row.category_name,
      amount != null && Number(amount).toLocaleString('th-TH',{maximumFractionDigits:2})+' บาท',
      !row.category_name && values[data.payment]].filter(Boolean).join(' · ') || display('status',next.status);
  } else if (['CREATE','DELETE'].includes(row.action)) {
    const parts = priority.filter(k => data[k] != null && data[k] !== '').map(k => {
      const value = display(k,data[k]);
      if (k === 'feed_weight_kg') return 'อาหาร '+value+' กก.';
      if (k === 'quantity') return value+' '+(data.unit || '');
      if (k === 'total_egg_count') return value+' ฟอง';
      if (k === 'capacity' || k === 'initial_count') return fields[k]+' '+value+' ตัว';
      return fields[k]+' '+value;
    });
    if (row.related_house) parts.splice(1,0,row.related_house);
    summary = parts.length ? (original ? 'เมื่อสร้าง · ' : '') + parts.slice(0,2).join(' · ')
      : next.deleted_at ? 'ลบรายการแล้ว' : '—';
  }
  return {...row,old,next,keys,changes,summary,hidden};
}

// Search the same formatted strings that the table renders, including Thai units.
function normalize(text) {
  return String(text).normalize('NFC').toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/->/g,'→')
    .replace(/[\s·]+/g,'');
}

export function matchesAudit(row, search, role, inspecting = false) {
  const terms = [row.summary, ...row.changes.slice(0,2).map(k => row.hidden.includes(k) ? fields[k] || k :
    `${fields[k] || k} ${display(k,row.old[k])} → ${display(k,row.next[k])}`)];
  if (row.changes.length > 2) terms.push(`+ อีก ${row.changes.length-2} รายการ`);
  const candidates = [terms.join(' ')];
  if ((role === 'Super Admin' && inspecting) || role === 'Farm Admin') candidates.push(row.actor_name);
  if (role === 'Super Admin' && !inspecting) candidates.push(row.farm_id || "ส่วนกลาง",row.farm_name);
  const needle = normalize(search);
  return candidates.some(v => v != null && normalize(v).includes(needle));
}

export async function auditPage(list, filters, before, role, current, inspecting = false) {
  const {search, ...params} = filters;
  const results = [];
  // The API returns 50 records plus one lookahead. Keep the cursor exclusive.
  while (current()) {
    const {data} = await list({...params,before});
    if (!current()) return;
    for (const raw of data.slice(0,50)) {
      const row = prepareAudit(raw);
      if (!search || matchesAudit(row,search,role,inspecting)) results.push(row);
      if (results.length === 51) break;
    }
    if (data.length <= 50 || !search || results.length > 50)
      return {rows:results.slice(0,50),more:results.length > 50 || (!search && data.length > 50)};
    before = data[49].id;
  }
}
