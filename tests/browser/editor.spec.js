import {test,expect} from '@playwright/test';
import {mode,toolbar,heading} from './native-editor.js';

test('invalid nested Markdown keeps source, blocks switching and clears the stale preview',async({page})=>{
  await page.goto('/');
  await mode(page,'Markdown');
  const source='- uno\n  - dos';
  await page.getByLabel('Texto Markdown',{exact:true}).fill(source);
  await expect(page.locator('#editor-status')).toContainText('anidadas');
  await expect(page.locator('#dimensions')).toContainText('Corrige');
  await mode(page,'WYSIWYG');
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toBeVisible();
  await expect(page.locator('#text')).toHaveValue(source);
  await page.getByLabel('Texto Markdown',{exact:true}).fill('**Corregido**');
  await mode(page,'WYSIWYG');
  await expect(page.getByRole('textbox',{name:'Tu texto',exact:true}).locator('strong')).toHaveText('Corregido');
});

test('HTML tokens keep source with clear error in Chromium and never request remote images',async({page})=>{
  const remote=[];page.on('request',r=>{if(r.url().includes('invalid.example'))remote.push(r.url());});
  await page.goto('/');
  await mode(page,'Markdown');
  const source='<strong>literal</strong>\n\n<img src="https://invalid.example/x">';
  await page.getByLabel('Texto Markdown',{exact:true}).fill(source);
  await mode(page,'WYSIWYG');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await expect(editor.locator('strong,img')).toHaveCount(0);
  await expect(page.locator('#text')).toHaveValue(source);
  await expect(page.locator('#editor-status')).toContainText('no admitido');
  expect(remote).toEqual([]);
});

test('visual editor is a real ProseMirror instance with undo and redo',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await expect(editor).toHaveClass(/ProseMirror/);
  await editor.fill('Historia');
  await expect(page.locator('#text')).toHaveValue('Historia');
  await editor.selectText();
  await toolbar(page,'bold');
  await expect(editor.locator('strong')).toHaveText('Historia');
  await editor.press('Control+z');
  await expect(editor.locator('strong')).toHaveCount(0);
  await editor.press('Control+Shift+z');
  await expect(editor.locator('strong')).toHaveText('Historia');
});

test('visual formatting changes printed preview and survives explicit Markdown round trip',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await expect(editor).toHaveAttribute('contenteditable','true');
  await editor.fill('Nota importante');
  const plain=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await editor.selectText();
  await toolbar(page,'bold');
  await expect(editor.locator('b,strong')).toHaveText('Nota importante');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).not.toBe(plain);
  await mode(page,'Markdown');
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toHaveText('**Nota importante**');
  await page.getByLabel('Texto Markdown',{exact:true}).fill('# Título\n- **Pan**\n- *Leche*');
  await mode(page,'WYSIWYG');
  await expect(editor.locator('h1')).toHaveText('Título');
  await expect(editor.locator('li')).toHaveCount(2);
  await expect(editor.locator('img,script')).toHaveCount(0);
  expect(await page.evaluate(()=>window.injected)).toBeUndefined();
  await page.getByLabel('Tipografía de la nota').selectOption('serif');
  const serif=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await page.getByLabel('Tipografía de la nota').selectOption('monospace');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).not.toBe(serif);
  await expect(page.locator('#device-state')).toHaveText('Desconectada');
  for(const width of [360,1280]) {await page.setViewportSize({width,height:850});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('plain editing keeps blank lines and toolbar handles titles, italic and lists',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await editor.fill('Primera\n\nTercera');
  await expect(page.locator('#text')).toHaveValue('Primera\n\nTercera');
  await editor.fill('Título');await editor.selectText();
  await heading(page,2);
  await expect(editor.locator('h2')).toHaveText('Título');
  await toolbar(page,'italic');
  await expect(editor.locator('i,em')).toHaveText('Título');
  await heading(page,0);
  await toolbar(page,'bullet-list');
  await expect(editor.locator('ul li')).toHaveText('Título');
  await toolbar(page,'ordered-list');
  await expect(editor.locator('ol li')).toHaveText('Título');
});

