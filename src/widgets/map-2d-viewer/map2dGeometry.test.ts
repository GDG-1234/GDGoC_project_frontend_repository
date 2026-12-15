import { describe, expect, it } from 'vitest';
import { clampMapPixel, isNearPoint, toLatLng } from './map2dGeometry';

describe('map2dGeometry', () => {
  it('toLatLng는 픽셀 좌표 (x, y)를 Leaflet [y, x] 튜플로 변환한다', () => {
    expect(toLatLng({ x: 1100, y: 2600 })).toEqual([2600, 1100]);
  });

  it('isNearPoint는 유클리드 거리가 threshold 미만일 때만 true를 반환한다', () => {
    expect(isNearPoint({ x: 100, y: 100 }, { x: 103, y: 104 }, 6)).toBe(true);
    expect(isNearPoint({ x: 100, y: 100 }, { x: 103, y: 104 }, 5)).toBe(false);
    expect(isNearPoint({ x: 100, y: 100 }, null, 50)).toBe(false);
  });

  it('clampMapPixel은 좌표를 반올림하고 지도 경계 [0, width/height] 안으로 고정한다', () => {
    expect(
      clampMapPixel({ lat: 2600.4, lng: 1100.6 }, { width: 3000, height: 5333 })
    ).toEqual({ x: 1101, y: 2600 });
    expect(
      clampMapPixel({ lat: -20, lng: 4500 }, { width: 3000, height: 5333 })
    ).toEqual({ x: 3000, y: 0 });
  });
});
