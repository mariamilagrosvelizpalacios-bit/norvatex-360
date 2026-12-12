import {balances} from './inventory.js';
import {metrics, orderTotals, states, productionStates} from './domain.js';
import {badge, btn, e, field, icon, input, money, normalized, num, pageHead, panel, select, shortDate, table} from './ui.js';

const stateHues = ['#e7a344','#5289da','#8476dc','#33b0cb','#14a897','#a2afbf'];
const swatches = { Azul:'#3b719f', Negro:'#242938', Rojo:'#a84250', Crudo:'#d6c5aa' };
const findName = (items, id) => items.find(item => item.id === id)?.name ?? id;
const signed = (type, quantity) => ({Entrada:'+', Salida:'−', Consumo:'−'}[type] ?? '')+num(quantity);
const code = id => '<span class="code">'+e(id)+'</span>';
const byNewest = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, 'es', {numeric:true});

function orderRows(data, orders, portal = false) {
  return table(['Pedido','Cliente','Fecha de solicitud','Productos','Importe','Estado',''], orders.map(o => [
    code(o.id), e(findName(data.clients,o.client)), e(shortDate(o.date)),
    e(o.lines[0].name)+(o.lines.length>1?' <span class="muted">+'+(o.lines.length-1)+'</span>':''),
    '<strong>'+money(orderTotals(o.lines).cents/100)+'</strong>', badge(o.status),
    btn(portal?'Ver estado':'Ver detalle','order',o.id,'text','arrow')
  ]));
}

function trend(orders) {
  const groups = new Map();
  const formatter = new Intl.DateTimeFormat('es-PE', {month:'short', timeZone:'UTC'});
  for (const order of orders) {
    const month = order.date.slice(0,7);
    groups.set(month, (groups.get(month) ?? 0) + 1);
  }
  const series = [...groups].sort((a,b)=>a[0].localeCompare(b[0])).slice(-8);
  if (!series.length) return '<p class="empty">Aún no hay pedidos en este período.</p>';
  const max = Math.max(4, Math.ceil(Math.max(...series.map(item=>item[1]))/4)*4);
  const chart = [];
  for (let tick=4;tick>=0;tick--) {
    const y=158-tick*33;
    chart.push('<text x="22" y="'+(y+4)+'" text-anchor="end">'+(max*tick/4)+'</text><path d="M35 '+y+'H578" class="gridline"/>');
  }
  const step=540/series.length;
  const width=Math.min(step*.48, 52);
  series.forEach(([month,count], i)=>{
    const x=35+step*(i+.5);
    const height=count/max*132;
    const label=formatter.format(new Date(month+'-01')).replace('.', '');
    chart.push('<rect x="'+(x-width/2)+'" y="'+(158-height)+'" width="'+width+'" height="'+height+'" rx="5" fill="url(#bars)"><title>'+e(month)+' · '+count+' pedidos</title></rect><text x="'+x+'" y="181" text-anchor="middle">'+e(label)+(new Set(series.map(([m])=>m.slice(0,4))).size>1?' '+month.slice(2,4):'')+'</text>');
  });
  return '<svg class="trend" viewBox="0 0 594 193" role="img" aria-label="'+e('Pedidos por mes. '+series.map(([m,n])=>m+': '+n).join(', '))+'"><defs><linearGradient id="bars" x2="0%" y2="100%"><stop stop-color="#17b7b5"/><stop offset="1" stop-color="#087f9d"/></linearGradient></defs>'+chart.join('')+'</svg>';
}
function distribution(summary) {
  let offset=0;
  const stops=states.map((status,i)=>{
    const start=offset;
    offset+=summary.total ? summary.counts[status]/summary.total*100 : 0;
    return stateHues[i]+' '+start+'% '+offset+'%';
  });
  return '<div class="distribution"><div class="donut" style="--pie:'+(summary.total?'conic-gradient('+stops.join(',')+')':'#edf2f6')+'"><div><strong>'+summary.total+'</strong><span>Pedidos</span></div></div><ul class="legend">'+states.map((s,i)=>'<li><i style="background:'+stateHues[i]+'"></i><span>'+e(s)+'</span><strong>'+summary.counts[s]+'</strong></li>').join('')+'</ul></div>';
}
function kpi(label, value, glyph, color, caption) {
  return '<section class="kpi"><div class="kpi-top"><span class="tile-icon '+color+'">'+icon(glyph)+'</span><span>'+e(label)+'</span></div><strong>'+e(value)+'</strong><small>'+e(caption)+'</small></section>';
}

