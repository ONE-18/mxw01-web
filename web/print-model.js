// Adapta el modelo público ProseMirror de TOAST UI al esquema de impresión.
export function modelToBlocks(doc) {
  const blocks=[];
  const unsupported=()=>{throw new RangeError('Formato no admitido. Usa párrafos, títulos H1/H2 y listas planas.');};
  function visit(node,kind='p',depth=0){
    if(['doc','listItem'].includes(node.type)) {
      if(node.attrs?.task)unsupported();
      for(const child of node.content||[])visit(child,kind,depth);
    }else if(['bulletList','orderedList'].includes(node.type)) {
      if(depth)throw new RangeError('Las listas anidadas no se admiten.');
      for(const child of node.content||[])visit(child,node.type==='bulletList'?'ul':'ol',depth+1);
    }else if(['paragraph','heading'].includes(node.type)) {
      if(node.type==='heading'&&![1,2].includes(node.attrs?.level))unsupported();
      let block={kind:node.type==='heading'?`h${node.attrs.level}`:kind,runs:[]};
      const flush=()=>{if(!block.runs.length)block.runs.push({text:'',bold:false,italic:false});blocks.push(block);block={kind:'p',runs:[]};};
      for(const child of node.content||[]) {
        if(child.type!=='text')unsupported();
        if(child.marks?.some(m=>!['strong','emph'].includes(m.type)))unsupported();
        child.text.split('\n').forEach((text,i)=>{if(i)flush();if(text)block.runs.push({text,bold:child.marks?.some(m=>m.type==='strong')||false,italic:child.marks?.some(m=>m.type==='emph')||false});});
      }
      flush();
    }else unsupported();
  }
  visit(doc);return blocks.length?blocks:[{kind:'p',runs:[{text:'',bold:false,italic:false}]}];
}
