/** Où trouver Bouteille Ocean, en bas des pages du site et dans les réglages de l'app. Le mail est aussi dans web/public/index.html et server/lib/Page.php. */
export const SITE_NAME = 'bouteilleocean.com';
export const SITE_URL = `https://${SITE_NAME}`;
export const MAIL = 'contact@bouteilleocean.com';
/** Nom du compte Instagram, sans @. Vide : aucun lien ne se montre, ni sur le site ni dans l'app. */
export const INSTAGRAM: string = 'bouteilleocean';
export const instagramUrl = (name: string): string => `https://www.instagram.com/${encodeURIComponent(name)}/`;
