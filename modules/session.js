
import { buildDashboard } from './adapter-supabase.js';
import { loadRealData } from './repository-supabase.js';

import {
  signIn,
  signOut,
  getSession,
  getProfile,
  onAuthChange
} from './auth.js';

const $ = id => document.getElementById(id);

const loginScreen = $('login-screen');
const loginForm = $('login-form');
const loginEmail = $('login-email');
const loginPassword = $('login-password');
const loginButton = $('login-button');
const loginError = $('login-error');
const loginStatus = $('login-status');
const shell = $('shell');
const content = $('content');
const skipLink = $('skip-link');

let currentProfile = null;
let busy = false;
let generation = 0;

const money = value =>
  new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN'
  }).format(value);

const number = value =>
  new Intl.NumberFormat('es-PE', {
    maximumFractionDigits: 3
  }).format(value);

function element(tag, text, styles = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  Object.assign(node.style, styles);
  return node;
}

function button(text) {
  const node = element('button', text, {
    background: '#087f8c',
    color: '#fff',
    border: 'none',
    padding: '11px 18px',
    borderRadius: '8px',
    cursor: 'pointer'
  });
  node.type = 'button';
  return node;
}

function panel() {
  return element('section', undefined, {
    background: '#fff',
    color: '#163047',
    padding: '22px',
    borderRadius: '14px',
    boxShadow: '0 3px 15px #0000000d',
    marginBottom: '18px'
  });
}

function showError(message) {
  loginError.textContent = message;
  loginError.hidden = false;
}

function clearError() {
  loginError.textContent = '';
  loginError.hidden = true;
}

function setLoading(value) {
  busy = value;
  loginButton.disabled = value;
  loginButton.textContent = value
    ? 'Verificando...'
    : 'Iniciar sesión';
}

function showLogin() {
  generation++;
  currentProfile = null;
  shell.hidden = true;
  skipLink.hidden = true;
  content.replaceChildren();
  loginScreen.hidden = false;
  loginPassword.value = '';
  loginStatus.textContent = 'Ingresa tus credenciales';
  setLoading(false);
}

function metric(label, value) {
  const card = panel();

  card.append(
    element('p', label, {
      color: '#64748b',
      fontSize: '14px'
    }),
    element('h2', value, {
      color: '#123047',
      fontSize: '27px',
      margin: '12px 0 0'
    })
  );

  return card;
}

