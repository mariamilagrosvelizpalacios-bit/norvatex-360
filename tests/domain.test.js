import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { addMovement, addOrder, lineTotals, metrics, orderTotals, registerClient, saveProduction, stock, updateOrder } from '../modules/domain.js';
import { balances, saveFactors } from '../modules/inventory.js';
import { createRepository, keyFor } from '../modules/repository.js';

const seed=Object.fromEntries(['products','material','sheets','clients','suppliers','orders','production','movements'].map(name=>[
  name,JSON.parse(fs.readFileSync(new URL('../data/'+name+'.json',import.meta.url)))
]));
function repository() {
  const memory=new Map();
  const storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  return {storage, repo:createRepository(storage,seed)};
}
const line={product:'TEX001',rolls:2,meters:80,price:6.50,color:'Azul',design:'Simple'};
const input={client:'CLI001',date:'2026-12-08',due:'2026-12-22',status:'Confirmado',lines:[line]};

test('Calcula metros y soles para una o varias líneas',()=>{
  assert.deepEqual(lineTotals(line),{meters:160,cents:104000});
  assert.deepEqual(orderTotals([line,{...line,price:2}]),{meters:320,cents:136000});
});
test('Rechaza cantidades negativas, fraccionadas o vacías sin modificar datos',async()=>{
  const {repo}=repository();
  const before=repo.read('demo');
  for (const rolls of [-3,0,1.5,'','z']) {
    await assert.rejects(repo.update('demo',data=>addOrder(data,{...input,lines:[{...line,product:'TEX004',rolls,meters:60}]})),/entero mayor a cero/);
  }
  assert.deepEqual(repo.read('demo'),before);
});
test('Mantiene el precio histórico, persiste y deduplica una solicitud',async()=>{
  const {repo,storage}=repository();
  await Promise.all([1,2].map(()=>repo.update('control',data=>addOrder(data,input,'request-1'))));
  await repo.update('control',data=>{data.products[0].price=9;});
  const saved=createRepository(storage,seed).read('control');
  assert.equal(saved.orders.length,1);
  assert.equal(saved.orders[0].id,'PED001');
  assert.equal(saved.orders[0].lines[0].price,6.5);
  assert.equal(repo.read('demo').orders.length,40);
});
test('Concilia los indicadores y los vínculos del dataset de demostración',()=>{
  const counts={products:10,material:10,sheets:10,clients:20,suppliers:5,orders:40,production:20,movements:20};
  for (const [name,count] of Object.entries(counts)) {
    assert.equal(seed[name].length,count);
    assert.equal(new Set(seed[name].map(x=>x.id)).size,count);
  }
  const summary=metrics(seed,seed.orders);
  const expected=seed.orders.filter(o=>o.status!=='Cancelado').reduce((sum,o)=>sum+o.lines.reduce((subtotal,l)=>subtotal+l.rolls*l.meters*l.price*100,0),0);
  assert.equal(summary.cents,expected);
  assert.equal(summary.total,40);
  assert.equal(summary.pending,8);
  assert.equal(summary.counts['En producción'],11);
  assert.equal(summary.newClients,7);
  assert.deepEqual(summary.units,{kg:1715,Unidad:260});
  for(const op of seed.production) {
    const order=seed.orders.find(o=>o.id===op.order);
    const line=order.lines.find(l=>l.id===op.line);
    assert.ok(seed.suppliers.some(s=>s.id===op.supplier));
    assert.equal(op.meters,op.rolls*line.meters);
  }
  for (const sheet of seed.sheets) {
    assert.ok(seed.products.some(p=>p.id===sheet.product));
    for (const item of sheet.inputs) assert.ok(seed.material.some(m=>m.id===item.material));
  }
});
test('Escenario controlado y movimientos sin saldos negativos',async()=>{
  const {repo}=repository();
  const data=repo.read('control');
  assert.equal(data.orders.length+data.movements.length+data.production.length,0);
  assert.equal(stock(data,data.material[0]),500);
  const move={material:'MP001',type:'Salida',date:input.date,notes:'Prueba'};
  await assert.rejects(repo.update('control',db=>addMovement(db,{...move,quantity:501})),/supera/);
  await repo.update('control',db=>addMovement(db,{...move,quantity:12.5}));
  assert.equal(stock(repo.read('control'),data.material[0]),487.5);
  await repo.reset('control');
  assert.equal(stock(repo.read('control'),data.material[0]),500);
});
test('Vincula producción, consume la reserva y evita reasignar rollos',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',data=>addOrder(data,input,'request-2'));
  const op={order:order.id,line:'L1',supplier:'PRV001',rolls:2,sent:input.date,due:input.due,status:'En fabricación',specs:'Azul'};
  const saved=await repo.update('control',data=>saveProduction(data,op));
  await repo.update('control',data=>saveProduction(data,op,saved.id));
  assert.equal(repo.read('control').orders[0].status,'En producción');
  const data=repo.read('control');
  assert.equal(data.movements.filter(m=>m.type==='Consumo').length,4);
  assert.ok(data.movements.filter(m=>m.type==='Consumo').every(m=>m.order===order.id && m.production===saved.id));
  assert.deepEqual(balances(data,data.material[2]),{physical:310,reserved:0,available:310});
  await assert.rejects(repo.update('control',data=>saveProduction(data,op)),/exceden/);
  await assert.rejects(repo.update('control',data=>updateOrder(data,order.id,{status:'Entregado',due:input.due})),/activas/);
});