test('visual paste is plain text, blocks remote HTML and enforces the text and raster limits',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await editor.fill('');await editor.focus();
  await editor.evaluate(el=>{const dt=new DataTransfer();dt.setData('text/plain','<img src="https://invalid.example/x"> Hola');dt.setData('text/html','<img src="https://invalid.example/x" onerror="window.injected=true"> Hola');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
  await expect(editor).toHaveText('<img src="https://invalid.example/x"> Hola');
  await expect(editor.locator('img')).toHaveCount(0);
  await editor.fill('x'.repeat(5001));
  await expect(page.locator('#editor-status')).toContainText('5000');
  await editor.fill('W '.repeat(2500));
  await page.getByLabel('Tamaño de letra').selectOption('32');
  await expect(page.locator('#dimensions')).toContainText('4096');
  await expect(page.locator('#print')).toBeDisabled();
});

test('styled raster has white outer margins for large headings, accents and italic wraps',async({page})=>{
  await page.goto('/');
  await mode(page,'Markdown');
  await page.getByLabel('Texto Markdown',{exact:true}).fill('# ***ÁÉÍÓÚ fj***\n## *jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj*\n- **Árbol** y *pingüino*\n1. WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW');
  await page.getByLabel('Tamaño de letra').selectOption('32');
  for(const family of ['sans-serif','serif','monospace'])for(const align of ['left','center','right']) {
    await page.getByLabel('Tipografía de la nota').selectOption(family);
    await page.getByLabel('Alineación').selectOption(align);
    const edges=await page.locator('#preview').evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let count=0;
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if((x<8||x>=c.width-8||y<8||y>=c.height-8)&&d[(y*c.width+x)*4]===0)count++;
      return count;
    });
    expect(edges,`${family}/${align}`).toBe(0);
  }
});

test('visual to Markdown refuses expansion beyond 5000 without losing content',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  const text='*'.repeat(3000);
  await editor.fill(text);
  await mode(page,'Markdown');
  await expect(editor).toBeVisible();
  await expect(editor).toHaveText(text);
  await expect(page.locator('#editor-status')).toContainText('5000');
});


test('bold literal trailing star survives Visual Markdown Visual without raster changes',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await editor.fill('a*');
  await expect(editor).toHaveText('a*');
  await expect(page.locator('#text')).toHaveValue('a*');
  await editor.selectText();
  await toolbar(page,'bold');
  const raster=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await mode(page,'Markdown');
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toContainText('a');
  await mode(page,'WYSIWYG');
  await expect(editor.locator('strong,b')).toHaveText('a*');
  await expect(editor).toHaveText('a*');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(raster);
});


test('Shift Enter twice preserves the empty soft line in source and printed raster',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  await editor.fill('One');await editor.press('End');
  await editor.press('Shift+Enter');await editor.press('Shift+Enter');
  await editor.pressSequentially('Three');
  await expect(page.locator('#text')).toHaveValue('One\n\nThree');
  await expect(page.locator('#dimensions')).toContainText('3 líneas');
  const raster=await page.locator('#preview').evaluate(c=>c.toDataURL());
  await mode(page,'Markdown');
  await expect(page.getByLabel('Texto Markdown',{exact:true})).toBeVisible();
  await expect(page.locator('#text')).toHaveValue('One\n\nThree');
  await mode(page,'WYSIWYG');
  expect(await page.locator('#preview').evaluate(c=>c.toDataURL())).toBe(raster);
});


test('paste at the limit replaces an editor selection but not an outside selection',async({page})=>{
  await page.goto('/');
  const editor=page.getByRole('textbox',{name:'Tu texto',exact:true});
  const paste=()=>editor.evaluate(el=>{
    const data=new DataTransfer();data.setData('text/plain','Replacement');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  });
  await editor.fill('a'.repeat(5000));await editor.selectText();
  await paste();
  await expect(editor).toHaveText('Replacement');
  await expect(page.locator('#editor-status')).toHaveText('');
  await expect(page.locator('#text')).toHaveValue('Replacement');
  await editor.fill('b'.repeat(5000));
  await page.locator('h1').evaluate(el=>{const selection=getSelection(),range=document.createRange();range.selectNodeContents(el);selection.removeAllRanges();selection.addRange(range);});
  await paste();
  await expect(editor).toHaveText('b'.repeat(5000));
  await expect(page.locator('#editor-status')).toContainText('5000');
});