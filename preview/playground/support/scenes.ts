/* Made-up landscapes for the preview: a sky, a far ridge and a near one, as SVG. */
export function scene(sky: [string, string], far: string, near: string, sun: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 400' preserveAspectRatio='xMidYMid slice'><defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${sky[0]}'/><stop offset='1' stop-color='${sky[1]}'/></linearGradient></defs><rect width='300' height='400' fill='url(%23s)'/><circle cx='210' cy='120' r='34' fill='${sun}' opacity='.85'/><path d='M0 260 L70 190 L130 240 L200 170 L300 250 L300 400 L0 400Z' fill='${far}'/><path d='M0 320 L90 260 L170 310 L250 270 L300 300 L300 400 L0 400Z' fill='${near}'/></svg>`
  return `data:image/svg+xml;utf8,${svg.replace(/#/g, "%23")}`
}
