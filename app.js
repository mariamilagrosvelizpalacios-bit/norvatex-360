import {saveFactors} from './modules/inventory.js';
import {createRepository, loadSeed} from './modules/repository.js';
import {addMovement, addOrder, find, positive, registerClient, saveClient, saveProduction, stock, updateOrder} from './modules/domain.js';
import * as views from './modules/views.js';
import * as forms from './modules/forms.js';
import {btn, e, icon, num, select, today} from './modules/ui.js';
import {mountAssistant, unmountAssistant} from './modules/assistant.js';

// Acceso de demostración (prototipo académico): la contraseña se compara por su hash SHA-256.
// En producción se reemplaza por un servicio de autenticación real (p. ej. Supabase Auth o Microsoft Entra ID).
const ADMIN_USER='admin@norvatex.pe';
const ADMIN_HASH='e27c229aee4506401ee2691ee26d195de1d09f65c32cbba32f6abf72af8d4a0c';
const session=globalThis.sessionStorage;

const content=document.querySelector('#content');
const sidebar=document.querySelector('#sidebar');
const topbar=document.querySelector('#topbar');
const dialog=document.querySelector('#dialog');
const toast=document.querySelector('#toast');
const routes={dashboard:'Panel de gestión',orders:'Pedidos',catalog:'Catálogo',clients:'Clientes',inventory:'Inventario',production:'Producción',settings:'Configuración'};
const hashes={dashboard:'panel',orders:'pedidos',catalog:'catalogo',clients:'clientes',inventory:'inventario',production:'produccion',settings:'configuracion'};
const filters={};
let repository, data, scenario, mode, clientId, route, activeDialog, toastTimer, mobileNav=false;

