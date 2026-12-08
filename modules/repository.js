const datasets = ['products', 'material', 'sheets', 'clients', 'suppliers', 'orders', 'production', 'movements'];
export const keyFor = scenario => 'norvatex:v1:' + scenario;

export async function loadSeed() {
  return Object.fromEntries(await Promise.all(datasets.map(async name => {
    const response = await fetch(new URL('../data/' + name + '.json', import.meta.url));
    if (!response.ok) throw new Error('No se pudieron cargar los datos iniciales.');
    return [name, await response.json()];
  })));
}

export function createRepository(storage, seed) {
  function initial(scenario) {
    const data = structuredClone(seed);
    if (scenario === 'control') {
      data.orders = [];
      data.production = [];
      data.movements = [];
    }
    return data;
  }
  function read(scenario) {
    const stored = storage.getItem(keyFor(scenario));
    return stored ? JSON.parse(stored) : initial(scenario);
  }
  async function write(scenario, commit) {
    const locks = globalThis.window?.navigator.locks;
    return locks ? locks.request(keyFor(scenario), commit) : commit();
  }
  return {
    read,
    reset: scenario => write(scenario, () => storage.removeItem(keyFor(scenario))),
    update: (scenario, mutate) => write(scenario, () => {
      const data = read(scenario);
      const result = mutate(data);
      storage.setItem(keyFor(scenario), JSON.stringify(data));
      return result;
    })
  };
}