const statusChange = (db, id, status) => updateOrder(db,id,{status,due:input.due});
const balanceOf = (data, id = 'MP003') => balances(data,data.material.find(m=>m.id===id));

test('Reserva suficiente de forma idempotente y actualiza los indicadores',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',db=>addOrder(db,{...input,status:'Recibido'}));
  await Promise.all([1,2].map(()=>repo.update('control',db=>statusChange(db,order.id,'Confirmado'))));
  const data=repo.read('control');
  assert.deepEqual(balanceOf(data),{physical:350,reserved:40,available:310});
  assert.deepEqual(balanceOf(data,'MP006'),{physical:50,reserved:.64,available:49.36});
  assert.deepEqual(balanceOf(data,'MP007'),{physical:60,reserved:0,available:60});
  assert.deepEqual(balanceOf(data,'MP010'),{physical:250,reserved:2,available:248});
  assert.equal(data.movements.length,4);
  const summary=metrics(data,data.orders);
  assert.deepEqual(summary.physicalUnits,{kg:1670,Unidad:250});
  assert.deepEqual(summary.reservedUnits,{kg:41.76,Unidad:2});
  assert.deepEqual(summary.units,{kg:1628.24,Unidad:248});
  await assert.rejects(repo.update('control',db=>addMovement(db,{material:'MP003',type:'Salida',quantity:311,
    date:input.date,notes:'Prueba'})),/saldo disponible/);
});

test('El stock insuficiente impide confirmar o crear en Confirmado y no deja cambios parciales',async()=>{
  const {repo}=repository();
  const large={...input,lines:[{...line,rolls:18}]};
  const order=await repo.update('control',db=>addOrder(db,{...large,status:'Recibido'}));
  const before=repo.read('control');
  await assert.rejects(repo.update('control',db=>statusChange(db,order.id,'Confirmado')),/Hilo polyalgodón \(faltan 10 kg\)/);
  await assert.rejects(repo.update('control',db=>addOrder(db,large)),/Stock insuficiente/);
  assert.deepEqual(repo.read('control'),before);
});

test('Cancela y libera exactamente una vez sin descontar stock físico',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',db=>addOrder(db,input));
  for (let i=0;i<2;i++) await repo.update('control',db=>statusChange(db,order.id,'Cancelado'));
  const data=repo.read('control');
  assert.deepEqual(balanceOf(data),{physical:350,reserved:0,available:350});
  assert.equal(data.movements.filter(m=>m.type==='Liberación').length,4);
  assert.equal(data.movements.filter(m=>m.type==='Consumo').length,0);
  assert.equal(metrics(data,data.orders).cents,0);
});

