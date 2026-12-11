import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.89.0';
import { api, key } from './config.js';

export const db = createClient(api, key, { auth: { storageKey: 'mired360-smart-commerce-auth' } });
export const byId = id => document.getElementById(id);

export function element(tag, text, parent) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}

export function staffPage(refresh) {
  const login = byId('login');
  const status = byId('status');
  const panel = byId('panel');
  const logout = byId('logout');
  let generation = 0;

  async function load() {
    const current = ++generation;
    panel.hidden = true;
    const { data: { user } } = await db.auth.getUser();
    if (current !== generation) return;
    login.hidden = Boolean(user);
    logout.hidden = !user;
    if (user?.app_metadata?.role !== 'admin') {
      status.textContent = user ? 'Acceso reservado a Dirección Comercial.' : 'Ingresa con tu cuenta de Dirección Comercial.';
      return;
    }
    panel.hidden = false;
    await refresh(() => current === generation);
  }

  login.onsubmit = async event => {
    event.preventDefault();
    const submit = login.querySelector('button');
    submit.disabled = true;
    try {
      const { error } = await db.auth.signInWithPassword({
        email: byId('email').value.trim(), password: byId('password').value
      });
      byId('password').value = '';
      if (error) {
        status.textContent = 'No se pudo iniciar sesión. Revisa tus credenciales.';
        return;
      }
      await load();
    } finally {
      submit.disabled = false;
    }
  };
  logout.onclick = async () => {
    ++generation;
    panel.hidden = true;
    const { error } = await db.auth.signOut();
    await load();
    if (error) status.textContent = 'No se pudo cerrar la sesión. Vuelve a intentarlo.';
  };
  db.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') setTimeout(load, 0);
  });
  load();
}
