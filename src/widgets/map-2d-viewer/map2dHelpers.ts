import * as L from 'leaflet';

// 지도 이미지 픽셀 좌표를 그대로 LatLng으로 쓰는 CRS.
// 명세 1.2: 원점은 왼쪽 위(0,0), x는 오른쪽, y는 아래쪽으로 증가한다.
// 기본 CRS.Simple은 y가 위로 증가하므로 y축 방향만 뒤집어(transformation) 준다.
// 따라서 모든 좌표는 [y, x] 순서(= Leaflet의 [lat, lng])로 넣는다.
export const PixelCRS: L.CRS = L.extend({}, L.CRS.Simple, {
  transformation: new L.Transformation(1, 0, 1, 0),
});

// API 응답 문자열은 innerHTML 대신 textContent로 넣는다.
export function makeEl(className: string, text?: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// 출발/도착 핀 (물방울 모양 SVG). 뾰족한 끝이 좌표 위치다.
export function makePinEl(variant: 'pin-from' | 'pin-to'): HTMLElement {
  const wrap = makeEl(`map2d-pin ${variant}`);
  wrap.innerHTML = `
    <svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true">
      <path d="M15 1C7.3 1 1 7.2 1 14.8 1 25.4 15 37 15 37s14-11.6 14-22.2C29 7.2 22.7 1 15 1z"
            class="map2d-pin-body" />
      <circle cx="15" cy="15" r="5" fill="#ffffff" />
    </svg>`;
  return wrap;
}

export function makeIcon(
  inner: HTMLElement,
  anchor: 'center' | 'above' | 'above-step' | 'below'
): L.DivIcon {
  return L.divIcon({
    html: inner,
    className: `map2d-lf-marker lf-${anchor}`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function buildFallbackSvg(width: number, height: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    <pattern id="pixelGrid100" width="100" height="100" patternUnits="userSpaceOnUse">
      <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#e4e4e7" stroke-width="2" />
    </pattern>
    <pattern id="pixelGrid500" width="500" height="500" patternUnits="userSpaceOnUse">
      <rect width="500" height="500" fill="url(#pixelGrid100)" />
      <path d="M 500 0 L 0 0 0 500" fill="none" stroke="#d4d4d8" stroke-width="4" />
    </pattern>`;
  svg.appendChild(defs);
  [{ fill: '#f8fafc' }, { fill: 'url(#pixelGrid500)' }].forEach((attrs) => {
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('width', String(width));
    rect.setAttribute('height', String(height));
    rect.setAttribute('fill', attrs.fill);
    svg.appendChild(rect);
  });
  return svg;
}
