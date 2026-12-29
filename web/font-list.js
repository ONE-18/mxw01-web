// Firefox y otros no permiten dar estilo al select: se oculta y se muestra una lista equivalente.
// El select sigue guardando el valor y el estado; la lista solo lo refleja.
export function enhanceFontSelect(select, preview) {
  if (CSS.supports('appearance', 'base-select')) return;
  const label = document.querySelector(`label[for="${select.id}"]`);
  label.id = `${select.id}-label`;
  const picker = document.createElement('div');
  const button = document.createElement('button');
  const list = document.createElement('div');
  picker.className = 'font-picker';
  button.type = 'button';
  button.id = `${select.id}-button`;
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-labelledby', `${label.id} ${button.id}`);
  list.className = 'font-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label.id);
  picker.append(button, list);
  select.after(picker);
  select.hidden = true;
  label.htmlFor = button.id;

  const options = () => [...list.children];
  const sync = () => {
    button.textContent = select.selectedOptions[0]?.textContent || '';
    button.disabled = select.disabled;
    if (select.disabled) close();
    for (const item of options()) item.setAttribute('aria-selected', String(item.dataset.value === select.value));
  };
  function close() {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  const open = () => {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    (options().find(item => item.dataset.value === select.value) || list.firstElementChild).focus();
  };
  const choose = value => {
    close();
    button.focus();
    if (value === select.value) return;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    sync();
  };
  const add = ({value, textContent}) => {
    const item = document.createElement('div');
    item.setAttribute('role', 'option');
    item.tabIndex = -1;
    item.dataset.value = value;
    item.textContent = textContent;
    item.addEventListener('click', () => choose(value));
    list.append(item);
    preview.observe(item);
  };

  button.addEventListener('click', () => list.hidden ? open() : close());
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
  });
  list.addEventListener('keydown', event => {
    const items = options(), index = items.indexOf(event.target);
    const next = {ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1}[event.key];
    if (next !== undefined) items[Math.max(0, Math.min(items.length - 1, next))].focus();
    else if (event.key === 'Enter' || event.key === ' ') choose(event.target.dataset.value);
    else if (event.key === 'Escape') { close(); button.focus(); }
    else return;
    event.preventDefault();
  });
  picker.addEventListener('focusout', event => { if (!picker.contains(event.relatedTarget)) close(); });
  document.addEventListener('pointerdown', event => { if (!picker.contains(event.target)) close(); });

  [...select.options].forEach(add);
  close();
  sync();
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) if (node.nodeName === 'OPTION') add(node);
    sync();
  }).observe(select, {childList: true, attributes: true, attributeFilter: ['disabled']});
}
