export const api = 'https://keknzvkfdjjqzijayubw.supabase.co';
export const key = 'sb_publishable_yUxAzTHRbMVeMrSbyd1xGA_df-11CEh';
export const whatsapp = 'https://wa.me/573237299012';
export const services = ['Internet hogar', 'Internet + televisión', 'Internet empresarial'];
export const operators = ['Claro', 'ETB', 'Movistar', 'Tigo', 'Recomiéndame un operador'];
export const money = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0
});
export function referral(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
