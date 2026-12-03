import Editor from '@toast-ui/editor';
import '@toast-ui/editor/dist/toastui-editor.css';
import '@toast-ui/editor/dist/i18n/es-es';
import DOMPurify from 'dompurify';
import {plainText,plainHTML,htmlToBlocks,markdownToBlocks} from './rich-text.js';
import {modelToBlocks} from './print-model.js';
const $=id=>document.getElementById(id);
export function createEditor(onChange) {
  const host=$('note-editor'),source=$('text'),status=$('editor-status');
  let blocks=htmlToBlocks(plainHTML(source.value)),invalid=false,changing=true,disabled=false,root=null;
  const reject=message=>{status.textContent=message;};
  // La API oficial de plugins entrega el AST ToastMark antes de renderizarlo.
  const capture=node=>{root=node;};
  const getRoot=()=>{let node=root;while(node?.parent)node=node.parent;return node?.type==='document'?node:null;};
  const parserTypes=['paragraph','text','heading','list','item','htmlInline','htmlBlock','image','link','code','codeBlock','table','blockQuote','thematicBreak','strong','emph','strike','refDef','frontMatter','customBlock','customInline'];
  const sanitize=html=>DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','div','br','h1','h2','strong','b','em','i','ul','ol','li','span'],ALLOWED_ATTR:[]});
  const toast=new Editor({el:host,height:'360px',initialEditType:'wysiwyg',previewStyle:'tab',initialValue:'',autofocus:false,
    language:'es-ES',usageStatistics:false,extendedAutolinks:false,hideModeSwitch:false,
    toolbarItems:[['heading','bold','italic'],['ul','ol']],
    customHTMLSanitizer:sanitize,
    events:{beforeConvertWysiwygToMarkdown:value=>value.replace(/^( {0,3})(\+)(?= )/gm,'$1\\$2').replace(/^( {0,3}\d+)(\))(?= )/gm,'$1\\$2')},
    hooks:{addImageBlobHook(){reject('No se admiten imágenes dentro de la nota. Usa el modo Imagen.');return false;}},
    plugins:[context=>({markdownParsers:Object.fromEntries(parserTypes.map(type=>[type,capture])),wysiwygPlugins:[()=>new context.pmState.Plugin({filterTransaction(tr){
      if(changing||!tr.docChanged)return true;
      try{if(plainText(modelToBlocks(tr.doc.toJSON())).length>5000)throw new RangeError('Máximo 5000 caracteres. No se ha aplicado el cambio.');return true;}catch(error){queueMicrotask(()=>reject(error.message));return false;}
    }})]})]
  });
  const restrictHeadings=()=>host.querySelectorAll('.toastui-editor-popup-body li[data-level]').forEach(el=>{el.hidden=Number(el.dataset.level)>2;});
  new MutationObserver(restrictHeadings).observe(host,{childList:true,subtree:true});
  const elements=toast.getEditorElements();
  const visual=elements.wwEditor.querySelector('.ProseMirror'),markdown=elements.mdEditor.querySelector('.ProseMirror');
  for(const [el,label] of [[visual,'Tu texto'],[markdown,'Texto Markdown']]){el.setAttribute('role','textbox');el.setAttribute('aria-label',label);el.setAttribute('aria-multiline','true');}
  const read=()=>{
    try {
      const next=toast.isMarkdownMode()?markdownToBlocks(getRoot()):htmlToBlocks(sanitize(toast.getHTML()));
      if((toast.isMarkdownMode()?toast.getMarkdown().length:plainText(next).length)>5000)throw new RangeError('Máximo 5000 caracteres. Corrige la nota para continuar.');
      blocks=next;invalid=false;status.textContent='';
      source.value=toast.isMarkdownMode()?toast.getMarkdown():plainText(blocks);
    }catch(error){invalid=true;reject(error.message);source.value=toast.isMarkdownMode()?toast.getMarkdown():plainText(blocks);}
  };
  toast.on('change',()=>{if(changing)return;read();onChange();});
  toast.on('changeMode',()=>{if(changing)return;read();onChange();});
  // La interfaz y sus botones siguen siendo los nativos. Solo se veta una conversión insegura.
  host.querySelector('.toastui-editor-mode-switch').addEventListener('click',event=>{
    if(disabled){event.stopImmediatePropagation();return;}
    const next=event.target.textContent==='Markdown'?'markdown':'wysiwyg';
    if(next==='wysiwyg'&&toast.isMarkdownMode()){
      if(invalid){event.stopImmediatePropagation();return;}
      let safe=false;try{safe=JSON.stringify(htmlToBlocks(sanitize(toast.getHTML())))===JSON.stringify(blocks);}catch{}
      if(!safe){event.stopImmediatePropagation();reject('Conversión WYSIWYG sin pérdida no disponible. Se conserva la fuente Markdown.');return;}
    }
    if(next==='markdown'&&toast.isWysiwygMode()) {
      const value=toast.getMarkdown(),html=toast.getHTML(),before=JSON.stringify(blocks);
      if(value.length>5000){event.stopImmediatePropagation();reject('La representación Markdown supera 5000 caracteres. Continúa en WYSIWYG.');return;}
      changing=true;
      // El parser y serializador pertenecen a TOAST; verificamos el dominio imprimible.
      toast.setMarkdown(value,false);
      let safe=false;try{safe=JSON.stringify(markdownToBlocks(getRoot()))===before;}catch{}
      toast.setHTML(html,false);changing=false;
      if(!safe){event.stopImmediatePropagation();reject('Conversión Markdown sin pérdida no disponible. Continúa en WYSIWYG o simplifica el formato.');}
    }
  },true);
  host.addEventListener('paste',event=>{
    if(!event.target.closest('.ProseMirror'))return;
    event.preventDefault();event.stopImmediatePropagation();if(disabled)return;
    const value=(event.clipboardData?.getData('text/plain')||'').replace(/\r\n?/g,'\n');
    const el=toast.isMarkdownMode()?markdown:visual,selection=getSelection();
    const contained=selection?.rangeCount&&el.contains(selection.anchorNode)&&el.contains(selection.focusNode);
    const selected=contained?toast.getSelectedText().length:0;
    const length=toast.isMarkdownMode()?toast.getMarkdown().length:plainText(blocks).length;
    if(length-selected+value.length>5000){reject('Máximo 5000 caracteres. No se ha pegado el contenido.');return;}
    toast.insertText(value);
  },true);
  host.addEventListener('drop',event=>{event.preventDefault();event.stopImmediatePropagation();},true);
  function setPlain(value){changing=true;try{toast.changeMode('wysiwyg',true);toast.setHTML('',false);toast.moveCursorToStart();toast.insertText(value.replace(/\r\n?/g,'\n'));}finally{changing=false;}read();}
  function setMarkdown(value){changing=true;try{toast.changeMode('markdown',true);toast.setMarkdown(value,false);}finally{changing=false;}read();}
  setPlain(source.value);
  return {
    get blocks(){return blocks;},get invalid(){return invalid;},get length(){return toast.isMarkdownMode()?toast.getMarkdown().length:plainText(blocks).length;},get empty(){return !plainText(blocks).trim();},setPlain,setMarkdown,
    setDisabled(value){disabled=value;host.inert=value;for(const el of [visual,markdown]){el.setAttribute('contenteditable',String(!value));el.setAttribute('aria-disabled',String(value));}for(const button of host.querySelectorAll('button'))button.disabled=value;$('font').disabled=value;}
  };
}
