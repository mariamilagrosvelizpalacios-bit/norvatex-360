import {buildPlan, isLegacyProduction, requirements} from './inventory.js';
import {states, productionStates, designs, clientTypes, nextId, positive, orderTotals, lineTotals, stock} from './domain.js';
import {badge, btn, e, field, icon, input, money, num, plusDays, select, shortDate, table, textarea, today} from './ui.js';

const options = items => items.map(item=>[item.id,item.id+' · '+item.name]);
const decimal = 'required min="0" step="any"';
const whole = 'required min="1" step="1"';
export const values = element => Object.fromEntries(new FormData(element));

export function orderForm(data, portal, client) {
  const day=today();
  return '<div class="form-grid">'+(portal?'<div><span class="muted">Cliente</span><br><strong>'+e(data.clients.find(c=>c.id===client)?.name)+'</strong></div>':
    field('Cliente',select('client',[['','Seleccionar cliente'],...options(data.clients)],'','required')))+
    field('Fecha de solicitud',input('date',day,'date',portal?'required readonly':'required'))+
    field('Entrega estimada',input('due',plusDays(day,14),'date',portal?'required readonly':'required'))+
    (portal?'':field('Estado',select('status',states,'Recibido')))+'</div>'+
    '<div class="line-heading"><h3>Productos del pedido</h3>'+btn('Agregar producto','add-line','','secondary','plus')+'</div>'+
    '<div id="lines"></div>'+field('Observaciones',textarea('notes'))+
    '<div class="estimate" aria-live="polite"><div><span>Total de metros</span><strong id="estimate-meters">—</strong></div><div><span>Importe '+(portal?'estimado':'total')+'</span><strong id="estimate-amount">—</strong></div></div>';
}
export function orderLine(data, productId, portal) {
  const product=data.products.find(p=>p.id===productId) ?? data.products[0];
  return '<fieldset class="line" aria-label="Producto del pedido"><div class="form-grid line-grid">'+
    field('Producto',select('product',options(data.products),product.id))+
    field('Color',select('color',product.colors,product.colors[0]))+field('Diseño',select('design',designs,'Simple'))+
    field('Rollos',input('rolls',1,'number',whole))+field('Metros por rollo',input('meters',product.meters,'number',decimal))+
    field('Precio por metro (S/)',input('price',product.price,'number',decimal+(portal?' readonly':'')))+'</div>'+
    '<div class="line-end"><output>—</output>'+btn('Quitar producto','remove-line','','text','close')+'</div></fieldset>';
}
export function readLines(form) {
  return [...form.querySelectorAll('.line')].map(line=>Object.fromEntries([...line.querySelectorAll('[name]')].map(el=>[el.name,el.value])));
}
export function updateLineProduct(form, element, data) {
  const line=element.closest('.line');
  const product=data.products.find(p=>p.id===element.value);
  line.querySelector('[name=color]').innerHTML=product.colors.map(c=>'<option>'+e(c)+'</option>').join('');
  line.querySelector('[name=meters]').value=product.meters;
  line.querySelector('[name=price]').value=product.price;
  updateEstimate(form);
}
export function updateEstimate(form) {
  const lines=readLines(form);
  let valid=true;
  const checked=lines.map((line,i)=>{
    const output=form.querySelectorAll('.line output')[i];
    try {
      const entry={rolls:positive(line.rolls,'Rollos',true),meters:positive(line.meters,'Metros'),price:positive(line.price,'Precio')};
      const total=lineTotals(entry);
      output.textContent=num(total.meters)+' m · '+money(total.cents/100);
      return entry;
    } catch {
      output.textContent='—';
      valid=false;
      return null;
    }
  });
  let totals;
  try { if (valid && checked.length) totals=orderTotals(checked); } catch { /* El envío mostrará el error de rango. */ }
  form.querySelector('#estimate-meters').textContent=totals?num(totals.meters)+' m':'—';
  form.querySelector('#estimate-amount').textContent=totals?money(totals.cents/100):'—';
}
function materialRequirements(data, order) {
  if (isLegacyProduction(data, order)) return '<p class="muted">Pedido histórico. Sus movimientos previos se conservan sin aplicar consumos retroactivos.</p>';
  try {
    const rows = requirements(order.materialPlan ?? buildPlan(data, order.lines)).map(item => {
      const material = data.material.find(m => m.id === item.material);
      return [e(material.name), num(item.amount / 1000)+' '+e(material.unit), num(stock(data,material))+' '+e(material.unit)];
    });
    const title = order.materialPlan ? 'Requerimientos registrados al confirmar' : 'Requerimientos estimados';
    return '<h3>'+title+'</h3>'+table(['Insumo','Cantidad requerida','Disponible actual'], rows);
  } catch (error) {
    return '<p class="form-error">'+e(error.message)+'</p>';
  }
}
export function orderDetail(data, order, portal) {
  const client=data.clients.find(c=>c.id===order.client);
  const total=orderTotals(order.lines);
  const linked=data.production.filter(op=>op.order===order.id);
  return '<div class="detail-grid"><div><small>Cliente</small><strong>'+e(client?.name)+'</strong></div><div><small>Solicitud</small><strong>'+e(shortDate(order.date))+'</strong></div><div><small>Estado actual</small>'+badge(order.status)+'</div></div>'+
    table(['Producto','Color y diseño','Rollos','m / rollo','Precio / m','Total m','Subtotal'],order.lines.map(line=>{
      const totals=lineTotals(line);
      return [e(line.name),e(line.color+' · '+line.design),num(line.rolls),num(line.meters),money(line.price),num(totals.meters),money(totals.cents/100)];
    }))+'<div class="estimate"><div><span>Total de metros</span><strong>'+num(total.meters)+' m</strong></div><div><span>Importe total</span><strong>'+money(total.cents/100)+'</strong></div></div>'+
    (portal?'<p><strong>Entrega estimada:</strong> '+e(shortDate(order.due))+'</p><p>'+e(order.notes)+'</p>':
      '<div class="form-grid">'+field('Estado',select('status',states,order.status))+field('Entrega estimada',input('due',order.due,'date','required min="'+e(order.date)+'"'))+'</div>'+
      field('Observaciones',textarea('notes',order.notes))+materialRequirements(data,order)+
      (linked.length?'<div class="linked"><strong>Órdenes de producción</strong> '+linked.map(op=>btn(op.id+' · '+op.status,'production',op.id,'text')).join('')+'</div>':''));
}
export function clientForm(data, client) {
  return '<div class="form-grid">'+
    field('Código',input('id',client?.id ?? nextId(data.clients,'CLI'),'text',client?'required readonly':'required'))+
    field('Razón social ficticia',input('name',client?.name))+
    field('Tipo',select('type',clientTypes,client?.type))+
    field('Ciudad o departamento',input('city',client?.city))+
    field('Teléfono ficticio',input('phone',client?.phone,'tel','required placeholder="000-000-001"'))+
    field('Correo de ejemplo',input('email',client?.email,'email','required placeholder="cliente@example.invalid"'))+
    field('Fecha de registro',input('date',client?.date ?? today(),'date'))+'</div>';
}
export function history(data, client) {
  return table(['Pedido','Fecha','Estado','Importe',''],data.orders.filter(o=>o.client===client.id).sort((a,b)=>b.date.localeCompare(a.date)).map(o=>[
    e(o.id),e(shortDate(o.date)),badge(o.status),money(orderTotals(o.lines).cents/100),btn('Ver detalle','order',o.id,'text')
  ]));
}
export function productForm(product) {
  return '<div class="form-grid">'+field('Metros referenciales por rollo',input('meters',product.meters,'number',decimal))+
    field('Precio por metro (S/)',input('price',product.price,'number','required min="0.01" step="0.01"'))+'</div>';
}
export function movementForm(data) {
  return '<div class="form-grid">'+field('Insumo',select('material',options(data.material)))+
    field('Tipo de movimiento',select('type',['Entrada','Salida']))+field('Cantidad',input('quantity','','number',decimal))+
    field('Fecha',input('date',today(),'date'))+'</div>'+field('Motivo',textarea('notes','',true))+
    '<p class="muted">Saldo disponible <strong id="movement-stock">'+num(stock(data,data.material[0]))+' '+e(data.material[0].unit)+'</strong></p>';
}
export function sheetDetail(data, sheet) {
  return '<p class="muted">Factores ficticios para simulación académica. Los cambios se aplican a las próximas confirmaciones.</p>'+
    table(['Insumo','Factor de conversión','Base','Color'],sheet.inputs.map((row,index)=>{
      const material=data.material.find(m=>m.id===row.material);
      const label='Factor de '+material.name+' ('+material.unit+' por '+row.basis+')';
      return [e(material.name),field(label,input('factor-'+index,row.quantity,'number',decimal+' max="1000000"')),e(row.basis),e(row.color ?? '—')];
    }));
}
export function productionForm(data, op) {
  const eligible=data.orders.filter(o=>['Confirmado','En producción','Listo para entrega'].includes(o.status));
  if (!op && !eligible.length) return '';
  const order=op ? data.orders.find(o=>o.id===op.order) : eligible[0];
  return '<div class="form-grid">'+
    (op?'<div><small>Pedido asociado</small><br><strong>'+e(op.order)+'</strong></div>':
      field('Pedido asociado',select('order',eligible.map(o=>[o.id,o.id+' · '+o.lines.map(l=>l.name).join(', ')]),order.id)))+
    (op?'<div><small>Producto solicitado</small><br><strong>'+e(order.lines.find(l=>l.id===op.line)?.name)+'</strong></div>':
      field('Producto del pedido',select('line',lineOptions(order),order.lines[0].id)))+
    field('Proveedor',select('supplier',options(data.suppliers),op?.supplier))+
    field('Rollos solicitados',input('rolls',op?.rolls ?? order.lines[0].rolls,'number',whole+(op?.stockStarted?' readonly':'')))+
    field('Fecha de envío',input('sent',op?.sent ?? [today(),order.date].sort().at(-1),'date'))+
    field('Recepción estimada',input('due',op?.due ?? plusDays([today(),order.date].sort().at(-1),14),'date'))+
    field('Estado de producción',select('status',productionStates,op?.status))+'</div>'+
    field('Especificaciones de fabricación',textarea('specs',op?.specs ?? lineSpecs(order.lines[0]),true))+
    field('Observaciones',textarea('notes',op?.notes))+
    '<p class="muted">Metros solicitados <strong id="production-meters">—</strong></p>';
}
const lineOptions = order => order.lines.map(l=>[l.id,l.name+' · '+l.color+' · '+l.design]);
const lineSpecs = line => line.color+' · '+line.design+' · '+num(line.meters)+' m por rollo';
export function refreshProductionForm(form,data,op,changed) {
  const order=data.orders.find(o=>o.id===(op?.order ?? form.elements.order.value));
  if (changed==='order') {
    const current=form.elements.line;
    current.replaceWith(document.createRange().createContextualFragment(select('line',lineOptions(order),order.lines[0].id)));
    form.elements.sent.value=[today(),order.date].sort().at(-1);
    form.elements.due.value=plusDays(form.elements.sent.value,14);
  }
  const line=order.lines.find(l=>l.id===(op?.line ?? form.elements.line.value));
  if (changed==='order' || changed==='line') {
    form.elements.rolls.value=line.rolls;
    form.elements.specs.value=lineSpecs(line);
  }
  const amount=Number(form.elements.rolls.value)*line.meters;
  form.querySelector('#production-meters').textContent=amount>0 && Number.isFinite(amount)?num(amount)+' m':'—';
}
export function dialogLayout(title, body, submit, wide) {
  return '<div class="dialog-inner '+(wide?'wide':'')+'"><div class="dialog-head"><h2 id="dialog-title">'+e(title)+'</h2>'+
    '<button type="button" class="icon-button" aria-label="Cerrar" data-action="close">'+icon('close')+'</button></div>'+
    '<form novalidate><div class="dialog-body">'+body+'<p class="form-error" role="alert" hidden></p></div>'+
    '<div class="dialog-actions">'+btn(submit?'Cancelar':'Cerrar','close')+
    (submit?'<button class="btn primary" type="submit">'+e(submit)+'</button>':'')+'</div></form></div>';
}
