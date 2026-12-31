/** Menu de partage : les apps proposées, leurs logos et leurs liens. Le site et l'app montrent la même feuille. */
import { googleMapsUrl, type Point } from './geo.ts';
import { instagramUrl } from './liens.ts';
import type { Contact } from './partage.ts';
import { tr } from './langue.ts';

/** Ce qui se partage. `message` contient déjà le lien ; `intro` non. */
export type Thing = {
  title: string; intro: string; message: string; url: string;
  /** Lien qui suffit à lire : il s'envoie à quelqu'un, il ne se publie pas. */ secret?: boolean;
  to?: Contact | null; /** Endroit déjà montré à tous, à ouvrir dans une app de cartes. */ spot?: Point;
};

export type Channel = 'whatsapp' | 'instagram' | 'facebook' | 'telegram' | 'sms' | 'mail' | 'gmail';
export type Maps = 'maps' | 'plans';
export const NAMES: Record<Channel | Maps, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', telegram: 'Telegram', sms: 'SMS', mail: tr('E-mail'), gmail: 'Gmail', maps: 'Google Maps', plans: tr('Plans') };

/** Logos de Simple Icons 16.42 (CC0), pleins, sans retouche. Les autres dessins sont à nous, d'un trait. */
export const LOGOS: Partial<Record<Channel | Maps, string>> = {
  whatsapp: 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z',
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  telegram: 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z',
  gmail: 'M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z',
  maps: 'M19.527 4.799c1.212 2.608.937 5.678-.405 8.173-1.101 2.047-2.744 3.74-4.098 5.614-.619.858-1.244 1.75-1.669 2.727-.141.325-.263.658-.383.992-.121.333-.224.673-.34 1.008-.109.314-.236.684-.627.687h-.007c-.466-.001-.579-.53-.695-.887-.284-.874-.581-1.713-1.019-2.525-.51-.944-1.145-1.817-1.79-2.671L19.527 4.799zM8.545 7.705l-3.959 4.707c.724 1.54 1.821 2.863 2.871 4.18.247.31.494.622.737.936l4.984-5.925-.029.01c-1.741.601-3.691-.291-4.392-1.987a3.377 3.377 0 0 1-.209-.716c-.063-.437-.077-.761-.004-1.198l.001-.007zM5.492 3.149l-.003.004c-1.947 2.466-2.281 5.88-1.117 8.77l4.785-5.689-.058-.05-3.607-3.035zM14.661.436l-3.838 4.563a.295.295 0 0 1 .027-.01c1.6-.551 3.403.15 4.22 1.626.176.319.323.683.377 1.045.068.446.085.773.012 1.22l-.003.016 3.836-4.561A8.382 8.382 0 0 0 14.67.439l-.009-.003zM9.466 5.868L14.162.285l-.047-.012A8.31 8.31 0 0 0 11.986 0a8.439 8.439 0 0 0-6.169 2.766l-.016.018 3.665 3.084z',
};
export const DRAWN: Record<'sms' | 'mail' | 'plans' | 'plus' | 'copier', string> = {
  sms: 'M4 4h16v12H11l-5 4v-4H4zM8 8.5h8M8 12h5', mail: 'M3 5h18v14H3zM3 6l9 7 9-7', plans: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7.1a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8',
  plus: 'M12 5v14M5 12h14', copier: 'M9 9h11v12H9zM15 9V3H4v12h5',
};

/** Où la feuille s'ouvre. Une page web ne peut pas savoir quelles apps sont installées ; l'app le demande au téléphone. */
export type Where = 'ordinateur' | 'telephone' | 'app';
export function channels(t: Thing, where: Where, installed: (c: Channel) => boolean = () => true): Channel[] {
  const all: Channel[] = ['whatsapp', 'instagram', 'facebook', 'telegram', 'sms', 'gmail', 'mail'];
  return all.filter((c) => {
    if (c === 'facebook' && t.secret) return false;
    // Le lien de Gmail n'ouvre un message que sur un ordinateur ; dans l'app, il demande l'app Gmail.
    if (c === 'gmail' && where === 'telephone' || c === 'sms' && where === 'ordinateur') return false;
    return c === 'mail' || c === 'sms' || installed(c);
  });
}
/** Adresse à essayer pour savoir si l'app est là. À déclarer aussi dans mobile/app.json et mobile/app.config.js. */
export const SCHEMES: Partial<Record<Channel, string>> = { whatsapp: 'whatsapp://', instagram: 'instagram://', facebook: 'fb://', telegram: 'tg://', gmail: 'googlegmail://' };

/** Le canal qui va avec le contact donné. */
export const channelOf = (c: Contact | null | undefined): Channel | null => (!c ? null : c.kind === 'tel' ? 'sms' : c.kind);

/** Ouvre l'app choisie, message prêt. Instagram ne le permet pas : son lien mène au profil ou à l'app, et le texte est à coller. */
export function channelUrl(c: Channel, t: Thing, where: Where): string {
  const e = encodeURIComponent, to = t.to ?? null, mail = to?.kind === 'mail' ? e(to.value).replace('%40', '@') : '';
  switch (c) {
    // Sans indicatif, WhatsApp ne reconnaît pas le numéro : il laisse alors choisir la personne.
    case 'whatsapp': return `https://wa.me/${to?.kind === 'tel' && to.value.startsWith('+') ? to.value.slice(1) : ''}?text=${e(t.message)}`;
    case 'instagram': return to?.kind === 'instagram' ? instagramUrl(to.value) : t.secret ? 'https://www.instagram.com/direct/inbox/' : 'https://www.instagram.com/';
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${e(t.url)}`;
    case 'telegram': return `https://t.me/share/url?url=${e(t.url)}&text=${e(t.intro)}`;
    case 'sms': return `sms:${to?.kind === 'tel' ? to.value : ''}?&body=${e(t.message)}`;
    case 'mail': return `mailto:${mail}?subject=${e(t.title)}&body=${e(t.message)}`;
    case 'gmail': return where === 'app' ? `googlegmail://co?to=${mail}&subject=${e(t.title)}&body=${e(t.message)}` : `https://mail.google.com/mail/?tf=cm&to=${mail}&su=${e(t.title)}&body=${e(t.message)}`;
  }
}
export const mapsUrl = (m: Maps, p: Point): string => (m === 'maps' ? googleMapsUrl(p) : `https://maps.apple.com/place?coordinate=${p.lat.toFixed(4)},${p.lon.toFixed(4)}&name=${encodeURIComponent(tr('Une bouteille à la mer'))}`);
