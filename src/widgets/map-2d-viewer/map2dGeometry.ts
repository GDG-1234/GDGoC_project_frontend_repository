export const DEFAULT_ZOOM = -1; // 배율 약 50%
export const LABEL_HIDE_ZOOM = -1.55; // 이보다 더 축소되면 건물 라벨을 점으로 줄인다
export const MAX_FIT_ZOOM = 0;

export function toLatLng(p: { x: number; y: number }): [number, number] {
  return [p.y, p.x];
}

export function isNearPoint(
  a: { x: number; y: number },
  b: { x: number; y: number } | null | undefined,
  threshold: number
): boolean {
  return b ? Math.hypot(a.x - b.x, a.y - b.y) < threshold : false;
}

export function clampMapPixel(
  latlng: { lat: number; lng: number },
  bounds: { width: number; height: number }
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(bounds.width, Math.round(latlng.lng))),
    y: Math.max(0, Math.min(bounds.height, Math.round(latlng.lat))),
  };
}
