export function validateMaintenance(form, houses) {
  const errors = {};
  if (!houses.some(h => h.houseId === form.houseId)) errors.houseId = 'กรุณาเลือกโรงเรือนในฟาร์มนี้';
  if (!form.maintenanceDate) errors.maintenanceDate = 'กรุณาเลือกวันที่บำรุงรักษา';
  if (form.cost === '') errors.cost = 'กรุณากรอกค่าใช้จ่าย หากไม่มีค่าใช้จ่ายให้กรอก 0';
  else if (form.cost < 0) errors.cost = 'ค่าใช้จ่ายต้องไม่ติดลบ';
  else if (form.cost > 9999999999.99) errors.cost = 'ค่าใช้จ่ายต้องไม่เกิน 9,999,999,999.99 บาท';
  else if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(form.cost))) errors.cost = 'กรุณากรอกตัวเลขที่มีทศนิยมไม่เกิน 2 ตำแหน่ง';
  if (!form.description.trim()) errors.description = 'กรุณาระบุรายละเอียดการบำรุงรักษา';
  return errors;
}
