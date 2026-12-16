<script setup>
import { computed, onBeforeUnmount, ref, useId } from 'vue';
import { CalendarDays, ArrowUp, ArrowDown } from 'lucide-vue-next';

const value = defineModel({ type: String, required: true });
const props = defineProps({ label: String, min: String, max: String, clearable: Boolean });
const dialog = ref(null);
const trigger = ref(null);
const id = useId();
const year = ref(0), month = ref(0);
const weekdays = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2026, i, 1).toLocaleString('th-TH', { month: 'long' }));
const formatter = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', { day:'2-digit', month:'2-digit', year:'numeric' });
const display = computed(() => value.value ? formatter.format(new Date(value.value + 'T00:00:00')) : 'วว/ดด/ปปปป');
const pad = n => String(n).padStart(2, '0');
const iso = day => [year.value, pad(month.value + 1), pad(day)].join('-');
const offset = computed(() => new Date(year.value, month.value, 1).getDay());
const count = computed(() => new Date(year.value, month.value + 1, 0).getDate());
const allowed = d => (!props.min || d >= props.min) && (!props.max || d <= props.max);
function open() {
  const initial = value.value && allowed(value.value) ? value.value : props.max ||
    new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
  year.value = Number(initial.slice(0, 4));
  month.value = Number(initial.slice(5, 7)) - 1;
}
function position() {
  const panel = dialog.value;
  if (!panel?.matches(':popover-open')) return;
  const rect = trigger.value.getBoundingClientRect();
  const below = rect.bottom + 2;
  const top = below + panel.offsetHeight <= window.innerHeight || rect.top < panel.offsetHeight
    ? below : rect.top - panel.offsetHeight - 2;
  panel.style.top = Math.max(4, Math.min(top, window.innerHeight - panel.offsetHeight - 4)) + 'px';
  panel.style.left = Math.max(4, Math.min(rect.left, window.innerWidth - panel.offsetWidth - 4)) + 'px';
}
function cleanup() {
  window.removeEventListener('resize', position);
  window.removeEventListener('scroll', position, true);
}
function toggle(event) {
  if (event.newState === 'closed') return cleanup();
  position();
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
}
onBeforeUnmount(cleanup);
function move(step) {
  const next = new Date(year.value, month.value + step, 1);
  year.value = next.getFullYear();
  month.value = next.getMonth();
}
function choose(d) {
  value.value = d;
  dialog.value.hidePopover();
  trigger.value.focus({ preventScroll: true });
}
</script>

<template>
  <div class="picker">
    <span>{{ label }}</span>
    <button ref="trigger" type="button" class="trigger" :popovertarget="id" aria-haspopup="dialog" :aria-label="label + ' ' + display" @click="open">
      {{ display }}
      <CalendarDays :size="17" />
    </button>
      <div :id="id" ref="dialog" popover="auto" role="dialog" :aria-label="label" @toggle="toggle">
        <div class="calendar">
          <header>
            <strong aria-live="polite">{{ months[month] }} {{ year + 543 }}</strong>
            <button type="button" aria-label="เดือนก่อนหน้า" :disabled="!!min && iso(1) <= min" @click="move(-1)"><ArrowUp :size="17" /></button>
            <button type="button" aria-label="เดือนถัดไป" :disabled="!!max && iso(count) >= max" @click="move(1)"><ArrowDown :size="17" /></button>
          </header>
          <div class="days">
            <span v-for="day in weekdays" :key="day">{{ day }}</span>
            <button v-for="day in count" :key="day" type="button" :style="day === 1 ? { gridColumnStart: offset + 1 } : null"
              :disabled="!allowed(iso(day))" :aria-pressed="iso(day) === value" @click="choose(iso(day))">{{ day }}</button>
          </div>
          <footer>
            <button v-if="clearable" type="button" @click="choose('')">ล้างวันที่</button>
            <button v-if="max && allowed(max)" type="button" @click="choose(max)">วันนี้</button>
          </footer>
        </div>
      </div>
  </div>
</template>

<style scoped>
.picker { display:grid; gap:.45rem; align-content:start; min-width:0; font-weight:600; }
button { cursor:pointer; display:flex; align-items:center; justify-content:center; border-radius:.6rem; padding:.45rem; }
.trigger { justify-content:space-between; gap:1rem; padding:.6rem .75rem; background:white; border:1px solid #ded3bc; font-weight:400; }
[popover] { position:fixed; inset:auto; margin:0; width:min(17rem,calc(100vw - 8px)); max-height:calc(100dvh - 8px); overflow:auto; border:1px solid #bbb; background:white; color:#252525; box-shadow:0 3px 10px #0002; font-size:.85rem; font-weight:400; }
.calendar { padding:.5rem; }
.calendar button { padding:.25rem; border-radius:.2rem; }
header strong { margin-right:auto; }
header, footer { display:flex; align-items:center; justify-content:space-between; gap:.3rem; }
.days { display:grid; grid-template-columns:repeat(7,1fr); grid-template-rows:auto repeat(6,1.9rem); text-align:center; margin:.4rem 0; }
.days span { font-size:.85rem; color:#605e50; }
button:disabled { opacity:.32; cursor:default; }
button:enabled:hover { background:#eef3fa; }
footer button { color:#075bb6; }
.days button[aria-pressed=true] { background:#086ad8; color:white; }
footer button:last-child { margin-left:auto; }
</style>
