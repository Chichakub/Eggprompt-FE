import { computed, ref, watch } from 'vue';

export const labels = { MEDICINE: 'ยา', VITAMIN: 'วิตามิน', VACCINE: 'วัคซีน' };
const unitsByType = {
  MEDICINE: ['มล.', 'ลิตร', 'กรัม', 'กิโลกรัม', 'ขวด', 'ซอง', 'เม็ด', 'หลอด'],
  VACCINE: ['โดส', 'มล.', 'ขวด', 'หลอด'],
  VITAMIN: ['มล.', 'ลิตร', 'กรัม', 'กิโลกรัม', 'ขวด', 'ซอง', 'เม็ด'],
};

export function useTreatmentEntry(props) {
  const type = ref(props.mode === 'vaccine' ? 'VACCINE' : 'MEDICINE');
  const flocks = ref([]), products = ref([]);
  const flockId = ref(null), date = ref(props.today);
  const choice = ref(null), name = ref(''), unit = ref(''), quantity = ref('');
  const loading = ref(false), failed = ref(false), manualOnly = ref(false);
  const flock = computed(() => flocks.value.find(f => f.flockId === flockId.value));
  const options = computed(() => products.value.filter(p => p.productType === type.value));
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
    choice.value = null;
    name.value = unit.value = customUnit.value = quantity.value = '';
  }
  return { type, flocks, products, flockId, date, choice, name, unit, quantity, loading, failed,
    manualOnly, flock, options, manual, units, customUnit, validAmount, dateError, entry, clearProduct };
}