function portal() { return mode==='portal'; }
function currentClient() { return clientId ? data?.clients.find(c=>c.id===clientId) : undefined; }
function availableRoutes() { return portal()?['catalog','orders']:Object.keys(routes); }
function routeName(key) { return portal() && key==='orders'?'Mis pedidos':routes[key]; }
function requestedRoute() {
  const key=Object.keys(hashes).find(name=>hashes[name]===location.hash.slice(1));
  return availableRoutes().includes(key)?key:availableRoutes()[0];
}
function setRoute(next) {
  if (!availableRoutes().includes(next)) return;
  route=next;
  mobileNav=false;
  if (location.hash!=='#'+hashes[next]) history.pushState(null,'','#'+hashes[next]);
  render();
  window.scrollTo(0,0);
  content.focus({preventScroll:true});
}
function notify(message, error = false) {
  clearTimeout(toastTimer);
  toast.className='visible'+(error?' error':'');
  toast.innerHTML=icon(error?'close':'check')+'<span>'+e(message)+'</span>';
  toastTimer=setTimeout(()=>{toast.className='';toast.textContent='';},5000);
}
function navLink(key) {
  return '<a href="#'+hashes[key]+'" '+(key===route?'class="current" aria-current="page"':'')+' data-action="route" data-id="'+key+'">'+icon(key)+'<span>'+routeName(key)+'</span>'+(key===route?'<i></i>':'')+'</a>';
}
function renderShell() {
  sidebar.className=mobileNav?'open':'';
  sidebar.innerHTML='<a class="brand" href="#'+hashes[availableRoutes()[0]]+'" data-action="route" data-id="'+availableRoutes()[0]+'"><img src="./assets/logo.svg" alt=""><span><strong>NORVATEX <b>360</b></strong><small>Distribuidora textil</small></span></a>'+
    '<nav aria-label="Navegación principal"><p>'+ (portal()?'PORTAL MAYORISTA':'GESTIÓN COMERCIAL')+'</p>'+availableRoutes().filter(k=>k!=='settings').map(navLink).join('')+
    (portal()?'':'<p class="system-label">SISTEMA</p>'+navLink('settings'))+'</nav>'+
    '<div class="side-footer"><div class="avatar">'+(portal()?(currentClient()?'CM':'IN'):'AD')+'</div><div><strong>'+(portal()?e(currentClient()?.name ?? 'Invitado'):'Administración')+'</strong><small>'+(portal()?'Portal mayorista':'Distribuidora Norvatex')+'</small></div></div>';
  topbar.innerHTML='<div class="breadcrumb"><button type="button" class="icon-button toggle" aria-label="Menú" aria-expanded="'+mobileNav+'" data-action="menu">'+icon('menu')+'</button><span>Inicio</span><b>/</b><strong>'+routeName(route)+'</strong></div>'+
    '<div class="top-actions"><span class="prototype"><i></i>Prototipo académico – Datos ficticios</span>'+
    (portal()
      ?(currentClient()?'<span class="session-chip">'+icon('clients')+'<span>'+e(currentClient().name)+' <small>'+e(currentClient().id)+'</small></span><button type="button" class="link-button" data-action="client-exit">Salir</button></span>':'')+
        '<button type="button" class="btn secondary admin-access" data-action="login">'+icon('settings')+'Acceso administrador</button>'
      :'<span class="session-chip admin">'+icon('inventory')+'<span>Administrador</span></span><button type="button" class="btn secondary" data-action="logout">'+icon('close')+'Cerrar sesión</button>')+
    '</div>';
}
function renderContent() {
  const currentFilters=filters[mode+route] ?? {};
  const args=[data,currentFilters];
  const pages={
    dashboard:()=>views.dashboard(...args,scenario), catalog:()=>views.catalog(...args,portal()),
    orders:()=>portal()&&!currentClient()?views.clientAccess():views.orders(...args,portal()?clientId:''), clients:()=>views.clients(...args),
    inventory:()=>views.inventory(data), production:()=>views.production(...args),settings:()=>views.settings(scenario)
  };
  content.innerHTML=pages[route]();
}
function render() { renderShell(); renderContent(); }
function reload() {
  data=repository.read(scenario);
  if (clientId && !data.clients.some(c=>c.id===clientId)) { clientId=null; session.removeItem('norvatex:client'); }
}
function openDialog(title, body, options = {}) {
  if (dialog.open) dialog.close();
  const context={...options, busy:false};
  activeDialog=context;
  dialog.innerHTML=forms.dialogLayout(title,body,options.label,options.wide);
  dialog.showModal();
  const form=dialog.querySelector('form');
  const alert=form.querySelector('.form-error');
  const fail=error=>{alert.hidden=false;alert.textContent=error.message;alert.scrollIntoView({block:'nearest'});};
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (!options.save || context.busy || context.saved) return;
    const invalid=[...form.elements].find(el=>el.willValidate && !el.validity.valid);
    if (invalid) {
      const label=invalid.closest('label')?.querySelector('span')?.textContent ?? 'Campo';
      const message=invalid.validity.valueMissing?'Completa «'+label+'».':
        invalid.type==='number'?(invalid.name==='rolls'?'La cantidad de rollos debe ser un número entero mayor a cero.':'Ingresa un valor válido y mayor a cero para «'+label+'».'):'Revisa el valor de «'+label+'».';
      fail(new Error(message));
      invalid.focus();
      return;
    }
    alert.hidden=true;
    context.busy=true;
    const submit=form.querySelector('[type=submit]');
    submit.disabled=true;
    try {
      const message=await options.save(form);
      context.saved=true;
      reload();
      if (activeDialog===context && dialog.open) dialog.close();
      render();
      notify(message);
    } catch (error) {
      fail(error);
      submit.disabled=false;
    } finally {
      context.busy=false;
    }
  });
  return form;
}
function startOrder(productId) {
  if (portal() && !currentClient()) {
    setRoute('orders');
    notify('Ingresa con tu código de cliente o regístrate para enviar una solicitud.',true);
    return;
  }
  const isPortal=portal();
  const profile=clientId;
  const requestId=globalThis.crypto?.randomUUID?.() ?? Date.now()+'-'+Math.random();
  const form=openDialog(isPortal?'Nueva solicitud':'Nuevo pedido',forms.orderForm(data,isPortal,profile),{
    wide:true, kind:'order', label:isPortal?'Enviar solicitud':'Registrar pedido',
    save:async form=>{
      const input={...forms.values(form),lines:forms.readLines(form)};
      if (isPortal) input.client=profile;
      const order=await repository.update(scenario, snapshot=>addOrder(snapshot,input,requestId,isPortal));
      return 'Pedido '+order.id+' registrado correctamente.';
    }
  });
  form.querySelector('#lines').innerHTML=forms.orderLine(data,productId,isPortal);
  forms.updateEstimate(form);
}
function showOrder(id) {
  const order=find(data.orders,id,'Pedido');
  const isPortal=portal();
  if (isPortal && order.client!==clientId) return;
  openDialog('Pedido '+id,forms.orderDetail(data,order,isPortal),isPortal?{wide:true}:{
    wide:true,label:'Guardar cambios',
    save:async form=>{
      await repository.update(scenario,snapshot=>updateOrder(snapshot,id,forms.values(form)));
      return 'Pedido '+id+' actualizado.';
    }
  });
}
function showClient(id) {
  const client=id?find(data.clients,id,'Cliente'):null;
  openDialog(client?'Editar cliente':'Nuevo cliente',forms.clientForm(data,client),{label:'Guardar cliente',
    save:async form=>{
      const input=forms.values(form);
      if (client) input.id=client.id;
      const saved=await repository.update(scenario,snapshot=>saveClient(snapshot,input,client?.id));
      return 'Cliente '+saved.id+' guardado.';
    }
  });
}
function showProduct(id) {
  const product=find(data.products,id,'Producto');
  openDialog('Editar · '+product.name,forms.productForm(product),{label:'Guardar cambios',
    save:async form=>{
      const input=forms.values(form);
      await repository.update(scenario,snapshot=>{
        const current=find(snapshot.products,id,'Producto');
        const meters=positive(input.meters,'Los metros por rollo');
        const price=positive(input.price,'El precio por metro');
        Object.assign(current,{meters,price});
      });
      return 'Valores de referencia actualizados.';
    }
  });
}
function showMovement() {
  openDialog('Registrar movimiento',forms.movementForm(data),{kind:'movement',label:'Guardar movimiento',
    save:async form=>{
      const entry=await repository.update(scenario,snapshot=>addMovement(snapshot,forms.values(form)));
      return 'Movimiento '+entry.id+' registrado.';
    }
  });
}
function showProduction(id) {
  const op=id?find(data.production,id,'Orden de producción'):null;
  const body=forms.productionForm(data,op);
  if (!body) {
    openDialog('Nueva orden de producción','<p>Registra un pedido y confírmalo para asignarlo a un proveedor.</p>');
    return;
  }
  const form=openDialog(op?'Orden '+op.id:'Nueva orden de producción',body,{kind:'production',op,label:'Guardar orden',
    save:async form=>{
      const entry=await repository.update(scenario,snapshot=>saveProduction(snapshot,forms.values(form),op?.id));
      return 'Orden '+entry.id+' guardada.';
    }
  });
  forms.refreshProductionForm(form,data,op);
}
function resetScenario() {
  openDialog('Restablecer datos','<p>Se perderán las modificaciones locales de '+(scenario==='demo'?'la demostración':'este escenario de prueba')+'.</p>',{
    label:'Restablecer datos',
    save:async ()=>{
      await repository.reset(scenario);
      for (const key of Object.keys(filters)) delete filters[key];
      return 'Datos iniciales restaurados.';
    }
  });
}

