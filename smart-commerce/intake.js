import { api, key, whatsapp, services, operators, money, referral } from './config.js';
import { offerDetails } from './offer-details.js';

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

function cityForm() {
  create('p', [state.operator, state.plan].join(' · '));
  const form = create('form', '');
  const input = field(form, 'Municipio de instalación', {
    required: true, minLength: 2, maxLength: 100, value: state.city ?? ''
  });
  input.setAttribute('list', 'municipios');
  const cities = create('datalist', '', form);
  cities.id = 'municipios';
  for (const city of ['Madrid', 'Funza', 'Mosquera', 'Facatativá', 'Soacha']) {
    create('option', '', cities).value = city;
  }
  create('button', 'Continuar', form).className = 'primary';
  form.onsubmit = event => {
    event.preventDefault();
    if (input.value.trim().length >= 2) next({ city: input.value.trim() });
  };
}

function offerCard(offer, grid) {
  const details = offerDetails(offer);
  const card = create('article', '', grid);
  card.className = 'plan-card';
  const photo = create('img', '', card);
  photo.alt = '';
  photo.loading = 'lazy';
  photo.onerror = () => {
    photo.onerror = null;
    photo.src = details.fallbackImage;
  };
  photo.src = details.image;
  const body = create('div', '', card);
  body.className = 'plan-body';
  create('p', offer.operator + ' · ' + offer.service, body).className = 'plan-service';
  create('h3', offer.plan, body);
  create('p', details.description, body);
  const price = money.format(offer.price);
  create('p', price + ' al mes', body).className = 'plan-price';
  const choose = button('Consultar cobertura', () => next({
    service: offer.service, operator: offer.operator, plan: offer.plan + ' · ' + price
  }), body);
  choose.className = 'primary';
  choose.setAttribute('aria-label', 'Consultar cobertura: ' + offer.operator + ' ' + offer.plan);
}

function selectFilter(label, first, items, parent) {
  const filter = create('select', '', create('label', label, parent));
  filter.add(new Option(first, ''));
  for (const item of items) filter.add(new Option(item, item));
  return filter;
}

let serviceFilter = '';
let operatorFilter = '';

function plans() {
  create('p', 'Consulta los planes y confirma el precio, la vigencia y la cobertura con un asesor.');
  const filters = create('div', '', screen);
  filters.className = 'plan-filters';
  const service = selectFilter('Servicio', 'Todos los servicios', services, filters);
  const operator = selectFilter('Operador', 'Todos los operadores', operators.slice(0, -1), filters);
  service.value = serviceFilter;
  operator.value = operatorFilter;
  const feedback = create('p', '', screen);
  feedback.setAttribute('role', 'status');
  const grid = create('div', '', screen);
  grid.className = 'plan-grid';
  function displayOffers() {
    serviceFilter = service.value;
    operatorFilter = operator.value;
    grid.replaceChildren();
    if (!catalog) {
      feedback.textContent = 'Cargando catálogo…';
      return;
    }
    if (catalog.error) {
      feedback.textContent = 'El catálogo no está disponible en este momento. Puedes solicitar asesoría.';
      return;
    }
    const filtered = catalog.offers.filter(offer => (!serviceFilter || offer.service === serviceFilter) &&
      (!operatorFilter || offer.operator === operatorFilter));
    feedback.textContent = filtered.length ? '' : 'No hay planes publicados para esta selección.';
    for (const offer of filtered) offerCard(offer, grid);
  }
  service.onchange = operator.onchange = displayOffers;
  displayOffers();
  button('Solicitar asesoría personalizada', () => {
    if (service.value) return next({
      service: service.value, operator: operator.value || operators.at(-1), plan: 'Asesoría personalizada'
    });
    screen.replaceChildren();
    create('h2', '¿Qué servicio necesitas?');
    options(services, choice => next({
      service: choice, operator: operatorFilter || operators.at(-1), plan: 'Asesoría personalizada'
    }));
    button('Volver al catálogo', () => render(true));
    screen.querySelector('button').focus();
  });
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
  progress.hidden = state.step === 0;
  back.hidden = state.step === 0;
  const headings = ['Planes disponibles', '¿En qué municipio necesitas el servicio?', 'Solicita una revisión de cobertura'];
  const heading = create('h2', headings[state.step]);
  heading.className = 'prompt';
  heading.tabIndex = -1;
  if (focus) heading.focus();
  if (state.step === 0) plans();
  if (state.step === 1) cityForm();
  if (state.step === 2) intakeForm();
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
  .finally(() => { if (state.step === 0 && screen.querySelector('.plan-grid')) render(); });
