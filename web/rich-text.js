// Modelo acotado: párrafos, dos títulos, listas planas y énfasis. Nunca interpreta HTML.
const run = (text, bold = false, italic = false) => ({text, bold, italic});
export function parseMarkdown(source) {
  return source.replace(/\r\n?/g, '\n').split('\n').map(line => {
    let kind = 'p';
    const prefix = /^(#{1,2}) |^([-*]) |^(\d+)\. /.exec(line);
    if (prefix) { kind = prefix[1] ? `h${prefix[1].length}` : prefix[2] ? 'ul' : 'ol'; line = line.slice(prefix[0].length); }
    const runs = [];
    const add = r => {
      const last = runs.at(-1);
      if(last && last.bold === r.bold && last.italic === r.italic) last.text += r.text;
      else runs.push(r);
    };
    for(let pos=0;pos<line.length;) {
      if(line[pos]==='\\' && /[\\*#\-.]/.test(line[pos+1] || '')) {add(run(line[pos+1]));pos+=2;continue;}
      const delimiter=['***','**','*'].find(d=>line.startsWith(d,pos));
      if(delimiter) {
        let end=pos+delimiter.length;
        while((end=line.indexOf(delimiter,end))!==-1) {
          let escapes=0;for(let i=end-1;i>=0&&line[i]==='\\';i--)escapes++;
          if(escapes%2===0)break;end++; // Buscar también cierres solapados con el asterisco escapado.
        }
        if(end>pos+delimiter.length) {
          const value=line.slice(pos+delimiter.length,end).replace(/\\([\\*#\-.])/g,'$1');
          add(run(value,delimiter.length>=2,delimiter.length!==2));pos=end+delimiter.length;continue;
        }
      }
      add(run(line[pos]));pos++;
    }
    if(!runs.length)runs.push(run(''));
    return {kind, runs};
  });
}
export const plainText = blocks => blocks.map(block => block.runs.map(r => r.text).join('')).join('\n');
export function toMarkdown(blocks) {
  let number = 0;
  return blocks.map(block => {
    number = block.kind === 'ol' ? number + 1 : 0;
    const prefix = {h1:'# ', h2:'## ', ul:'- ', ol:`${number}. `}[block.kind] || '';
    let text = block.runs.map(r => {
      const value = r.text.replace(/[\\*]/g, '\\$&');
      const delimiter = r.bold && r.italic ? '***' : r.bold ? '**' : r.italic ? '*' : '';
      return delimiter + value + delimiter;
    }).join('');
    if(!prefix) text = text.replace(/^(#{1,2}|[-*]|\d+\.)(?= )/, value => value.replace(/[.#-]/, '\\$&'));
    return prefix + text;
  }).join('\n');
}
