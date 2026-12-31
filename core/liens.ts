/** Où trouver SeaCapsule, en bas des pages du site et dans les réglages de l'app. Le mail est aussi dans web/public/index.html et server/lib/Page.php. */
export const SITE_NAME = 'seacapsule.app';
export const SITE_URL = `https://${SITE_NAME}`;
/** Adresse d'avant la marque SeaCapsule. L'app installée s'en sert encore, et les liens déjà envoyés doivent toujours s'ouvrir. */
export const OLD_SITE_URL = 'https://bouteilleocean.com';
export const MAIL = 'contact@seacapsule.app';
/** Nom du compte Instagram, sans @. Vide : aucun lien ne se montre, ni sur le site ni dans l'app. */
export const INSTAGRAM: string = 'seacapsule';
export const instagramUrl = (name: string): string => `https://www.instagram.com/${encodeURIComponent(name)}/`;
