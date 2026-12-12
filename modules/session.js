import { buildDashboard } from './adapter-supabase.js';
import { loadRealData } from './repository-supabase.js';
// NORVATEX 360 V2.0
// Control de sesion y autenticacion

import {
  signIn,
  signOut,
  getSession,
  getProfile,
  onAuthChange
} from './auth.js';

const loginScreen = document.getElementById('login-screen');
const loginForm = document.getElementById('login-form');
const loginEmail = document.getElementById('login-email');
const loginPassword = document.getElementById('login-password');
const loginButton = document.getElementById('login-button');
const loginError = document.getElementById('login-error');
const loginStatus = document.getElementById('login-status');
const shell = document.getElementById('shell');
const content = document.getElementById('content');
const skipLink = document.getElementById('skip-link');

let currentProfile = null;
let busy = false;

function showError(message) {
  loginError.textContent = message;
  loginError.hidden = false;
}

function clearError() {
  loginError.textContent = '';
  loginError.hidden = true;
}

function setLoading(loading) {
  busy = loading;
  loginButton.disabled = loading;

  loginButton.textContent = loading
    ? 'Verificando...'
    : 'Iniciar sesión';
}

function showLogin() {
  currentProfile = null;

  shell.hidden = true;
  skipLink.hidden = true;
  content.replaceChildren();

  loginScreen.hidden = false;
  loginPassword.value = '';
  loginStatus.textContent = 'Ingresa tus credenciales';

  setLoading(false);
}

function showAuthenticated(profile) {
  currentProfile = profile;

  loginPassword.value = '';
  loginScreen.hidden = true;
  shell.hidden = false;
  skipLink.hidden = false;

  content.replaceChildren();

  const container = document.createElement('section');
  container.style.padding = '32px';

  const title = document.createElement('h1');
  title.textContent = 'NORVATEX 360 V2.0';

  const welcome = document.createElement('p');
  welcome.textContent =
    'Bienvenido, ' + (profile.fullName || profile.email);

  const role = document.createElement('p');
  role.textContent =
    'Perfil: ' +
    (profile.role === 'admin'
      ? 'Administrador'
      : 'Cliente');

  const status = document.createElement('p');
  status.textContent =
    'Autenticación con Supabase exitosa.';

  const notice = document.createElement('p');
  notice.textContent =
    'La integración del panel de gestión está en proceso.';

  const logoutButton = document.createElement('button');
  logoutButton.type = 'button';
  logoutButton.textContent = 'Cerrar sesión';

  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;

    try {
      await signOut();
      showLogin();
    } catch (error) {
      status.textContent =
        'No se pudo cerrar la sesión. Intenta nuevamente.';
      logoutButton.disabled = false;
    }
  });

  container.append(
    title,
    welcome,
    role,
    status,
    notice,
    logoutButton
  );

  content.appendChild(container);
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (busy) return;

  clearError();
  setLoading(true);

  loginStatus.textContent = 'Validando credenciales...';

  try {
    const profile = await signIn(
      loginEmail.value,
      loginPassword.value
    );

    showAuthenticated(profile);

  } catch (error) {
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

    showAuthenticated(profile);

  } catch (error) {
    showLogin();

    showError(
      'No se pudo validar la sesión. Intenta nuevamente.'
    );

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
window.testSupabase = async function () {
  try {
    const data = await loadRealData();

    console.table({
      perfil: data.profile.role,
      clientes: data.customers.length,
      productos: data.products.length,
      pedidos: data.orders.length,
      detallePedidos: data.orderItems.length,
      inventario: data.inventory.length,
      requerimientos: data.requirements.length,
      reservas: data.reservations.length,
      pagos: data.payments.length
    });

    console.log('LECTURA SUPABASE EXITOSA');

  } catch (error) {
    console.error('ERROR SUPABASE:', error.message);
  }
};

window.testDashboard = async function () {
  try {
    const data = await loadRealData();
    const dashboard = buildDashboard(data);

    console.table({
      perfil: data.profile.role,
      clientes: dashboard.totalCustomers,
      productos: dashboard.totalProducts,
      pedidos: dashboard.totalOrders,
      pedidosEntregados: dashboard.deliveredOrders,
      importeTotal: dashboard.totalAmount,
      pagosVerificados: dashboard.verifiedAmount,
      saldoPendiente: dashboard.outstandingBalance,
      porcentajeCobrado:
        dashboard.paymentPercentage.toFixed(2) + '%',
      rollos: dashboard.totalRolls,
      metros: dashboard.totalMeters
    });

    console.table(dashboard.counts);

    if (data.isAdmin) {
      console.table(dashboard.inventory);

      console.table({
        inventarioFisico: dashboard.physicalInventoryValue,
        inventarioDisponible: dashboard.inventoryValue,
        inventarioReservado:
          dashboard.physicalInventoryValue -
          dashboard.inventoryValue
      });
    }

    console.log('DASHBOARD SUPABASE EXITOSO');

  } catch (error) {
    console.error('ERROR DASHBOARD:', error.message);
  }
};
