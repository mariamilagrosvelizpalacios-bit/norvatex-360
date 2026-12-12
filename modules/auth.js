// NORVATEX 360 V2.0
// Autenticacion y perfiles de usuario

import { supabase } from './supabase.js';

// Obtener perfil del usuario autenticado
export async function getProfile() {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', user.id)
    .single();

  if (error) throw error;

  if (!['admin', 'client'].includes(profile.role)) {
    throw new Error('Rol de usuario no autorizado');
  }

  return {
    id: user.id,
    email: user.email,
    fullName: profile.full_name,
    role: profile.role
  };
}

// Iniciar sesion
export async function signIn(email, password) {
  const { error } =
    await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

  if (error) throw error;

  try {
    const profile = await getProfile();

    if (!profile) {
      throw new Error('Perfil de usuario no disponible');
    }

    return profile;
  } catch (error) {
    await supabase.auth.signOut();
    throw error;
  }
}

// Cerrar sesion
export async function signOut() {
  const { error } = await supabase.auth.signOut();

  if (error) throw error;
}

// Recuperar sesion existente
export async function getSession() {
  const { data, error } =
    await supabase.auth.getSession();

  if (error) throw error;

  return data.session;
}

// Escuchar cambios de autenticacion
export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange(
    (event, session) => {
      setTimeout(() => callback(event, session), 0);
    }
  );

  return data.subscription;
}
