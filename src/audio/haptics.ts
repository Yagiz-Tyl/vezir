// Dokunsal geri bildirim (Vibration API). iOS Safari desteklemez; sessizce yok sayılır.
let enabled = true;

function buzz(pattern: number | number[]): void {
  if (!enabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* desteklenmiyor */
  }
}

export const haptics = {
  setEnabled(v: boolean): void {
    enabled = v;
  },
  select: () => buzz(6),
  move: () => buzz(10),
  capture: () => buzz([14, 20, 10]),
  check: () => buzz([12, 40, 12]),
  end: () => buzz([20, 50, 20, 50, 40]),
  illegal: () => buzz([8, 30, 8]),
};
