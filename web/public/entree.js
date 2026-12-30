// Lu avant d'afficher la page de présentation, pour ne pas la montrer un instant à qui n'en a plus besoin.
// Une personne connectée, ou qui a déjà ouvert la carte, y arrive directement. « Comment ça marche » (?presentation) ouvre toujours cette page.
self.BO_LANGUE = location.pathname.startsWith('/en') ? 'en' : 'fr';
try {
  var known = localStorage.getItem('carte-vue') || localStorage.getItem('session') || localStorage.getItem('membre') === '1';
  if (known && !new URLSearchParams(location.search).has('presentation')) location.replace('/carte');
} catch (e) { /* stockage refusé : la présentation reste */ }