async function showAuthenticated(profile) {
  const request = ++generation;
  currentProfile = profile;

  loginPassword.value = '';
  loginScreen.hidden = true;
  shell.hidden = false;
  skipLink.hidden = false;
  content.replaceChildren();

  const container = element('section', undefined, {
    padding: '24px',
    maxWidth: '1450px',
    margin: 'auto'
  });

  const header = element('section', undefined, {
    background: '#123047',
    color: '#fff',
    borderRadius: '14px',
    padding: '26px',
    marginBottom: '22px'
  });

  const logout = button('Cerrar sesión');

  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      await signOut();
      showLogin();
    } catch {
      logout.disabled = false;
      alert('No se pudo cerrar la sesión.');
    }
  });

  header.append(
    element('h1', 'NORVATEX 360', {
      color: '#fff',
      fontSize: '32px'
    }),
    element('p', 'Gestión comercial y operativa textil', {
      color: '#b8e0e5',
      marginBottom: '12px'
    }),
    element('p', 'Bienvenido, ' +
      (profile.fullName || profile.email)),
    element('p', 'Perfil: ' +
      (profile.role === 'admin'
        ? 'Administrador'
        : 'Cliente'), {
      marginBottom: '14px'
    }),
    logout
  );

  const body = element('div', 'Cargando indicadores...');

  container.append(header, body);
  content.append(container);

  try {
    const data = await loadRealData();

    if (request !== generation ||
        currentProfile?.id !== profile.id) return;

    const dashboard = buildDashboard(data);

    body.replaceChildren();

    const grid = element('div', undefined, {
      display: 'grid',
      gridTemplateColumns:
        'repeat(auto-fit,minmax(210px,1fr))',
      gap: '14px'
    });

    grid.append(
      metric('Pedidos registrados',
        number(dashboard.totalOrders)),
      metric('Importe de pedidos',
        money(dashboard.totalAmount)),
      metric('Pagos verificados',
        money(dashboard.verifiedAmount)),
      metric('Saldo por cobrar',
        money(dashboard.outstandingBalance)),
      metric('Metros solicitados',
        number(dashboard.totalMeters)),
      metric('Porcentaje cobrado',
        dashboard.paymentPercentage.toFixed(2) + '%')
    );

    if (data.isAdmin) {
      grid.append(
        metric('Clientes registrados',
          number(dashboard.totalCustomers)),
        metric('Inventario disponible valorizado',
          money(dashboard.inventoryValue))
      );
    }

    body.append(grid);

    const states = panel();

    states.append(
      element('h2', 'Estado de pedidos', {
        marginBottom: '16px'
      })
    );

    for (const [name, count] of
         Object.entries(dashboard.counts)) {

      const row = element('div', undefined, {
        marginBottom: '12px'
      });

      const track = element('div', undefined, {
        height: '9px',
        background: '#e2e8f0',
        borderRadius: '8px',
        overflow: 'hidden',
        marginTop: '5px'
      });

      const width = dashboard.totalOrders
        ? count / dashboard.totalOrders * 100
        : 0;

      track.append(
        element('div', undefined, {
          width: width + '%',
          height: '100%',
          background: '#087f8c'
        })
      );

      row.append(
        element('p', name + ': ' + count),
        track
      );

      states.append(row);
    }

    body.append(states);

    if (data.isAdmin) {
      const inventory = panel();

      inventory.append(
        element('h2', 'Disponibilidad de materia prima', {
          marginBottom: '16px'
        })
      );

      const table = element('table', undefined, {
        width: '100%',
        borderCollapse: 'collapse'
      });

      const head = element('thead');
      const headRow = element('tr');

      for (const label of [
        'Insumo', 'Físico', 'Reservado', 'Disponible'
      ]) {
        headRow.append(
          element('th', label, {
            padding: '10px',
            textAlign: 'left',
            background: '#123047',
            color: '#fff'
          })
        );
      }

      head.append(headRow);
      table.append(head);

      const tbody = element('tbody');

      for (const item of dashboard.inventory) {
        const tr = element('tr');

        for (const value of [
          item.name,
          number(item.physical) + ' ' + item.unit,
          number(item.reserved) + ' ' + item.unit,
          number(item.available) + ' ' + item.unit
        ]) {
          tr.append(
            element('td', value, {
              padding: '10px',
              borderBottom: '1px solid #e2e8f0'
            })
          );
        }

        tbody.append(tr);
      }

      table.append(tbody);

      const wrapper = element('div', undefined, {
        overflowX: 'auto'
      });

      wrapper.append(table);
      inventory.append(wrapper);
      body.append(inventory);

      const agent = panel();
      agent.id = 'norva-ai';

      agent.append(
        element('h2', 'NorvaAI', {
          color: '#087f8c',
          fontSize: '26px'
        }),
        element('p',
          'Asistente inteligente para la gestión empresarial.', {
          margin: '10px 0'
        }),
        element('p',
          'Integración del modelo de inteligencia artificial pendiente.', {
          color: '#64748b'
        })
      );

      body.append(agent);
    }

    const refresh = button('Actualizar indicadores');

    refresh.addEventListener('click', () => {
      showAuthenticated(profile);
    });

    body.append(
      refresh,
      element('p',
        'Fuente: Supabase | Prototipo académico DEMODAY', {
        color: '#64748b',
        fontSize: '12px',
        marginTop: '20px'
      })
    );

  } catch (error) {
    if (request !== generation) return;

    body.textContent =
      'No se pudo cargar el panel. Intenta actualizar la página.';

    console.error('Dashboard:', error.message);
  }
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (busy) return;

  clearError();
  setLoading(true);

  try {
    const profile = await signIn(
      loginEmail.value,
      loginPassword.value
    );

    await showAuthenticated(profile);

  } catch {
    showLogin();
    showError(
      'No se pudo iniciar sesión. Verifica tus credenciales.'
    );
  } finally {
    setLoading(false);
  }
});

async function initializeSession() {
  setLoading(true);
  clearError();

  try {
    const session = await getSession();

    if (!session) {
      showLogin();
      return;
    }

    const profile = await getProfile();

    if (!profile) {
      await signOut();
      showLogin();
      return;
    }

    await showAuthenticated(profile);

  } catch {
    showLogin();
    showError('No se pudo validar la sesión.');
  } finally {
    setLoading(false);
  }
}

onAuthChange((event, session) => {
  if (event === 'SIGNED_OUT' || !session) {
    showLogin();
  }
});

initializeSession();

