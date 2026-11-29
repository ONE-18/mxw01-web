import test from 'node:test';
import assert from 'node:assert/strict';

test('Markdown parses bounded formatting and keeps HTML, links and unknown markup literal', async () => {
  const {parseMarkdown, toMarkdown, plainText} = await import('../web/rich-text.js');
  const source = '# Título\n**fuerte** y *suave*\n- uno\n1. dos\n<script>alert(1)</script> ![x](https://example.org/x)\n### literal';
  const blocks = parseMarkdown(source);
  assert.equal(blocks[0].kind, 'h1');
  assert.deepEqual(blocks[1].runs, [{text:'fuerte',bold:true,italic:false},{text:' y ',bold:false,italic:false},{text:'suave',bold:false,italic:true}]);
  assert.equal(blocks[2].kind, 'ul');
  assert.equal(blocks[3].kind, 'ol');
  assert.ok(plainText(blocks).includes('<script>alert(1)</script> ![x](https://example.org/x)'));
  assert.equal(blocks[5].kind, 'p');
  assert.equal(toMarkdown(blocks), source);
});

test('visual Markdown round trip preserves literal syntax and combined emphasis', async () => {
  const {parseMarkdown,toMarkdown} = await import('../web/rich-text.js');
  const blocks=[{kind:'p',runs:[{text:'# literal **not bold**',bold:false,italic:false}]},{kind:'p',runs:[{text:'ambas',bold:true,italic:true}]}];
  assert.deepEqual(parseMarkdown(toMarkdown(blocks)),blocks);
});


test('serialized emphasis preserves escaped literal stars at either boundary',async()=>{
  const {parseMarkdown,toMarkdown}=await import('../web/rich-text.js');
  for(const text of ['a*','*a','*','**','***','*a*','a**','a\\*','a*\\'])for(const [bold,italic] of [[true,false],[false,true],[true,true]]) {
    const blocks=[{kind:'p',runs:[{text,bold,italic}]}];
    assert.deepEqual(parseMarkdown(toMarkdown(blocks)),blocks,JSON.stringify({text,bold,italic}));
  }
});