export function dashboard(data, filters, scenario) {
  const orders = [...data.orders].filter(o => (!filters.period || o.date.startsWith(filters.period)) && (!filters.state || o.status===filters.state)).sort(byNewest);
  const summary = metrics(data, orders);
  const months = [...new Set(data.orders.map(o=>o.date.slice(0,7)))].sort().reverse();
  const monthLabel = month => new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01'));
  const ranking = summary.products.slice(0,5);
  return '<section class="hero"><div><h1>Panel de gestión</h1><p>Supervisa pedidos, inventario y producción textil.</p></div>'+btn('Nuevo pedido','new-order','','primary','plus')+'</section>'+
    '<div class="overview-head"><div><h2>Resumen general</h2><p>'+(scenario==='control'?'Escenario de prueba':'Operación comercial')+'</p></div><div class="filters compact">'+
    field('Período',select('period',[['','Todo el período'],...months.map(m=>[m,monthLabel(m)])],filters.period,'data-filter aria-label="Período"'))+
    field('Estado',select('state',[['','Todos los estados'],...states],filters.state,'data-filter aria-label="Estado del pedido"'))+'</div></div>'+
    '<div class="kpis">'+kpi('Total de pedidos',summary.total,'orders','cyan','Incluye todos los estados')+
    kpi('Importe de pedidos',money(summary.cents/100),'wallet','green','Excluye pedidos cancelados')+
    kpi('Pedidos pendientes',summary.pending,'clock','amber','Recibidos y confirmados')+
    kpi('En producción',summary.counts['En producción'],'production','purple','Pedidos en fabricación')+'</div>'+
    '<div class="charts">'+panel('Actividad de pedidos','Solicitudes registradas por mes',trend(orders),'<span class="chart-key"><i></i> Pedidos</span>')+
    panel('Estado de los pedidos','Distribución del período',distribution(summary))+'</div>'+
    panel('Pedidos recientes','Últimas solicitudes del período',orderRows(data,orders.slice(0,5)),btn('Ver pedidos','route','orders','text','arrow'))+
    '<div class="kpis secondary-kpis">'+kpi('Pedidos entregados',summary.counts.Entregado,'check','green','Del período seleccionado')+
    kpi('Total de clientes',data.clients.length,'clients','cyan',summary.newClients+' nuevos · '+(data.clients.length-summary.newClients)+' recurrentes')+
    kpi('Inventario disponible',num(summary.units.kg ?? 0)+' kg','inventory','purple',num(summary.units.Unidad ?? 0)+' unidades · '+money(summary.inventory))+
    kpi('Inventario físico',num(summary.physicalUnits.kg ?? 0)+' kg','inventory','cyan',num(summary.physicalUnits.Unidad ?? 0)+' unidades · '+money(summary.physicalValue))+
    kpi('Inventario reservado',num(summary.reservedUnits.kg ?? 0)+' kg','orders','amber',num(summary.reservedUnits.Unidad ?? 0)+' unidades reservadas')+'</div>'+
    panel('Productos más solicitados','Clasificación por rollos, sin cancelados',ranking.length?'<ol class="ranking">'+ranking.map(([id,qty])=>'<li><span>'+e(findName(data.products,id))+'</span><progress value="'+qty+'" max="'+ranking[0][1]+'"></progress><strong>'+num(qty)+' rollos</strong></li>').join('')+'</ol>':'<p class="empty">Aún no hay productos solicitados.</p>');
}
export function catalog(data, filters, portal) {
  const products = data.products.filter(p=>(!filters.category || p.category===filters.category) && normalized(p.name+' '+p.id).includes(normalized(filters.query ?? '')));
  return pageHead(portal?'Catálogo mayorista':'Catálogo de productos','Explora las telas deportivas y planas disponibles por rollo.')+
    '<div class="filterbar">'+field('Buscar producto',input('query',filters.query,'search','data-filter placeholder="Nombre o código"'))+
    field('Categoría',select('category',[['','Todas las categorías'],'Deportiva','Plana'],filters.category,'data-filter'))+'</div>'+
    (products.length?'<div class="catalog">'+products.map(p=>'<article class="product"><div class="product-image"><img src="./assets/'+e(p.image)+'" alt="Textura referencial de '+e(p.name)+'" loading="lazy"><span>'+e(p.category)+'</span></div><div class="product-body">'+code(p.id)+'<h2>'+e(p.name)+'</h2><div class="swatches">'+p.colors.map(c=>'<span><i style="background:'+swatches[c]+'"></i>'+e(c)+'</span>').join('')+'</div><div class="product-price"><strong>'+money(p.price)+'</strong><span> / metro</span><small>'+num(p.meters)+' m por rollo · '+money(p.meters*p.price)+'</small></div><div class="actions">'+btn('Solicitar pedido','new-order',p.id,'primary','plus')+(portal?'':btn('Editar','product',p.id))+'</div></div></article>').join('')+'</div>':'<p class="empty">No se encontraron productos.</p>');
}
export function orders(data, filters, client) {
  const portal=Boolean(client);
  const items=[...data.orders].filter(o=>(!portal || o.client===client) && (!filters.state || filters.state===o.status) &&
    normalized(o.id+' '+findName(data.clients,o.client)+' '+o.lines.map(l=>l.name).join(' ')).includes(normalized(filters.query ?? ''))).sort(byNewest);
  return pageHead(portal?'Mis pedidos':'Pedidos',portal?'Consulta el estado de tus solicitudes mayoristas.':'Registra y da seguimiento a las solicitudes mayoristas.',btn(portal?'Nueva solicitud':'Nuevo pedido','new-order','','primary','plus'))+
    '<div class="filterbar">'+field('Buscar pedido',input('query',filters.query,'search','data-filter placeholder="Código, cliente o producto"'))+
    field('Estado',select('state',[['','Todos los estados'],...states],filters.state,'data-filter'))+'</div>'+
    panel(portal?'Historial de solicitudes':'Registro de pedidos',items.length+' pedidos',orderRows(data,items,portal));
}
export function clients(data, filters) {
  const items=data.clients.filter(c=>normalized(c.id+' '+c.name+' '+c.city).includes(normalized(filters.query ?? '')));
  return pageHead('Clientes','Administra la cartera mayorista y consulta su historial.',btn('Nuevo cliente','client','','primary','plus'))+
    '<div class="filterbar">'+field('Buscar cliente',input('query',filters.query,'search','data-filter placeholder="Nombre, código o ciudad"'))+'</div>'+
    panel('Cartera de clientes',items.length+' clientes',table(['Código','Razón social','Tipo','Ciudad','Contacto','Registro','Pedidos',''],items.map(c=>[
      code(c.id),'<strong>'+e(c.name)+'</strong>',badge(c.type),e(c.city),e(c.email)+'<br><small>'+e(c.phone)+'</small>',e(shortDate(c.date)),
      btn(String(data.orders.filter(o=>o.client===c.id).length)+' pedidos','history',c.id,'text'),btn('Editar','client',c.id,'text')
    ])));
}
export function inventory(data) {
  const summary=metrics(data,[]);
  return pageHead('Inventario','Consulta existencias, reservas y consumos de materia prima.',btn('Registrar movimiento','movement','','primary','plus'))+
    panel('Materia prima','Valor físico '+money(summary.physicalValue)+' · Valor disponible '+money(summary.inventory),table(['Código','Insumo','Unidad','Físico','Reservado','Disponible','Mínimo','Costo unitario','Valor físico'],data.material.map(m=>{
      const balance=balances(data,m);
      return [code(m.id),'<strong>'+e(m.name)+'</strong>',e(m.unit),num(balance.physical),num(balance.reserved),'<strong>'+num(balance.available)+'</strong>',num(m.min),money(m.cost),money(balance.physical*m.cost)];
    })))+
    panel('Movimientos','Entradas, salidas, reservas, liberaciones y consumos',table(['Código','Fecha','Insumo','Tipo','Cantidad','Pedido','Producción','Motivo'],[...data.movements].sort(byNewest).map(m=>[
      code(m.id),e(shortDate(m.date)),e(findName(data.material,m.material)),badge(m.type),signed(m.type,m.quantity),
      m.order?btn(m.order,'order',m.order,'text'):'—',m.production?btn(m.production,'production',m.production,'text'):'—',e(m.notes)
    ])))+
    panel('Fichas técnicas','Consumos referenciales para simulaciones académicas',table(['Código','Producto','Insumos referenciales'],data.sheets.map(s=>[
      code(s.id),e(findName(data.products,s.product)),btn('Ver ficha','sheet',s.id,'text','arrow')
    ])));
}
export function production(data, filters) {
  const items=data.production.filter(op=>!filters.state || filters.state===op.status);
  return pageHead('Producción tercerizada','Coordina la fabricación y las recepciones de los proveedores.',btn('Nueva orden','production','','primary','plus'))+
    '<div class="filterbar">'+field('Estado',select('state',[['','Todos los estados'],...productionStates],filters.state,'data-filter'))+'</div>'+
    panel('Órdenes de producción',items.length+' órdenes',table(['Orden','Pedido','Proveedor','Producto','Rollos','Metros','Envío','Recepción estimada','Estado',''],[...items].reverse().map(op=>{
      const line=data.orders.find(o=>o.id===op.order)?.lines.find(l=>l.id===op.line);
      return [code(op.id),btn(op.order,'order',op.order,'text'),e(findName(data.suppliers,op.supplier)),e(line?.name),num(op.rolls),num(op.meters),e(shortDate(op.sent)),e(shortDate(op.due)),badge(op.status),btn('Ver / editar','production',op.id,'text')];
    })));
}
export function settings(scenario) {
  return pageHead('Configuración','Administra los datos locales del prototipo.')+
    panel('Escenarios de datos','Cada escenario conserva sus propios cambios en este navegador.',
      '<div class="settings-body">'+field('Escenario activo',select('scenario',[['demo','Demostración · Datos históricos'],['control','Prueba · Inventario inicial controlado']],scenario,'data-scenario'))+
      '<p>La demostración incluye pedidos, producción y movimientos de ejemplo. El escenario de prueba empieza con los saldos iniciales y los registros operativos vacíos.</p>'+
      btn('Restablecer '+(scenario==='demo'?'demostración':'escenario de prueba'),'reset','','danger','refresh')+'</div>');
}
export function clientAccess() {
  return pageHead('Mis pedidos','Consulta el estado de tus pedidos o ingresa con tu código de cliente.')+
    '<div class="access-grid">'+
    '<section class="panel access-card track-box"><div class="access-intro">'+icon('search')+'<div><h2>Consulta rápida de pedido</h2>'+
    '<p>Sin registrarte: escribe el código que recibiste al hacer tu pedido.</p></div></div>'+
    '<div class="inline-form">'+field('Código de pedido',input('order-code','','text','placeholder="Ej. PED036" autocomplete="off"'))+
    btn('Consultar','track-order','','primary','arrow')+'</div><p class="form-error" role="alert" hidden></p><div class="track-result" aria-live="polite"></div></section>'+
    '<section class="panel access-card client-access"><div class="access-intro">'+icon('clients')+'<div><h2>Ingresa como cliente</h2>'+
    '<p>Verás el historial completo de tu empresa y podrás enviar nuevas solicitudes.</p></div></div>'+
    '<div class="form-grid">'+field('Código de cliente',input('client-code','','text','placeholder="Ej. CLI016" autocomplete="off"'))+
    field('Correo o teléfono registrado',input('client-contact','','text','placeholder="correo o 000-000-016" autocomplete="off"'))+'</div>'+
    '<p class="form-error" role="alert" hidden></p>'+
    '<div class="access-actions">'+btn('Ver mis pedidos','client-verify','','primary','arrow')+
    '<small class="login-hint">Prueba: <b>CLI016</b> con <b>000-000-016</b> o <b>cliente16@example.invalid</b></small></div>'+
    '<div class="register-cta"><span>¿Primera vez con Norvatex?</span>'+btn('Registrarme como cliente','client-register','','secondary','plus')+'</div></section>'+
    '</div>';
}
const trackSteps = ['Recibido','Confirmado','En producción','Listo para entrega','Entregado'];
export function trackResult(order) {
  if (!order) return '<p class="empty">No encontramos ese código de pedido. Revisa que esté escrito como PED036.</p>';
  const current = trackSteps.indexOf(order.status);
  const steps = order.status==='Cancelado'
    ? '<p class="track-cancel">Este pedido fue cancelado. Si tienes dudas, comunícate con tu asesor comercial.</p>'
    : '<ol class="track-steps">'+trackSteps.map((s,i)=>'<li class="'+(i<current?'done':i===current?'current':'')+'"><i></i><span>'+e(s)+'</span></li>').join('')+'</ol>';
  return '<div class="track-card"><div class="track-head">'+code(order.id)+badge(order.status)+'</div>'+steps+
    '<div class="detail-grid"><div><small>Fecha de solicitud</small><strong>'+e(shortDate(order.date))+'</strong></div>'+
    '<div><small>Entrega estimada</small><strong>'+e(shortDate(order.due))+'</strong></div></div>'+
    '<ul class="track-lines">'+order.lines.map(l=>'<li>'+e(l.name)+' · '+e(l.color)+' · '+num(l.rolls)+' rollo'+(l.rolls===1?'':'s')+'</li>').join('')+'</ul>'+
    '<small class="login-hint">Por seguridad, la consulta rápida no muestra datos del cliente ni importes.</small></div>';
}
export function registerForm() {
  return '<p class="muted">Regístrate para enviar solicitudes y ver el historial de tus pedidos. Te asignaremos un código de cliente.</p>'+
    '<div class="form-grid">'+field('Razón social',input('name','','text','required placeholder="Ej. Confecciones Andes"'))+
    field('Ciudad o departamento',input('city','','text','required placeholder="Ej. Lima"'))+
    field('Teléfono',input('phone','','tel','required placeholder="000-000-021"'))+
    field('Correo (opcional)',input('email','','email','placeholder="empresa@example.invalid"'))+'</div>'+
    '<small class="login-hint">Prototipo académico: usa datos ficticios (teléfono 000-000-000 y correo .invalid).</small>';
}
