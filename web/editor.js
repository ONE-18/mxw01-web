import {parseMarkdown, toMarkdown, plainText} from './rich-text.js?v=editor-1';

const $ = id => document.getElementById(id);
const plainBlocks = value => value.replace(/\r\n?/g,'\n').split('\n').map(text=>({kind:'p',runs:[{text,bold:false,italic:false}]}));

// Solo se leen nodos de texto y un vocabulario cerrado, nunca HTML como fuente ejecutable.
export function readVisual(root) {
  const blocks=[];
  let current=null;
  const ensure=kind=>current ||= {kind,runs:[]};
  const flush=()=>{if(current){if(!current.runs.length)current.runs.push({text:'',bold:false,italic:false});blocks.push(current);current=null;}};
  function walk(node,kind='p',bold=false,italic=false) {
    if(node.nodeType===Node.TEXT_NODE) {
      const parts=node.textContent.replace(/\r\n?/g,'\n').split('\n');
      parts.forEach((text,i)=>{if(i)flush();ensure(kind);if(text)current.runs.push({text,bold,italic});});
      return;
    }
    if(node.nodeType!==Node.ELEMENT_NODE) return;
    const tag=node.tagName.toLowerCase();
    if(['script','style','img','iframe','object'].includes(tag)) return;
    if(tag==='br') {ensure(kind);flush();return;}
    const block=['div','p','h1','h2','li'].includes(tag);
    const next=tag==='li'?(node.parentElement.tagName==='OL'?'ol':'ul'):['h1','h2'].includes(tag)?tag:kind;
    if(block) {flush();ensure(next);}
    for(const child of node.childNodes) walk(child,next,bold||tag==='b'||tag==='strong',italic||tag==='i'||tag==='em');
    if(block) flush();
  }
  for(const child of root.childNodes)walk(child);
  flush();
  return blocks.length?blocks:plainBlocks('');
}
export function writeVisual(root, blocks) {
  const fragment=document.createDocumentFragment();
  let list=null, lastKind='';
  for(const block of blocks) {
    const listKind=['ul','ol'].includes(block.kind);
    if(!listKind||lastKind!==block.kind)list=null;
    if(listKind&&!list){list=document.createElement(block.kind);fragment.append(list);}
    const element=document.createElement(listKind?'li':['h1','h2'].includes(block.kind)?block.kind:'div');
    for(const r of block.runs) {
      let node=document.createTextNode(r.text);
      if(r.italic){const em=document.createElement('em');em.append(node);node=em;}
      if(r.bold){const strong=document.createElement('strong');strong.append(node);node=strong;}
      element.append(node);
    }
    if(!element.textContent)element.append(document.createElement('br'));
    (list||fragment).append(element);lastKind=block.kind;
  }
  root.replaceChildren(fragment);
}
export function createEditor(onChange) {
  const root=$('visual-text'), source=$('text'), mode=$('editor-mode');
  let blocks=plainBlocks(source.value), last=blocks, composing=false;
  writeVisual(root,blocks);
  function sync() {
    blocks=mode.value==='markdown'?parseMarkdown(source.value):readVisual(root);
    const length=mode.value==='markdown'?source.value.length:plainText(blocks).length;
    if(length>5000){blocks=last;writeVisual(root,blocks);if(mode.value==='markdown')source.value=toMarkdown(blocks);$('editor-status').textContent='Máximo 5000 caracteres. No se ha aplicado el cambio.';}
    else {$('editor-status').textContent='';last=blocks;}
    if(mode.value==='visual')source.value=plainText(blocks);
    onChange();
  }
  root.addEventListener('compositionstart',()=>{composing=true;});
  root.addEventListener('compositionend',()=>{composing=false;sync();});
  root.addEventListener('input',()=>{if(!composing)sync();});
  source.addEventListener('input',sync);
  // No pegar ni arrastrar HTML: evita imágenes remotas, estilos y contenido activo.
  root.addEventListener('paste',event=>{
    event.preventDefault();
    const value=event.clipboardData.getData('text/plain');
    const selection=window.getSelection();
    let selectedLength=0;
    if(selection.rangeCount) {
      const range=selection.getRangeAt(0);
      // Una selección ajena nunca reduce la longitud de esta nota.
      if(root.contains(range.startContainer)&&root.contains(range.endContainer)) {
        const fragment=document.createElement('div');
        fragment.append(range.cloneContents());
        selectedLength=plainText(readVisual(fragment)).length;
      }
    }
    if(plainText(blocks).length-selectedLength+value.length>5000){$('editor-status').textContent='Máximo 5000 caracteres. No se ha pegado el contenido.';return;}
    document.execCommand('insertText',false,value);sync();
  });
  root.addEventListener('drop',event=>event.preventDefault());
  mode.addEventListener('change',()=>{
    if(mode.value==='markdown') {
      blocks=readVisual(root);
      const markdown=toMarkdown(blocks);
      if(markdown.length>5000) {mode.value='visual';$('editor-status').textContent='La representación Markdown supera 5000 caracteres. Reduce la nota o continúa en Visual.';onChange();return;}
      source.value=markdown;
    }
    else {blocks=parseMarkdown(source.value);writeVisual(root,blocks);source.value=plainText(blocks);}
    last=blocks;root.hidden=mode.value!=='visual';source.hidden=mode.value!=='markdown';$('markdown-label').hidden=source.hidden;$('visual-label').hidden=root.hidden;$('format-toolbar').hidden=root.hidden;onChange();
  });
  for(const button of $('format-toolbar').querySelectorAll('button')) {
    button.addEventListener('mousedown',event=>event.preventDefault());
    button.addEventListener('click',()=>{root.focus();document.execCommand(button.dataset.command,false,button.dataset.value||null);sync();});
  }
  return {
    get blocks(){return blocks;},
    get length(){return mode.value==='markdown'?source.value.length:plainText(blocks).length;},
    get empty(){return !plainText(blocks).trim();},
    setPlain(value){mode.value='visual';blocks=plainBlocks(value);last=blocks;source.value=value;writeVisual(root,blocks);root.hidden=false;source.hidden=true;$('markdown-label').hidden=true;$('visual-label').hidden=false;$('format-toolbar').hidden=false;},
    setDisabled(disabled){root.contentEditable=String(!disabled);root.setAttribute('aria-disabled',String(disabled));for(const element of [mode,$('font'),...$('format-toolbar').querySelectorAll('button')])element.disabled=disabled;}
  };
}
