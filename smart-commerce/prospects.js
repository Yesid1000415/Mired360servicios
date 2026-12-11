import { byId, db, element, staffPage } from './staff.js';

const states = ['Nuevo', 'Contactado', 'Asignado', 'Descartado'];
const limit = 25;
const date = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota'
});
const status = byId('status');
const rows = byId('rows');
const previous = byId('previous');
const next = byId('next');
let page = 0;
let request = 0;
let active;
let advisors;

function render(row) {
  const card = element('article', '', rows);
  element('h2', row.customer, card);
  element('p', [row.city, row.operator, row.service, row.plan].join(' · '), card);
  element('p', 'Referencia: ' + (row.referral || 'general') + ' · ' + date.format(new Date(row.created_at)), card);
  const phone = element('a', row.phone, card);
  phone.href = 'tel:+' + (row.phone.length === 10 ? '57' : '') + row.phone;

  const stage = element('select', '', element('label', 'Estado', card));
  for (const value of states) stage.add(new Option(value, value));
  stage.value = row.status;
  const advisor = element('select', '', element('label', 'Asesor asignado', card));
  advisor.add(new Option('Sin asignar', ''));
  for (const item of advisors ?? []) {
    if (item.active || item.id === row.advisor_id) advisor.add(new Option(item.name, item.id));
  }
  if (row.advisor_id && ![...advisor.options].some(option => option.value === row.advisor_id)) {
    advisor.add(new Option('Asesor asignado', row.advisor_id));
  }
  advisor.value = row.advisor_id ?? '';
  advisor.disabled = !advisors;
  advisor.onchange = () => {
    if (advisor.value) stage.value = 'Asignado';
    else if (stage.value === 'Asignado') stage.value = 'Nuevo';
  };
  const save = element('button', 'Guardar cambios', card);
  const feedback = element('p', '', card);
  feedback.setAttribute('role', 'status');
  save.onclick = async () => {
    if (stage.value === 'Asignado' && !advisor.value) {
      feedback.textContent = 'Selecciona el asesor que atenderá este prospecto.';
      return;
    }
    save.disabled = true;
    const oldAdvisor = row.advisor_id == null
      ? query => query.is('advisor_id', null)
      : query => query.eq('advisor_id', row.advisor_id);
    try {
      const { data, error } = await oldAdvisor(db.from('smart_commerce_requests')
        .update({ status: stage.value, advisor_id: advisor.value || null })
        .eq('id', row.id).eq('status', row.status)).select('status,advisor_id').maybeSingle();
      if (error) feedback.textContent = 'No se pudieron guardar los cambios.';
      else if (!data) feedback.textContent = 'El prospecto cambió en otra sesión. Actualiza la bandeja.';
      else {
        Object.assign(row, data);
        feedback.textContent = 'Cambios guardados.';
      }
    } finally {
      save.disabled = false;
    }
  };
}

async function load() {
  const current = ++request;
  previous.disabled = next.disabled = true;
  rows.replaceChildren();
  status.textContent = 'Cargando prospectos…';
  const { data, count, error } = await db.from('smart_commerce_requests')
    .select('id,customer,phone,city,service,operator,plan,referral,status,advisor_id,created_at', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(page * limit, (page + 1) * limit - 1);
  if (!active() || current !== request) return;
  if (error) {
    status.textContent = 'No se pudieron cargar los prospectos.';
    return;
  }
  if (!data.length && page > 0) {
    page = 0;
    await load();
    return;
  }
  previous.disabled = page === 0;
  next.disabled = (page + 1) * limit >= count;
  status.textContent = (count ? count + ' solicitudes · Página ' + (page + 1) : 'Todavía no hay solicitudes.') +
    (advisors ? '' : ' No se pudo consultar la lista de asesores.');
  for (const row of data) render(row);
}

byId('reload').onclick = () => refresh(active);
previous.onclick = () => { page--; load(); };
next.onclick = () => { page++; load(); };

async function refresh(isActive) {
  active = isActive;
  const current = ++request;
  status.textContent = 'Cargando equipo comercial…';
  rows.replaceChildren();
  previous.disabled = next.disabled = true;
  const { data } = await db.from('advisors').select('id,name,active').order('name');
  if (!active() || current !== request) return;
  advisors = data;
  await load();
}
staffPage(refresh);
