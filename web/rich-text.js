// Adaptadores de impresión. El parser/serializador Markdown es el de TOAST UI.
export const plainText=blocks=>blocks.map(b=>b.runs.map(r=>r.text).join('')).join('\n');
export const escapeHTML=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const plainHTML=value=>value.replace(/\r\n?/g,'\n').split('\n').map(line=>`<p>${escapeHTML(line)||'<br>'}</p>`).join('');
const run=(text,bold=false,italic=false)=>({text,bold,italic});
const unsupported=()=>{throw new RangeError('Formato no admitido: HTML, enlaces, imágenes, código, tablas o citas. Se conserva la fuente Markdown.');};
export function markdownToBlocks(root) {
  const blocks=[];
  function inline(node,bold=false,italic=false) {
    const out=[];
    for(let n=node.firstChild;n;n=n.next) {
      if(n.type==='text')out.push(run(n.literal||'',bold,italic));
      else if(['linebreak','softbreak'].includes(n.type))out.push(run('\n',bold,italic));
      else if(['strong','emph'].includes(n.type))out.push(...inline(n,bold||n.type==='strong',italic||n.type==='emph'));
      else unsupported();
    }
    return out;
  }
  function visit(node,kind='p',depth=0) {
    let previous=null;
    for(let n=node.firstChild;n;n=n.next) {
      if(!depth&&previous?.sourcepos&&n.sourcepos)for(let line=previous.sourcepos[1][0]+1;line<n.sourcepos[0][0];line++)blocks.push({kind:'p',runs:[run('')]});
      previous=n;
      if(n.type==='list') {
        if(depth)throw new RangeError('Las listas anidadas no se admiten. Simplifica la lista en Markdown.');
        if(n.listData?.task)unsupported();
        visit(n,n.listData?.type==='ordered'?'ol':'ul',depth+1);
      }else if(n.type==='item')visit(n,kind,depth);
      else if(['paragraph','heading'].includes(n.type)) {
        if(n.type==='heading'&&n.level>2)unsupported();
        let current={kind:n.type==='heading'?`h${n.level}`:kind,runs:[]};
        const flush=()=>{if(!current.runs.length)current.runs.push(run(''));blocks.push(current);current={kind:'p',runs:[]};};
        for(const r of inline(n))r.text.split('\n').forEach((text,i)=>{if(i)flush();if(text)current.runs.push({...r,text});});
        flush();
      }else unsupported();
    }
  }
  if(root)visit(root);
  return blocks.length?blocks:[{kind:'p',runs:[run('')]}];
}
// Se recibe únicamente HTML generado por getHTML y saneado. template es inerte.
export function htmlToBlocks(html) {
  const template=document.createElement('template');template.innerHTML=html;
  const blocks=[];
  function visit(node,kind='p',depth=0,bold=false,italic=false,current=null) {
    if(node.nodeType===3) {
      if(current)current.runs.push(run(node.textContent,bold,italic));
      else if(node.textContent.trim())unsupported();
      return;
    }
    const tag=node.nodeName.toLowerCase();
    if(['ul','ol'].includes(tag)) {
      if(depth)throw new RangeError('Las listas anidadas no se admiten.');
      for(const child of node.children)visit(child,tag,depth+1);
    }else if(tag==='li') {
      for(const child of node.childNodes)visit(child,kind,depth,bold,italic,current);
    }else if(['p','div','h1','h2'].includes(tag)) {
      const block={kind:tag.startsWith('h')?tag:kind,runs:[]};
      for(const child of node.childNodes)visit(child,kind,depth,bold,italic,block);
      if(!block.runs.length)block.runs.push(run(''));
      blocks.push(block);
    }else if(['strong','b','em','i','span'].includes(tag)) {
      for(const child of node.childNodes)visit(child,kind,depth,bold||['b','strong'].includes(tag),italic||['i','em'].includes(tag),current);
    }else if(tag==='br') {
      if(current&&node.parentNode.childNodes.length>1)current.runs.push(run('\n',bold,italic));
    }else unsupported();
  }
  for(const node of template.content.childNodes)visit(node);
  return blocks.flatMap(block=>{
    const rows=[{kind:block.kind,runs:[]}];
    for(const r of block.runs)r.text.split('\n').forEach((text,i)=>{if(i)rows.push({kind:'p',runs:[]});if(text)rows.at(-1).runs.push({...r,text});});
    for(const row of rows)if(!row.runs.length)row.runs.push(run(''));
    return rows;
  });
}