async function sha256(text) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function enterAdmin() {
  mode='admin';
  route='dashboard';
  history.pushState(null,'','#'+hashes.dashboard);
  mountAssistant().catch(()=>notify('No se pudo cargar el Asistente Norvatex.',true));
}
function login() {
  const form=openDialog('Acceso administrador',
    '<p class="muted">Ingresa con tu cuenta de administración para ver el panel de gestión y el Asistente Norvatex (IA).</p>'+
    '<label class="field"><span>Correo</span><input name="user" type="email" autocomplete="username" required></label>'+
    '<label class="field"><span>Contraseña</span><input name="password" type="password" autocomplete="current-password" required></label>'+
    '<p class="login-hint">Prototipo académico · usuario de demostración: <b>admin@norvatex.pe</b></p>',
    {label:'Ingresar', save:async form=>{
      const {user,password}=forms.values(form);
      if (user.trim().toLowerCase()!==ADMIN_USER || await sha256(password)!==ADMIN_HASH) throw new Error('Correo o contraseña incorrectos.');
      session.setItem('norvatex:session','admin');
      enterAdmin();
      return 'Sesión iniciada. Bienvenido al panel de gestión.';
    }});
  form.elements.user.focus();
}
function logout() {
  session.removeItem('norvatex:session');
  unmountAssistant();
  mode='portal';
  setRoute('catalog');
  notify('Sesión cerrada.');
}
function verifyClient() {
  const box=content.querySelector('.client-access');
  const code=box.querySelector('[name=client-code]').value.trim().toUpperCase();
  const contact=box.querySelector('[name=client-contact]').value.trim().toLowerCase();
  const error=box.querySelector('.form-error');
  const digits=value=>String(value ?? '').replace(/\D/g,'');
  const client=data.clients.find(c=>c.id.toUpperCase()===code &&
    ((c.email && String(c.email).toLowerCase()===contact) || (digits(contact) && digits(c.phone)===digits(contact))));
  if (!code || !contact || !client) {
    error.hidden=false;
    error.textContent=!code || !contact?'Completa tu código de cliente y tu correo o teléfono registrado.':'Los datos no coinciden con ningún cliente registrado.';
    return;
  }
  clientId=client.id;
  session.setItem('norvatex:client',clientId);
  render();
  notify('Hola, '+client.name+'. Estos son tus pedidos.');
}
function trackOrder() {
  const box=content.querySelector('.track-box');
  const code=box.querySelector('[name=order-code]').value.trim().toUpperCase();
  const error=box.querySelector('.form-error');
  error.hidden=Boolean(code);
  error.textContent=code?'':'Escribe el código de tu pedido.';
  box.querySelector('.track-result').innerHTML=code?views.trackResult(data.orders.find(o=>o.id.toUpperCase()===code)):'';
}
function startRegistration() {
  const form=openDialog('Registro de nuevo cliente',views.registerForm(),{label:'Registrarme',
    save:async form=>{
      const client=await repository.update(scenario,snapshot=>registerClient(snapshot,{...forms.values(form),date:today()}));
      clientId=client.id;
      session.setItem('norvatex:client',clientId);
      route='orders';
      history.pushState(null,'','#'+hashes.orders);
      return 'Registro completado. Tu código de cliente es '+client.id+': guárdalo para ingresar y consultar tus pedidos.';
    }});
  form.elements.name.focus();
}
function exitClient() {
  clientId=null;
  session.removeItem('norvatex:client');
  render();
  notify('Saliste de tu cuenta de cliente.');
}

