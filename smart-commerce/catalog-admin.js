import { byId, db, element, staffPage } from './staff.js';
import { services, operators } from './config.js';
import { imageUrl, offerDetails } from './offer-details.js';

const form = byId('catalog');
const status = byId('status');
const list = byId('offers');
let offers = [];
let revision;
let submitting = false;

function selectField(label, values, record, property, card) {
  const select = element('select', '', element('label', label, card));
  for (const value of values) select.add(new Option(value, value));
  select.value = record[property];
  select.onchange = () => { record[property] = select.value; };
}

function render() {
  list.replaceChildren();
  for (const record of offers) {
    const card = element('article', '', list);
    selectField('Operador', operators.slice(0, -1), record, 'operator', card);
    selectField('Servicio', services, record, 'service', card);
    const name = Object.assign(element('input', '', element('label', 'Plan', card)), {
      value: record.plan, required: true, maxLength: 150
    });
    name.oninput = () => { record.plan = name.value; };
    const price = Object.assign(element('input', '', element('label', 'Precio mensual en COP', card)), {
      type: 'number', value: record.price, required: true, min: 1, max: 100000000, step: 1
    });
    price.oninput = () => { record.price = Number(price.value); };
    const description = Object.assign(element('textarea', '', element('label', 'Descripción del plan', card)), {
      value: record.description ?? '', placeholder: offerDetails(record).description, maxLength: 500, rows: 3
    });
    description.oninput = () => { record.description = description.value; };
    const image = Object.assign(element('input', '', element('label', 'Enlace HTTPS de la imagen', card)), {
      value: record.image ?? '', type: 'url', maxLength: 1000, placeholder: 'https://…'
    });
    image.oninput = () => { record.image = image.value; };
    const remove = element('button', 'Retirar oferta', card);
    remove.type = 'button';
    remove.onclick = () => { offers = offers.filter(item => item !== record); render(); };
  }
}

byId('add').onclick = () => {
  if (offers.length >= 100) {
    status.textContent = 'El catálogo admite hasta 100 ofertas.';
    return;
  }
  offers.push({ operator: 'Claro', service: services[0], plan: '', price: '' });
  render();
  list.lastElementChild.querySelector('input').focus();
};

form.onsubmit = async event => {
  event.preventDefault();
  if (submitting || revision == null) return;
  const cleaned = offers.map(offer => ({
    ...offer, plan: offer.plan.trim(), description: (offer.description ?? '').trim(), image: (offer.image ?? '').trim()
  }));
  if (cleaned.some(offer => offer.image && (!offer.image.startsWith('https://') || !imageUrl(offer.image)))) {
    status.textContent = 'Usa un enlace HTTPS para cada imagen personalizada.';
    return;
  }
  if (cleaned.some(offer => !offer.plan)) {
    status.textContent = 'Completa el nombre de cada plan.';
    return;
  }
  submitting = true;
  const controls = [...form.elements];
  controls.forEach(control => { control.disabled = true; });
  try {
    const { data, error } = await db.from('smart_commerce_catalog')
      .update({ offers: cleaned, revision: revision + 1 }).eq('id', 1).eq('revision', revision)
      .select('revision').maybeSingle();
    if (error) status.textContent = 'No se pudo publicar el catálogo.';
    else if (!data) status.textContent = 'Otra sesión publicó cambios. Recarga la página antes de volver a editar.';
    else {
      revision = data.revision;
      status.textContent = 'Catálogo publicado.';
    }
  } finally {
    submitting = false;
    controls.forEach(control => { control.disabled = false; });
  }
};

staffPage(async active => {
  revision = null;
  form.hidden = true;
  status.textContent = 'Cargando catálogo…';
  const { data, error } = await db.from('smart_commerce_catalog').select('offers,revision').eq('id', 1).single();
  if (!active()) return;
  if (error) {
    status.textContent = 'No se pudo cargar el catálogo. Recarga la página para reintentar.';
    return;
  }
  offers = data.offers;
  revision = data.revision;
  render();
  form.hidden = false;
  status.textContent = 'Los cambios se aplican al pulsar Publicar catálogo.';
});
