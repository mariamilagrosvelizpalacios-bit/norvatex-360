export const e = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const money = value => 'S/ ' + new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
export const num = value => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 }).format(value);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
export const plusDays = (day, amount) => new Date(Date.parse(day) + amount * 86400000).toISOString().slice(0, 10);
export const shortDate = day => day ? new Intl.DateTimeFormat('es-PE', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(day)) : '—';
export const normalized = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

const icons = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  orders:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h3"/>',
  catalog:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  clients:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/>',
  inventory:'<path d="M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10m-4-16 9 4"/>',
  production:'<path d="M3 21V8l6 4V8l6 4V5h4l2 16zM7 17h1m4 0h1m4 0h1"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3-.7 2.3-2 .9-2.3-.7-1.5 2.6L5 9.8v2.4l-1.5 1.7L5 16.5l2.3-.7 2 .9.7 2.3h3l.7-2.3 2-.9 2.3.7 1.5-2.6-1.5-1.7V9.8l1.5-1.7L18 5.5l-2.3.7-2-.9L13 3z" transform="translate(.5 1)"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wallet:'<path d="M20 8V6H5a2 2 0 0 0 0 4h15v10H5a2 2 0 0 1-2-2V8m17 5h-5v4h5m-3-2h.01"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  grid:'<path d="M4 7h16M4 12h16M4 17h16M7 4v16m10-16v16"/>',
  chart:'<path d="M4 4v16h17M8 14l4-5 4 3 4-7"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2 6m2-10v4h-4"/>'
};
export const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] ?? icons.grid) + '</svg>';
export function btn(label, action, id = '', style = 'secondary', glyph = '') {
  return '<button type="button" class="btn '+style+'" data-action="'+e(action)+'" data-id="'+e(id)+'">'+(glyph?icon(glyph):'')+e(label)+'</button>';
}
const stateColors = {'Recibido':'amber','Confirmado':'blue','En producción':'purple','Listo para entrega':'cyan','Entregado':'green','Cancelado':'gray','Planificada':'amber','En fabricación':'purple','Recibida':'green','Cancelada':'gray','Nuevo':'blue','Recurrente':'green','Entrada':'green','Salida':'amber','Reserva':'purple','Liberación':'cyan','Consumo':'amber'};
export const badge = value => '<span class="badge '+(stateColors[value] ?? 'gray')+'"><i></i>'+e(value)+'</span>';
export const field = (label, control) => '<label class="field"><span>'+e(label)+'</span>'+control+'</label>';
export function input(name, value = '', type = 'text', extra = 'required') {
  return '<input name="'+e(name)+'" value="'+e(value)+'" type="'+e(type)+'" '+extra+'>';
}
export function select(name, options, value, extra = '') {
  return '<select name="'+e(name)+'" '+extra+'>'+options.map(item => {
    const [id, label] = Array.isArray(item) ? item : [item, item];
    return '<option value="'+e(id)+'"'+(id===value?' selected':'')+'>'+e(label)+'</option>';
  }).join('')+'</select>';
}
export const textarea = (name, value = '', required = false) => '<textarea name="'+e(name)+'" rows="3" '+(required?'required':'')+'>'+e(value)+'</textarea>';
export function table(headers, rows, message = 'No hay registros para mostrar.') {
  return rows.length ? '<div class="table-scroll"><table><thead><tr>'+headers.map(c=>'<th scope="col">'+e(c)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : '<p class="empty">'+e(message)+'</p>';
}
export const panel = (title, subtitle, body, action = '') => '<section class="panel"><div class="panel-head"><div><h2>'+e(title)+'</h2>'+(subtitle?'<p>'+e(subtitle)+'</p>':'')+'</div>'+action+'</div>'+body+'</section>';
export const pageHead = (title, subtitle, action = '') => '<div class="page-head"><div><h1>'+e(title)+'</h1><p>'+e(subtitle)+'</p></div>'+action+'</div>';