const adminActions={
  client:showClient, product:showProduct, movement:showMovement, production:showProduction, reset:resetScenario,
  history:id=>{const client=find(data.clients,id,'Cliente');openDialog('Historial · '+client.name,forms.history(data,client),{wide:true});},
  sheet:id=>{
    const sheet=find(data.sheets,id,'Ficha técnica');
    openDialog('Ficha técnica · '+find(data.products,sheet.product,'Producto').name, forms.sheetDetail(data,sheet), {
      wide:true, label:'Guardar factores',
      save:async form=>{
        await repository.update(scenario,snapshot=>saveFactors(snapshot,id,forms.values(form)));
        return 'Factores referenciales actualizados.';
      }
    });
  }
};
const actions={
  route:setRoute, 'new-order':startOrder, order:showOrder,
  login:()=>{ if (portal()) login(); }, logout, 'client-verify':verifyClient, 'client-exit':exitClient,
  'track-order':()=>{ if (portal()) trackOrder(); }, 'client-register':()=>{ if (portal()) startRegistration(); },
  menu:()=>{mobileNav=!mobileNav;renderShell();topbar.querySelector('.toggle').focus();},
  close:()=>{if (!activeDialog?.busy) dialog.close();},
  'add-line':()=>{
    const form=dialog.querySelector('form');
    form.querySelector('#lines').insertAdjacentHTML('beforeend',forms.orderLine(data,undefined,portal()));
    forms.updateEstimate(form);
    form.querySelector('.line:last-child select').focus();
  },
  'remove-line':(_,button)=>{
    const form=dialog.querySelector('form');
    if (form.querySelectorAll('.line').length===1) {notify('El pedido debe incluir al menos un producto.',true);return;}
    button.closest('.line').remove();
    forms.updateEstimate(form);
    form.querySelector('[data-action=add-line]').focus();
  }
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');
  if (!button) return;
  event.preventDefault();
  if (activeDialog?.busy && dialog.open) return;
  const {action,id}=button.dataset;
  const handler=actions[action] ?? (!portal()?adminActions[action]:undefined);
  try { handler?.(id,button); } catch (error) {notify(error.message,true);}
});
dialog.addEventListener('cancel', event=>{if (activeDialog?.busy) event.preventDefault();});
function applyFilter(element) {
  const current=filters[mode+route] ??= {};
  current[element.name]=element.value;
  const selection=element.type==='search'?element.selectionStart:null;
  renderContent();
  const replacement=content.querySelector('[data-filter][name="'+element.name+'"]');
  replacement?.focus({preventScroll:true});
  if (selection!==null && replacement) replacement.setSelectionRange(selection,selection);
}
document.addEventListener('input',event=>{
  const element=event.target;
  if (element.matches('input[data-filter]') && !event.isComposing) applyFilter(element);
  if (!dialog.contains(element)) return;
  const form=element.form;
  if (activeDialog.kind==='order' && element.closest('.line')) forms.updateEstimate(form);
  if (activeDialog.kind==='production' && element.name==='rolls') forms.refreshProductionForm(form,data,activeDialog.op);
});
content.addEventListener('keydown',event=>{
  if (event.key!=='Enter') return;
  if (event.target.closest('.client-access input')) { event.preventDefault(); verifyClient(); }
  else if (event.target.closest('.track-box input')) { event.preventDefault(); trackOrder(); }
});
document.addEventListener('change',event=>{
  const element=event.target;
  if (element.matches('select[data-filter]')) applyFilter(element);
  else if (element.matches('[data-scenario]')) {
    scenario=element.value;
    localStorage.setItem('norvatex:scenario',scenario);
    for (const key of Object.keys(filters)) delete filters[key];
    reload();
    render();
    notify(scenario==='control'?'Escenario de prueba activado.':'Demostración activada.');
  } else if (dialog.contains(element)) {
    const form=element.form;
    if (activeDialog.kind==='order' && element.name==='product') forms.updateLineProduct(form,element,data);
    if (activeDialog.kind==='production' && ['order','line'].includes(element.name)) forms.refreshProductionForm(form,data,activeDialog.op,element.name);
    if (activeDialog.kind==='movement' && element.name==='material') {
      const material=find(data.material,element.value,'Insumo');
      form.querySelector('#movement-stock').textContent=num(stock(data,material))+' '+material.unit;
    }
  }
});
window.addEventListener('hashchange',()=>{
  if (!repository || location.hash==='#content') return;
  route=requestedRoute();
  if (location.hash!=='#'+hashes[route]) history.replaceState(null,'','#'+hashes[route]);
  render();
});
window.addEventListener('storage',event=>{
  if (repository && event.key==='norvatex:v1:'+scenario) {reload();render();}
});
try {
  repository=createRepository(localStorage,await loadSeed());
  scenario=localStorage.getItem('norvatex:scenario')==='control'?'control':'demo';
  localStorage.removeItem('norvatex:role');
  mode=session.getItem('norvatex:session')==='admin'?'admin':'portal';
  clientId=session.getItem('norvatex:client');
  reload();
  route=requestedRoute();
  if (location.hash && location.hash!=='#'+hashes[route]) history.replaceState(null,'','#'+hashes[route]);
  render();
  if (!portal()) mountAssistant().catch(()=>notify('No se pudo cargar el Asistente Norvatex.',true));
} catch (error) {
  content.innerHTML='<div class="panel empty"><h1>No se pudo iniciar NORVATEX 360</h1><p>'+e(error.message)+'</p><p>Abre la aplicación desde un servidor HTTP y comprueba que el navegador permite el almacenamiento local.</p></div>';
}
