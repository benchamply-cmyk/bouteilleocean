// Lu avant d'afficher la page de présentation, pour ne pas la montrer un instant à qui n'en a plus besoin.
// Qui a quitté la carte depuis moins d'une heure la retrouve, une seule fois par onglet et seulement en venant d'ailleurs. Après, l'accueil revient, connecté ou non.
// Le logo, la flèche retour et « Comment ça marche » (?presentation) ouvrent toujours cette page.
self.BO_LANGUE = location.pathname.startsWith('/en') ? 'en' : 'fr';
try {
  var recent = Date.now() - Number(localStorage.getItem('carte-vue')) < 3600000;
  var inside = sessionStorage.getItem('accueil-vu') || document.referrer.indexOf(location.origin + '/') === 0;
  sessionStorage.setItem('accueil-vu', '1');
  if (recent && !inside && !new URLSearchParams(location.search).has('presentation')) location.replace('/carte');
} catch (e) { /* stockage refusé : la présentation reste */ }
