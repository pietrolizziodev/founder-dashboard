// Icons drawn for this project on a 20 px grid: one stroke width, no fills.
const PATHS = {
  today: 'M3.5 5.5h13v11h-13zM3.5 9h13M7 3v3.5M13 3v3.5M7 12.5h2.5',
  finance: 'M3 16.5h14M5.5 16V10M10 16V4.5M14.5 16v-4',
  clients: 'M7.5 9.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5c.4-2.9 2.3-4.5 5-4.5s4.6 1.6 5 4.5M13 4.3a2.6 2.6 0 0 1 0 4.9M14.6 12.3c1.6.6 2.6 2 2.9 4.2',
  proposals: 'M3 7h11.5M11 3.5L14.5 7 11 10.5M17 13H5.5M9 9.5L5.5 13 9 16.5',
  settings: 'M3 6h7M14.5 6H17M3 14h2.5M10 14h7M12.25 8.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5zM7.75 16.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5z',
  office: 'M4 17V6l6-3 6 3v11M2.5 17h15M8 17v-3.5h4V17M7.5 8.5h1M11.5 8.5h1M7.5 11h1M11.5 11h1',
  brain: 'M10 10L4.5 5.5M10 10l6-3.5M10 10l-3.5 6M10 10l4.5 5M10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 6.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM16.5 7.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM6.2 17.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM15 16.7a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',
  shared: 'M7.5 14.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12.5 14.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z',
  globe: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM3 10h14M10 3c2 2 2.9 4.3 2.9 7s-.9 5-2.9 7c-2-2-2.9-4.3-2.9-7S8 5 10 3z',
  module: 'M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z',
  plus: 'M10 4v12M4 10h12', close: 'M5 5l10 10M15 5L5 15', check: 'M4.5 10.5l3.5 3.5 7.5-8', more: 'M3.5 6h13M3.5 10h13M3.5 14h13',
  edit: 'M4 16l.7-3L13 4.7a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2L7 15.3 4 16z', trash: 'M4 6h12M8 6V4h4v2M5.5 6l.7 10.5h7.6L14.5 6',
  open: 'M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7', late: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6.5V10l2.5 2', up: 'M10 16V4.5M5.5 9L10 4.5 14.5 9', down: 'M10 4v11.5M5.5 11l4.5 4.5 4.5-4.5',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name] || PATHS.module);
  svg.append(path);
  return svg;
}
