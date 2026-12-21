const key = "hyperstrike.range.fov";
export const fieldsOfView = [60, 65, 70, 76, 80, 85, 90, 95, 100];
let degrees = 76;
const listeners = new Set<() => void>();
try {
  const saved = Number(localStorage.getItem(key));
  if (fieldsOfView.includes(saved)) degrees = saved;
} catch {
  /* private browsing */
}
export function rangeFov() {
  return degrees;
}
export function setRangeFov(next: number) {
  if (!fieldsOfView.includes(next) || degrees === next) return;
  degrees = next;
  try {
    localStorage.setItem(key, String(next));
  } catch {
    /* session only */
  }
  for (const listener of listeners) listener();
}
export function onRangeFov(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
