import test from 'node:test';
import assert from 'node:assert/strict';
import {plainHTML,plainText,markdownToBlocks} from '../web/rich-text.js';
const node=(type,children=[],extra={})=>{const n={type,...extra};children.forEach((child,i)=>{child.parent=n;child.next=children[i+1]||null;});n.firstChild=children[0]||null;return n;};
test('shared plain content is escaped before library HTML import',()=>{
 assert.equal(plainHTML('**literal**\n<img src="https://invalid.example/x">'),' <p>**literal**</p><p>&lt;img src=&quot;https://invalid.example/x&quot;&gt;</p>'.trim());
});
test('HTML blocks are rejected by AST adapter before DOM conversion',()=>{assert.throws(()=>markdownToBlocks(node('document',[node('htmlBlock',[],{literal:'<div>\nline\n</div>'})])),/no admitido/);});
test('literal block prefixes in library text tokens remain literal',()=>{for(const text of ['1. literal','2) literal','- literal','+ literal','> literal','# literal'])assert.equal(plainText(markdownToBlocks(node('document',[node('paragraph',[node('text',[],{literal:text})])]))),text);});
test('unsupported Markdown AST nodes always produce clear errors',()=>{for(const type of ['htmlInline','image','link','code','codeBlock','blockQuote','thematicBreak','table'])assert.throws(()=>markdownToBlocks(node('document',[node(type)])),/no admitido/);});
test('consecutive official softbreak AST nodes preserve empty printed lines',()=>{const blocks=markdownToBlocks(node('document',[node('paragraph',[node('text',[],{literal:'One'}),node('softbreak'),node('softbreak'),node('text',[],{literal:'Three'})])]));assert.equal(plainText(blocks),'One\n\nThree');});
test('official AST headings, emphasis and flat lists map to printable blocks',()=>{const blocks=markdownToBlocks(node('document',[node('heading',[node('text',[],{literal:'Título'})],{level:1}),node('paragraph',[node('strong',[node('text',[],{literal:'fuerte'})])]),node('list',[node('item',[node('paragraph',[node('text',[],{literal:'uno'})])])],{listData:{type:'bullet'}})]));assert.equal(blocks[0].kind,'h1');assert.equal(blocks[1].runs[0].bold,true);assert.equal(blocks[2].kind,'ul');});
test('combined emphasis tokens preserve both printable marks',()=>{const blocks=markdownToBlocks(node('document',[node('paragraph',[node('strong',[node('emph',[node('text',[],{literal:'ambas'})])])])]));assert.deepEqual(blocks[0].runs,[{text:'ambas',bold:true,italic:true}]);});
test('literal stars in official text tokens survive all marks without application parsing',()=>{for(const text of ['a*','*a','*','**','***','*a*','a**','a\\*','a*\\'])for(const type of ['strong','emph'])assert.equal(plainText(markdownToBlocks(node('document',[node('paragraph',[node(type,[node('text',[],{literal:text})])])]))),text);});
test('official transaction model counts newlines and rejects unsupported marks',async()=>{
 const {modelToBlocks}=await import('../web/print-model.js');
 const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'One\n\nThree',marks:[{type:'strong'}]}]}]};
 assert.equal(plainText(modelToBlocks(doc)),'One\n\nThree');assert.equal(modelToBlocks(doc)[0].runs[0].bold,true);
 assert.throws(()=>modelToBlocks({type:'doc',content:[{type:'heading',attrs:{level:3}}]}),/no admitido/);
 assert.throws(()=>modelToBlocks({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'bad',marks:[{type:'link'}]}]}]}),/no admitido/);
});
// Browser coverage exercises the real bundled parser and mode conversions.
