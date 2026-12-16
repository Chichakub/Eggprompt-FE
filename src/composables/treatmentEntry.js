import { computed, nextTick, ref, useId, watch } from 'vue';

export const labels = { MEDICINE: 'ยา', VITAMIN: 'วิตามิน', VACCINE: 'วัคซีน' };
const unitsByType = {
  MEDICINE: ['มล.', 'ลิตร', 'กรัม', 'กิโลกรัม', 'ขวด', 'ซอง', 'เม็ด', 'หลอด'],
  VACCINE: ['โดส', 'มล.', 'ขวด', 'หลอด'],
  VITAMIN: ['มล.', 'ลิตร', 'กรัม', 'กิโลกรัม', 'ขวด', 'ซอง', 'เม็ด'],
};

function useProductSearch(options, name, choice) {
  const productOptions = computed(() => options.value.map(p => ({
    name: p.productName, label: `${p.productName} (${p.unit})`, value: p,
  })));
  function selectProduct(product) {
    choice.value = product ?? (name.value.trim() ? 'new' : null);
  }

  const id = useId();
  const open = ref(false), active = ref(-1), filter = ref(false);
  const items = computed(() => {
    const query = name.value.trim().toLowerCase();
    const matches = productOptions.value.filter(o => !filter.value || o.label.toLowerCase().includes(query));
    if (query && !productOptions.value.some(o => o.name.toLowerCase() === query)) {
      matches.push({ label: `+ ใช้ชื่อสินค้าใหม่ “${name.value.trim()}”`, name: name.value.trim(), value: null });
    }
    return matches;
  });
  function show() {
    if (open.value) return;
    filter.value = false;
    active.value = -1;
    open.value = true;
  }
  function input(event) {
    name.value = event.target.value;
    open.value = filter.value = true;
    active.value = -1;
    const exact = productOptions.value.filter(o => o.name.toLowerCase() === name.value.trim().toLowerCase());
    selectProduct(exact.length === 1 ? exact[0].value : null);
  }
  function choose(item) {
    name.value = item.name;
    selectProduct(item.value);
    open.value = false;
  }
  function keydown(event) {
    if (event.isComposing) return;
    if (event.key === 'Escape' && open.value) {
      event.preventDefault();
      open.value = false;
    } else if (event.key === 'Enter' && open.value) {
      event.preventDefault();
      if (items.value[active.value]) choose(items.value[active.value]);
      else open.value = false;
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      show();
      const n = items.value.length;
      if (!n) return;
      active.value = event.key === 'ArrowDown' ? (active.value + 1) % n : active.value <= 0 ? n - 1 : active.value - 1;
      nextTick(() => document.getElementById(id + '-' + active.value)?.scrollIntoView({ block: 'nearest' }));
    }
  }
  return { id, open, active, items, show, input, choose, keydown };
}

export function useTreatmentEntry(props) {
  const type = ref(props.mode === 'vaccine' ? 'VACCINE' : 'MEDICINE');
  const flocks = ref([]), products = ref([]);
  const flockId = ref(null), date = ref(props.today);
  const choice = ref(null), name = ref(''), unit = ref(''), quantity = ref('');
  const loading = ref(false), failed = ref(false), manualOnly = ref(false);
  const flock = computed(() => flocks.value.find(f => f.flockId === flockId.value));
  const options = computed(() => products.value.filter(p => p.productType === type.value));
  const search = useProductSearch(options, name, choice);
  const customUnit = ref('');
  const units = computed(() => {
    const defaults = unitsByType[type.value];
    const saved = choice.value?.unit;
    return saved && !defaults.includes(saved) ? [...defaults, saved] : defaults;
  });
  watch(type, clearProduct, { flush: 'sync' });
  watch(choice, product => {
    unit.value = product?.unit ?? '';
    customUnit.value = quantity.value = '';
  }, { flush: 'sync' });
  const manual = computed(() => !options.value.length || choice.value === 'new');
  const validAmount = computed(() => /^\d{1,9}(\.\d{1,3})?$/.test(quantity.value) && Number(quantity.value) > 0);
  const dateError = computed(() => {
    if (!date.value || !flock.value) return '';
    if (date.value < flock.value.receivedDate) return 'วันที่ให้ต้องไม่ก่อนวันที่รับฝูง';
    if (date.value > props.today) return 'วันที่ให้ต้องไม่เกินวันนี้';
    return '';
  });
  const entry = computed(() => {
    const productName = manual.value ? name.value.trim() : choice.value?.productName;
    const productUnit = (unit.value ?? customUnit.value).trim();
    if (loading.value || failed.value || !flock.value || !date.value || dateError.value ||
        !productName || !productUnit || !validAmount.value) return null;
    return {
      label: labels[type.value], flockCode: flock.value.flockCode,
      payload: { flockId: flockId.value, recordDate: date.value, productType: type.value,
        productName, quantity: Number(quantity.value), unit: productUnit },
    };
  });
  function clearProduct() {
    search.open.value = false;
    choice.value = null;
    name.value = unit.value = customUnit.value = quantity.value = '';
  }
  return { type, flocks, products, flockId, date, choice, name, unit, quantity, loading, failed,
    manualOnly, flock, manual, units, customUnit, validAmount, dateError, entry, clearProduct, ...search };
}
