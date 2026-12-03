// Nominal thermal raster scale, not physical CSS millimeters or a calibrated feed.
// 384 dots / 48 mm; reference: https://github.com/eliorpom-cmd/print-on-my-desk/blob/main/docs/09-protocol.md#10--paper-feed-measured
export const RASTER_DOTS_PER_MM = 8;
// Existing leading paper margin measured by the user; visual accounting only.
export const PREVIEW_TOP_MARGIN_MM = 9;

export function rulerGeometry(rows, displayHeight) {
  if (!Number.isInteger(rows) || rows < 1 || rows > 4096 || !Number.isFinite(displayHeight) || displayHeight <= 0) throw new Error('Dimensiones de regla no válidas.');
  const contentMillimeters = rows / RASTER_DOTS_PER_MM;
  const millimeters = contentMillimeters + PREVIEW_TOP_MARGIN_MM;
  const topMarginHeight = PREVIEW_TOP_MARGIN_MM * RASTER_DOTS_PER_MM * displayHeight / rows;
  const ticks = Array.from({length:Math.floor(millimeters)+1},(_,mm)=>({
    millimeters:mm,
    y:mm * RASTER_DOTS_PER_MM * displayHeight / rows,
    kind:mm % 10 === 0 ? 'cm' : mm % 5 === 0 ? 'half' : 'mm',
    label:mm % 10 === 0 ? String(mm/10) : ''
  }));
  return {millimeters,contentMillimeters,topMarginHeight,height:displayHeight+topMarginHeight,ticks};
}

export function watchPreviewRuler(canvas, svg, topMargin) {
  const ns = 'http://www.w3.org/2000/svg';
  const element = (name, attrs = {}) => {
    const node = document.createElementNS(ns,name);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    return node;
  };
  let previous = '';
  const draw = () => {
    const height = canvas.getBoundingClientRect().height;
    if (!height) return;
    const key = `${canvas.height}:${height}`;
    if (key === previous) return;
    previous = key;
    const geometry = rulerGeometry(canvas.height,height);
    topMargin.style.height = `${geometry.topMarginHeight}px`;
    svg.setAttribute('height',String(geometry.height));
    svg.setAttribute('viewBox',`0 0 40 ${geometry.height}`);
    svg.setAttribute('aria-label',`Regla orientativa: ${geometry.millimeters} mm de alto, incluidos ${PREVIEW_TOP_MARGIN_MM} mm de margen superior ya existentes; centímetros numerados, marcas cada 5 mm y cada milímetro. No representa el tamaño físico en pantalla.`);
    const nodes = [element('line',{x1:2,x2:2,y1:0,y2:geometry.height,class:'ruler-axis'})];
    for (const tick of geometry.ticks) {
      const group = element('g',{'data-mm':tick.millimeters,'data-kind':tick.kind,transform:`translate(0 ${tick.y})`});
      group.append(element('line',{x1:2,x2:tick.kind === 'cm' ? 17 : tick.kind === 'half' ? 12 : 7,y1:0,y2:0}));
      const label = element('text',{x:20,y:3});
      label.textContent = tick.label;
      group.append(label);
      nodes.push(group);
    }
    svg.replaceChildren(...nodes);
  };
  const resize = new ResizeObserver(draw);
  const raster = new MutationObserver(draw);
  resize.observe(canvas);
  raster.observe(canvas,{attributes:true,attributeFilter:['height','width']});
  draw();
  return () => { resize.disconnect(); raster.disconnect(); };
}
