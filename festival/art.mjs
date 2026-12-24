// Original artwork, drawn in code so it stays small and works offline.
// Only constants go into this markup, never anything a person typed.
const svg = (cls, box, body, fit) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="${fit}" aria-hidden="true">${body}</svg>`;
  return t.content.firstChild;
};

const CABINS = ['#ffa600', '#fdd34d', '#ff9db5', '#ff5c1a', '#fefbf6', '#00a3a6'];

function wheel(x, y, r) {
  let out = '';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const [px, py] = [x + r * Math.cos(a), y + r * Math.sin(a)].map((n) => n.toFixed(1));
    out += `<path d="M${x} ${y}L${px} ${py}" stroke="#ffe9d6" stroke-width=".8"/><circle cx="${px}" cy="${py}" r="3.4" fill="${CABINS[i % 6]}"/>`;
  }
  return `<path d="M${x} ${y}L${x - 17} ${y + r + 16}M${x} ${y}L${x + 17} ${y + r + 16}" stroke="#ffe9d6" stroke-width="2.4"/>
    <g fill="none" stroke="#ffe9d6"><circle cx="${x}" cy="${y}" r="${r}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 0.62}"/></g>
    ${out}<circle cx="${x}" cy="${y}" r="4" fill="#ffa600"/>`;
}

function palm(x, y, s) {
  const fronds = [[-19, 5], [-17, -6], [-7, -13], [7, -13], [17, -6], [19, 5]]
    .map(([dx, dy]) => `M0 0Q${dx * 0.6} ${dy - 8} ${dx} ${dy}Q${dx * 0.5} ${dy - 2} 0 0`).join('');
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#1d3a22"><path d="M-1.3 0Q1 26 -2.4 54H2.8Q3.4 26 1.3 0Z"/><path d="${fronds}"/></g>`;
}

export const scene = () => svg('scene', '0 0 400 180', `
  <path d="M0 128L38 104 66 116 112 82 150 108 188 92 232 118 276 86 318 110 356 90 400 112V180H0Z" fill="#8c1f56" opacity=".55"/>
  <path d="M0 146L52 126 98 140 150 120 214 142 262 126 330 144 400 128V180H0Z" fill="#5d1a45" opacity=".75"/>
  ${wheel(318, 92, 42)}
  <path d="M0 160Q100 148 200 158T400 154V180H0Z" fill="#1d3a22"/>
  ${palm(376, 108, 0.95)}${palm(256, 118, 0.75)}${palm(236, 128, 0.55)}`, 'xMaxYMax slice');

export const vine = () => {
  let leaves = '';
  for (let i = 0; i < 13; i++) {
    const x = 14 + i * 30, up = i % 2 ? 1 : -1;
    leaves += `<path d="M${x} 13q${6} ${up * 10} 15 ${up * 8}q-3 ${-up * 9} -15 ${-up * 8}" fill="${i % 3 ? '#5d8a35' : '#3f6e2f'}"/>`;
  }
  const flower = (x, y, c) => Array.from({ length: 6 }, (_, i) =>
    `<ellipse cx="${x}" cy="${y - 5}" rx="2.6" ry="5" fill="${c}" transform="rotate(${i * 60} ${x} ${y})"/>`).join('') + `<circle cx="${x}" cy="${y}" r="2.4" fill="#7d3b00"/>`;
  return svg('vine', '0 0 400 26', `<path d="M0 13Q50 8 100 13T200 13T300 13T400 13" fill="none" stroke="#3f6e2f" stroke-width="3"/>
    ${leaves}${flower(62, 13, '#ffa600')}${flower(208, 13, '#ff809e')}${flower(338, 13, '#ffa600')}`, 'none');
};