test('Producción parcial conserva el consumo y solo libera lo pendiente al cancelar',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',db=>addOrder(db,input));
  const draft={order:order.id,line:'L1',supplier:'PRV001',rolls:1,sent:input.date,due:input.due,status:'Planificada',specs:'Azul'};
  const op=await repo.update('control',db=>saveProduction(db,draft));
  assert.deepEqual(balanceOf(repo.read('control')),{physical:350,reserved:40,available:310});
  for (let i=0;i<2;i++) await repo.update('control',db=>saveProduction(db,{...draft,status:'En fabricación'},op.id));
  assert.deepEqual(balanceOf(repo.read('control')),{physical:330,reserved:20,available:310});
  await assert.rejects(repo.update('control',db=>saveProduction(db,{...draft,status:'En fabricación',rolls:2},op.id)),/conserva los rollos/);
  await repo.update('control',db=>statusChange(db,order.id,'Cancelado'));
  const data=repo.read('control');
  assert.deepEqual(balanceOf(data),{physical:330,reserved:0,available:330});
  assert.equal(data.production[0].status,'Cancelada');
  assert.equal(data.movements.filter(m=>m.type==='Consumo').length,4);
  assert.equal(data.movements.filter(m=>m.type==='Liberación').length,4);
});

test('La producción directa consume una vez y los factores editados solo afectan futuras reservas',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',db=>addOrder(db,input));
  await repo.update('control',db=>saveFactors(db,'FT001',{'factor-0':.30,'factor-1':.004,'factor-2':.004,'factor-3':.007,'factor-4':1}));
  for (let i=0;i<2;i++) await repo.update('control',db=>statusChange(db,order.id,'En producción'));
  await repo.update('control',db=>saveProduction(db,{order:order.id,line:'L1',supplier:'PRV001',rolls:2,
    sent:input.date,due:input.due,status:'En fabricación',specs:'Azul'}));
  await repo.update('control',db=>addOrder(db,input));
  const data=repo.read('control');
  assert.deepEqual(balanceOf(data),{physical:310,reserved:48,available:262});
  assert.equal(data.movements.filter(m=>m.type==='Consumo').length,4);
});

test('Lee un guardado V1.0 sin reinterpretar producción histórica y conserva los saldos',async()=>{
  const {repo,storage}=repository();
  storage.setItem(keyFor('demo'),JSON.stringify(seed));
  const historic=seed.orders.find(order=>order.status==='En producción');
  const before=repo.read('demo');
  await repo.update('demo',db=>updateOrder(db,historic.id,{status:historic.status,due:historic.due,notes:'Actualización histórica'}));
  const data=repo.read('demo');
  assert.equal(data.orders.length,40);
  assert.deepEqual(data.movements,before.movements);
  assert.deepEqual(metrics(data,data.orders).units,metrics(before,before.orders).units);
  assert.equal(data.orders.find(o=>o.id===historic.id).notes,'Actualización histórica');
});

test('Fracciona lotes manteniendo la precisión y redondea unidades completas',async()=>{
  const {repo}=repository();
  await repo.update('control',db=>{db.sheets[0].inputs.at(-1).quantity=.5;});
  const order=await repo.update('control',db=>addOrder(db,{...input,lines:[{...line,rolls:3,meters:.001}]}));
  const op={order:order.id,line:'L1',supplier:'PRV001',rolls:1,sent:input.date,due:input.due,status:'En fabricación',specs:'Azul'};
  for (let i=0;i<3;i++) await repo.update('control',db=>saveProduction(db,op));
  const data=repo.read('control');
  assert.deepEqual(balanceOf(data),{physical:349.999,reserved:0,available:349.999});
  assert.deepEqual(balanceOf(data,'MP010'),{physical:248,reserved:0,available:248});
  assert.ok(data.movements.filter(m=>m.material==='MP010').every(m=>Number.isInteger(m.quantity)));
});

test('Registra un cliente nuevo desde el portal con correo opcional',()=>{
  const data=structuredClone(seed);
  const client=registerClient(data,{name:'Confecciones Andes',city:'Huancayo',phone:'000-000-021',email:'',date:'2026-12-12'});
  assert.equal(client.id,'CLI021');
  assert.equal(client.type,'Nuevo');
  assert.equal(client.email,'');
  assert.equal(data.clients.length,seed.clients.length+1);
  assert.throws(()=>registerClient(data,{name:'confecciones andes',city:'Lima',phone:'000-000-022',date:'2026-12-12'}),/razón social/);
  assert.throws(()=>registerClient(data,{name:'Otra',city:'Lima',phone:'999888777',date:'2026-12-12'}),/teléfono ficticio/);
  assert.throws(()=>registerClient(data,{name:'Otra',city:'Lima',phone:'000-000-023',email:'real@gmail.com',date:'2026-12-12'}),/\.invalid/);
});
