const illustration = './internet-hogar.webp';

const descriptions = new Map([
  ['Claro|250 Megas', 'Internet de 250 megas para navegar, estudiar, trabajar y ver tus series desde casa.'],
  ['Claro|500 Megas + entretenimiento', 'Internet de 500 megas para conectar varios dispositivos, con entretenimiento. Consulta las aplicaciones incluidas.'],
  ['Claro|910 Megas + entretenimiento', 'Internet de 910 megas para hogares con varios dispositivos y uso simultáneo, con entretenimiento. Consulta las aplicaciones incluidas.'],
  ['ETB|500 Megas', 'Internet de 500 megas para teletrabajo, videollamadas y streaming en varios dispositivos.'],
  ['ETB|910 Megas', 'Internet de 910 megas para hogares donde varias personas hacen streaming, juegan o trabajan al mismo tiempo.']
]);

export function imageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, import.meta.url);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function offerDetails(offer) {
  const flyer = offer.operator === 'Claro' && offer.plan === '250 Megas' && offer.price === 59900;
  return {
    description: typeof offer.description === 'string' && offer.description.trim()
      ? offer.description
      : descriptions.get(offer.operator + '|' + offer.plan) || offer.service + ' con ' + offer.operator +
        '. Consulta las condiciones y la cobertura para tu dirección.',
    image: imageUrl(offer.image) || (flyer ? './oferta-claro-250.webp' : illustration),
    fallbackImage: illustration
  };
}
