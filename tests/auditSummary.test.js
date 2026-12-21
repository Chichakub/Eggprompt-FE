import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAudit } from '../src/composables/auditSummary.js';
const event = (action,old,next,extra={}) => prepareAudit({action,old_json:JSON.stringify(old),new_json:JSON.stringify(next),...extra});
test('audit summaries keep full changes for the dialog',()=>{
  const row=event('UPDATE',{capacity:500,width_m:2,length_m:3,status:'ACTIVE'},{capacity:600,width_m:4,length_m:5,status:'ACTIVE'});
  assert.deepEqual(row.changes,['capacity','width_m','length_m']);
  assert.equal(row.old.capacity,500);
  assert.equal(row.next.capacity,600);
});
test('audit previews for creation, cancellation, deletion and login',()=>{
  assert.equal(event('CREATE',{},{feed_weight_kg:25},{related_house:'โรงเรือน A'}).summary,'อาหาร 25 กก. · โรงเรือน A');
  assert.match(event('CANCEL_APPROVED',{},{status:'APPROVED'},{category_name:'ขายไข่',related_amount:2000}).summary,/ขายไข่ · 2,000 บาท/);
  assert.match(event('DELETE',{house_name:'A'},{}).summary,/โรงเรือน A/);
  assert.equal(event('LOGIN',{},{}).summary,'—');
});

import { matchesAudit, auditPage } from '../src/composables/auditSummary.js';
for (const role of ['Farm Staff','Finance Staff','Farm Admin','Super Admin']) {
  test('search formatted details for '+role,()=>{
    const feed=event('CREATE',{},{feed_weight_kg:10,lot_number:'123'},{actor_name:'actor01',farm_name:'Main Farm'});
    for(const term of ['อาหาร','10 กก.','ล็อต 123','อาหาร 10 กก. · ล็อต 123'])
      assert.ok(matchesAudit(feed,term,role));
    assert.equal(matchesAudit(feed,'actor01',role),role==='Farm Admin');
    assert.ok(matchesAudit(feed,'actor01','Super Admin',true));
    assert.equal(matchesAudit(feed,'Main Farm','Super Admin',true),false);
    assert.equal(matchesAudit(feed,'Main Farm',role),role==='Super Admin');
    assert.ok(matchesAudit(event('UPDATE',{capacity:500},{capacity:600}),'ความจุ 500 → 600',role));
    const finance=event('CANCEL_APPROVED',{},{},{finance_kind:'INCOME',category_name:'ขายไข่',related_amount:2000});
    assert.ok(matchesAudit(finance,'รายรับ · ขายไข่ · 2,000 บาท',role));
    assert.ok(matchesAudit(finance,'2000 บาท',role));
  });
}
test('search beyond the first page and keep the next match',async()=>{
  const items=Array.from({length:105},(_,i)=>({id:105-i,action:'CREATE',old_json:'{}',new_json:i<51?'{}':'{"feed_weight_kg":10}'}));
  const list=async({before})=>({data:items.filter(r=>!before || r.id<before).slice(0,51)});
  const page=before=>auditPage(list,{search:'อาหาร 10 กก.'},before,'Farm Staff',()=>true);
  const first=await page();
  assert.equal(first.rows.length,50);
  assert.ok(first.more);
  const next=await page(first.rows.at(-1).id);
  assert.deepEqual(next.rows.map(r=>r.id),[4,3,2,1]);
  assert.equal(next.more,false);
});

for (const role of ['Farm Staff','Finance Staff','Farm Admin','Super Admin']) {
  test('exclude popup-only fields from detail search for '+role,()=>{
    const egg = event('CREATE',{}, {total_egg_count:10,grade_1_qty:10},{related_house:'โรงเรือน 1'});
    assert.equal(egg.summary,'10 ฟอง · โรงเรือน 1');
    assert.equal(matchesAudit(egg,'ไข่',role),false);
    assert.ok(matchesAudit(egg,'10 ฟอง · โรงเรือน 1',role));
    const edit = event('UPDATE',{capacity:50,width_m:4,reference:'hidden'},{capacity:60,width_m:5,reference:'secret'});
    assert.ok(matchesAudit(edit,'ความจุ 50 → 60',role));
    assert.ok(matchesAudit(edit,'+ อีก 1 รายการ',role));
    for (const term of ['hidden','secret','เลขอ้างอิง']) assert.equal(matchesAudit(edit,term,role),false);
  });
}

test('private fields show names only unless the API supplied values',()=>{
  const hidden=event('UPDATE',{address:{hidden:true,before:true}},{address:{hidden:true}});
  assert.deepEqual(hidden.hidden,['address']);
  assert.ok(matchesAudit(hidden,'ที่อยู่ฟาร์ม','Farm Staff'));
  const visible=event('UPDATE',{phone_number:'0123'},{phone_number:'0456'});
  for (const role of ['Farm Staff','Finance Staff','Farm Admin','Super Admin']) {
    assert.ok(matchesAudit(visible,'เบอร์โทรศัพท์ 0123 → 0456',role));
  }
  assert.equal(event('UPDATE_PRIVATE',{},{}).action,'UPDATE');
});

test('central activity and last known values on soft deletion',()=>{
  assert.ok(matchesAudit(event('LOGIN',{},{}),'ส่วนกลาง','Super Admin'));
  const deleted = event('DELETE',{feed_weight_kg:12,lot_number:'123'}, {});
  assert.match(deleted.summary,/อาหาร 12 กก./);
  assert.ok(matchesAudit(deleted,'ล็อต 123','Farm Admin'));
});

test('discard results if the farm changes while loading',async()=>{
  let current=true;
  const page=await auditPage(async()=>{current=false;return {data:[{}]}},{},null,'Super Admin',()=>current,true);
  assert.equal(page,undefined);
});

test('popup omits empty and unchanged fields but retains zero, false and cleared values',()=>{
  assert.deepEqual(event('CREATE',{},{deleted_at:null,dead_count:0,is_active:false}).keys,['dead_count','is_active']);
  assert.deepEqual(event('UPDATE',{status:'ACTIVE',address:'A'},{status:'ACTIVE',address:null}).keys,['address']);
});
