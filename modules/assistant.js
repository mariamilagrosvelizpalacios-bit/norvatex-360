// Asistente Norvatex (agente IA en n8n). Solo se carga en la vista administrativa.
const WEBHOOK_URL = 'https://velizpmaria.app.n8n.cloud/webhook/aa66558f-9481-4210-8947-c8df8a7a9de8/chat';
const CHAT_CSS = 'https://cdn.jsdelivr.net/npm/@n8n/chat@2/dist/style.css';
const CHAT_JS = 'https://cdn.jsdelivr.net/npm/@n8n/chat@2/dist/chat.bundle.es.js';

const SUGERENCIAS = [
  ['📊 Resumen del negocio', 'Dame un resumen general del negocio'],
  ['⏰ Pedidos vencidos', '¿Qué pedidos están vencidos sin entregar?'],
  ['🧵 ¿Aceptamos 8 rollos de lino?', '¿Podemos aceptar un pedido de 8 rollos de lino importado azul?'],
  ['📦 Stock de materia prima', '¿Cómo está el inventario de materia prima?'],
  ['🏭 Producción atrasada', '¿Qué órdenes de producción están atrasadas por proveedor?']
];

let app = null;
let observer = null;
let hint = null;
let request = 0;

function addStyles() {
  for (const [id, href] of [['nx-chat-css', CHAT_CSS], ['nx-assistant-css', './assistant.css']]) {
    if (document.getElementById(id)) continue;
    const link = document.createElement('link');
    link.id = id; link.rel = 'stylesheet'; link.href = href;
    document.head.appendChild(link);
  }
}

function send(text) {
  const area = document.querySelector('.chat-inputs textarea');
  if (!area) return;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, text);
  area.dispatchEvent(new Event('input', { bubbles: true }));
  area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
}

function mountChips() {
  const footer = document.querySelector('.chat-footer');
  if (!footer || footer.querySelector('.nx-chips')) return;
  const box = document.createElement('div');
  box.className = 'nx-chips';
  for (const [label, question] of SUGERENCIAS) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'nx-chip'; button.textContent = label;
    button.onclick = () => send(question);
    box.appendChild(button);
  }
  footer.prepend(box);
}

const isOpen = () => {
  const win = document.querySelector('.chat-window');
  return Boolean(win) && win.style.display !== 'none';
};

export async function mountAssistant() {
  if (app) return;
  const ticket = ++request;
  addStyles();
  const { createChat } = await import(CHAT_JS);
  if (ticket !== request || app) return; // se cerró sesión mientras cargaba
  app = createChat({
    webhookUrl: WEBHOOK_URL,
    mode: 'window',
    showWelcomeScreen: false,
    loadPreviousSession: false,
    defaultLanguage: 'en',
    initialMessages: [
      '¡Hola! 👋 Soy **Asistente Norvatex**, tu copiloto de operaciones.',
      'Puedo consultar **pedidos, inventario, producción y clientes**, y evaluar si podemos aceptar un pedido. Elige una sugerencia o escríbeme tu consulta.'
    ],
    i18n: {
      en: {
        title: 'Asistente Norvatex',
        subtitle: 'En línea · Copiloto de operaciones con IA',
        footer: '',
        getStarted: 'Nueva conversación',
        inputPlaceholder: 'Pregunta por pedidos, stock, producción…',
        closeButtonTooltip: 'Cerrar'
      }
    }
  });

  hint = document.createElement('div');
  hint.className = 'nx-hint';
  hint.innerHTML = '¿Necesitas un dato del negocio? 💬<small>Pregúntale al Asistente Norvatex</small>';
  hint.onclick = () => document.querySelector('.chat-window-toggle')?.click();
  setTimeout(() => { if (app && !isOpen() && hint) document.body.appendChild(hint); }, 1500);

  observer = new MutationObserver(() => {
    mountChips();
    if (isOpen()) hint?.remove();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
}

export function unmountAssistant() {
  request++;
  observer?.disconnect(); observer = null;
  hint?.remove(); hint = null;
  if (app) { app.unmount(); app = null; }
  document.getElementById('n8n-chat')?.remove();
}
