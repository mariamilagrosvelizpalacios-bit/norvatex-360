import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { addMovement, addOrder, lineTotals, metrics, orderTotals, saveProduction, stock, updateOrder } from '../modules/domain.js';
import { createRepository } from '../modules/repository.js';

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
test('Vincula producción sin exceder lo pedido ni mover inventario',async()=>{
  const {repo}=repository();
  const order=await repo.update('control',data=>addOrder(data,input,'request-2'));
  const op={order:order.id,line:'L1',supplier:'PRV001',rolls:2,sent:input.date,due:input.due,status:'En fabricación',specs:'Azul'};
  await repo.update('control',data=>saveProduction(data,op));
  assert.equal(repo.read('control').orders[0].status,'En producción');
  assert.equal(repo.read('control').movements.length,0);
  await assert.rejects(repo.update('control',data=>saveProduction(data,op)),/exceden/);
  await assert.rejects(repo.update('control',data=>updateOrder(data,order.id,{status:'Entregado',due:input.due})),/activas/);
});
