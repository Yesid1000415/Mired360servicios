import { api, key, whatsapp, services, operators, money, referral } from './config.js';

const advisor = referral(new URLSearchParams(location.search).get('asesor') ?? '') || 'general';
const screen = document.getElementById('screen');
const back = document.getElementById('back');
const progress = document.getElementById('progress');
const state = { step: 0, customer: '', phone: '', consent: false };
let catalog;

function create(tag, text, parent = screen) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}

function button(text, action, parent = screen) {
  const item = create('button', text, parent);
  item.type = 'button';
  item.onclick = action;
  return item;
}

function field(form, label, attributes) {
  const input = Object.assign(create('input', '', create('label', label, form)), attributes);
  return input;
}

function next(values) {
  Object.assign(state, values);
  state.step++;
  render(true);
}

function options(items, select) {
  const choices = create('div', '');
  choices.className = 'choices';
  for (const item of items) button(item, () => select(item), choices);
}

function chooseCity(city) {
  if (city !== 'Otro municipio') return next({ city });
  const form = create('form', '');
  const input = field(form, 'Municipio', { required: true, minLength: 2, maxLength: 100 });
  create('button', 'Continuar', form).className = 'primary';
  input.focus();
  form.onsubmit = event => {
    event.preventDefault();
    const value = input.value.trim();
    if (value.length >= 2) next({ city: value });
  };
}

function plans() {
  if (!catalog) create('p', 'Cargando catálogo…');
  else if (catalog.error) create('p', 'El catálogo está temporalmente fuera de servicio.');
  else {
    const filtered = catalog.offers.filter(offer => offer.service === state.service &&
      (offer.operator === state.preference || state.preference === operators.at(-1)));
    create('p', filtered.length
      ? 'El precio, la vigencia y la cobertura se confirman con un asesor.'
      : 'Solicita una cotización para este servicio y municipio.');
    const choices = create('div', '');
    choices.className = 'choices';
    for (const offer of filtered) {
      const price = money.format(offer.price);
      button(offer.operator + ' · ' + offer.plan + ' · ' + price + '/mes', () =>
        next({ operator: offer.operator, plan: offer.plan + ' · ' + price }), choices);
    }
  }
  button('Solicitar asesoría personalizada', () => next({
    operator: state.preference, plan: 'Asesoría personalizada'
  }));
}

function intakeForm() {
  create('p', [state.service, state.city, state.operator, state.plan].join(' · '));
  const form = create('form', '');
  const customer = field(form, 'Nombre', {
    required: true, minLength: 2, maxLength: 120, autocomplete: 'name', value: state.customer
  });
  const phone = field(form, 'Número de contacto', {
    required: true, type: 'tel', maxLength: 25, autocomplete: 'tel', value: state.phone
  });
  const consent = create('label', '', form);
  const check = Object.assign(create('input', '', consent), {
    type: 'checkbox', required: true, checked: state.consent
  });
  consent.append(' Autorizo a MIRED360SERVICIOS a registrar mi nombre y teléfono para atender esta solicitud y contactarme.');
  const privacy = create('a', 'Consultar política de privacidad', create('p', '', form));
  privacy.href = '../privacidad/';
  privacy.target = '_blank';
  privacy.rel = 'noopener';
  const submit = create('button', 'Registrar solicitud', form);
  submit.className = 'primary';
  const result = create('p', '', form);
  result.setAttribute('role', 'status');
  const contact = create('a', 'Continuar por WhatsApp', form);
  contact.className = 'action';
  contact.hidden = true;

  form.oninput = () => {
    Object.assign(state, { customer: customer.value, phone: phone.value, consent: check.checked });
    contact.hidden = true;
    result.textContent = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const name = customer.value.trim();
    const number = phone.value.replace(/[\s+().-]/g, '');
    if (name.length < 2 || !/^\d{10,15}$/.test(number)) {
      result.textContent = 'Escribe un nombre y un teléfono válido de 10 a 15 dígitos.';
      return;
    }
    const url = new URL(whatsapp);
    url.searchParams.set('text', [
      'Hola MIRED360, quiero consultar cobertura.', 'Nombre: ' + name, 'Contacto: ' + number,
      'Municipio: ' + state.city, 'Servicio: ' + state.service, 'Operador: ' + state.operator,
      'Plan: ' + state.plan, 'Referencia: ' + advisor
    ].join('\n'));
    const fields = [customer, phone, check, submit, back];
    fields.forEach(item => item.disabled = true);
    result.textContent = 'Registrando solicitud…';
    try {
      const response = await fetch(api + '/rest/v1/rpc/submit_smart_commerce_request', {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          p_customer: name, p_phone: number, p_city: state.city, p_service: state.service,
          p_operator: state.operator, p_plan: state.plan, p_referral: advisor, p_consent: check.checked
        })
      });
      if (!response.ok) throw new Error('Registro rechazado');
      result.textContent = 'Solicitud recibida. Si deseas hablar con un asesor, continúa por WhatsApp.';
    } catch {
      result.textContent = 'No pudimos confirmar el registro. Puedes reintentar o consultar por WhatsApp.';
    } finally {
      fields.forEach(item => item.disabled = false);
      contact.href = url.href;
      contact.hidden = false;
    }
  };
}

function render(focus = false) {
  screen.replaceChildren();
  progress.value = state.step + 1;
  back.hidden = state.step === 0;
  const headings = [
    '¿Qué servicio necesitas?', '¿En qué municipio?', '¿Qué operador prefieres?',
    'Elige un plan o pide asesoría', 'Solicita una revisión de cobertura'
  ];
  const heading = create('h2', headings[state.step]);
  heading.className = 'prompt';
  heading.tabIndex = -1;
  if (focus) heading.focus();
  if (state.step === 0) options(services, service => next({ service }));
  if (state.step === 1) options(['Madrid', 'Funza', 'Mosquera', 'Facatativá', 'Soacha', 'Otro municipio'], chooseCity);
  if (state.step === 2) options(operators, preference => next({ preference }));
  if (state.step === 3) plans();
  if (state.step === 4) intakeForm();
}

back.onclick = () => { state.step--; render(true); };
render();

fetch(api + '/rest/v1/smart_commerce_catalog?id=eq.1&select=offers', {
  headers: { apikey: key }, signal: AbortSignal.timeout(8000)
}).then(async response => {
  if (!response.ok) throw new Error('Catálogo no disponible');
  const [row] = await response.json();
  if (!Array.isArray(row?.offers)) throw new Error('Catálogo no disponible');
  catalog = row;
}).catch(() => { catalog = { error: true }; })
  .finally(() => { if (state.step === 3) render(); });
