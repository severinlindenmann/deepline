// Stance icons (PER-346): 7x7 pixels each as [x, y]: chevrons >> (Aggressive), a shield (Protective), a ring (Defensive).
// Drawn on the field over the fleet (renderer.js) and as the SVG on the stance button (main.js).
export const STANCE_ICON = {
  aggressive: [[0,0],[1,1],[2,2],[3,3],[2,4],[1,5],[0,6],[3,0],[4,1],[5,2],[6,3],[5,4],[4,5],[3,6]],
  protective: [[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[6,0],[0,1],[6,1],[0,2],[6,2],[0,3],[6,3],[1,4],[5,4],[2,5],[4,5],[3,6]],
  defensive: [[2,0],[3,0],[4,0],[1,1],[5,1],[0,2],[6,2],[0,3],[6,3],[0,4],[6,4],[1,5],[5,5],[2,6],[3,6],[4,6],[3,3]],
};
export const stanceSvg = (key, px = 22) => `<svg viewBox="-1 -1 9 9" width="${px}" height="${px}" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${STANCE_ICON[key].map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')}"/></svg>`;
