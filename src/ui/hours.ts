/** Heat colours by hour: white-hot at the fire, cooling through orange, red and violet to icy blue. */
const STOPS = ['#fff4b8', '#ffc23d', '#ff8a2a', '#ff4d5e', '#d24dff', '#7b7bff', '#3fc8ff', '#7cf3ff'];

export function hourColor(h: number): string {
  return STOPS[Math.max(0, Math.min(STOPS.length - 1, Math.round(h)))]!;
}

/** Dark text on hot colours, light text on cold ones. */
export function hourInk(h: number): string {
  return h <= 2 ? '#2a1204' : '#ffffff';
}
