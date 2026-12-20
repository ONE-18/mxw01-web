// La misma geometría medida se dibuja en el canvas que se empaqueta para BLE.
export function layoutRichText(blocks, {size, family, width, measure}) {
  const lines = [];
  let y = 12, number = 0;
  for (const block of blocks) {
    const px = Math.round(size * (block.kind === 'h1' ? 1.5 : block.kind === 'h2' ? 1.25 : 1));
    const fontFor = r => `${r.italic ? 'italic ' : ''}${r.bold || /^h/.test(block.kind) ? 'bold ' : ''}${px}px ${family}`;
    number = block.kind === 'ol' ? number + 1 : 0;
    const marker = block.kind === 'ul' ? '• ' : block.kind === 'ol' ? `${number}. ` : '';
    const markerFont = fontFor({});
    const markerWidth = marker ? measure(marker, markerFont).width : 0;
    const available = width - 24 - markerWidth;
    const firstLine = lines.length;
    let pieces = [], advance = 0, left = 0, right = 0;
    const metrics = (text, font) => {
      const m = measure(text, font);
      return {width:m.width, left:Math.max(0,m.actualBoundingBoxLeft || 0), right:Math.max(m.width,m.actualBoundingBoxRight || 0), ascent:Math.max(px, m.actualBoundingBoxAscent || 0), descent:Math.max(Math.ceil(px*.25),m.actualBoundingBoxDescent || 0)};
    };
    const flush = () => {
      const all = pieces.length ? pieces : [{text:'',font:markerFont,...metrics('',markerFont)}];
      const ascent = Math.max(...all.map(p => p.ascent));
      const descent = Math.max(...all.map(p => p.descent));
      const step = Math.max(Math.ceil(px*1.4),ascent+descent+4);
      lines.push({pieces:all, width:left+right+markerWidth, left, marker, markerWidth, markerFont, baseline:y+ascent, indent:markerWidth});
      y += step;
      if (y+12>4096) throw new RangeError('El texto supera el máximo de 4096 filas. Acórtalo o reduce la letra.');
      pieces=[]; advance=0; left=0; right=0;
    };
    const append = (text, font) => {
      const m=metrics(text,font);
      const nextLeft = pieces.length ? left : m.left;
      if (nextLeft+Math.max(right,advance+m.right)>available) return false;
      pieces.push({text,font,x:advance,...m});
      left=nextLeft; right=Math.max(right,advance+m.right); advance+=m.width;
      return true;
    };
    for (const r of block.runs) {
      const font=fontFor(r);
      for (const token of r.text.split(/(\s+)/).filter(Boolean)) {
        if (append(token,font)) continue;
        if(pieces.length) flush();
        if (/^\s+$/.test(token)) continue;
        if (metrics(token,font).left+metrics(token,font).right<=available) {append(token,font);continue;}
        // Segmenter conserva grafemas (acentos combinados y secuencias emoji).
        const chars=typeof Intl.Segmenter==='function' ? [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(token)].map(s=>s.segment) : [...token];
        for(const char of chars) {
          if(append(char,font)) continue;
          if(pieces.length) flush();
          if(!append(char,font)) throw new RangeError('Un glifo supera el ancho disponible. Reduce la letra o cambia la tipografía.');
        }
      }
    }
    flush();
    // El prefijo solo se dibuja una vez, las continuaciones conservan sangría.
    for(let i=firstLine+1;i<lines.length;i++) lines[i].marker='';
  }
  return {lines,height:Math.max(90,Math.ceil(y+12))};
}
export function drawRichText(ctx, layout, align, width) {
  ctx.fillStyle='#000'; ctx.textAlign='left'; ctx.textBaseline='alphabetic';
  for(const line of layout.lines) {
    const start=align==='center'?(width-line.width)/2:align==='right'?width-12-line.width:12;
    if(line.marker) {ctx.font=line.markerFont;ctx.fillText(line.marker,start,line.baseline);}
    for(const p of line.pieces) {ctx.font=p.font;ctx.fillText(p.text,start+line.indent+line.left+(p.x||0),line.baseline);}
  }
}
