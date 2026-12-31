(function () {
  'use strict';
  var C = window.CARNET, form = document.getElementById('carnet-ecrire');
  if (!C || !form) return;
  var $ = function (s) { return form.querySelector(s); };
  var liste = $('[data-liste]'), etat = $('[data-etat]'), publier = $('[data-publier]'), brouillon = $('[data-brouillon]');
  var CLE = 'carnet-texte-' + C.qui, CHAMPS = ['titre', 'texte', 'note', 'lieu', 'date'];
  var fichiers = [], position = null, enCours = false, envoi = false;

  function uuid() {
    var o = crypto.getRandomValues(new Uint8Array(16)), h = Array.from(o, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  var cleTexte = uuid();
  function dire(t, grave) { etat.textContent = t; etat.classList.toggle('est-erreur', !!grave); }
  function attendre(ms) {
    return new Promise(function (ok) {
      var t = setTimeout(fin, ms);
      function fin() { clearTimeout(t); window.removeEventListener('online', fin); ok(); }
      window.addEventListener('online', fin);
    });
  }

  /* ---- Brouillon gardé sur l'appareil (texte seulement) ---- */
  function garder() {
    var d = { visible: form.visible.value, position: position, cle: cleTexte };
    CHAMPS.forEach(function (c) { d[c] = form[c].value; });
    try { localStorage.setItem(CLE, JSON.stringify(d)); } catch (e) { /* navigation privée */ }
  }
  function reprendre() {
    try {
      var d = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (!d) return;
      CHAMPS.forEach(function (c) { if (d[c]) form[c].value = d[c]; });
      form.visible.value = d.visible === 'public' ? 'public' : 'equipage';
      if (d.cle) cleTexte = d.cle;
      position = d.position || null;
      if (d.titre || d.texte) dire('Votre texte commencé est revenu. Les fichiers sont à ajouter de nouveau.');
    } catch (e) { /* rien à reprendre */ }
  }
  function reglages() {
    var pub = form.visible.value === 'public';
    $('[data-si-public]').hidden = !pub;
    publier.textContent = pub ? 'Publier pour tout le monde' : "Publier pour l'équipage";
    form.classList.toggle('est-public', pub);
    $('[data-coords]').textContent = position ? position.lat.toFixed(4) + ', ' + position.lon.toFixed(4) : '';
    $('[data-position]').textContent = position ? 'Retirer ma position' : 'Ajouter ma position';
  }

  /* ---- Demandes au serveur, reprises quand le réseau revient ---- */
  async function demander(url, options, surAttente) {
    for (var essai = 0, jeton = false; ; essai++) {
      var r = null, corps = null;
      try {
        r = await fetch(url, Object.assign({}, options, { credentials: 'same-origin', headers: Object.assign({ 'X-WP-Nonce': C.jeton }, options.headers) }));
        corps = await r.json();
      } catch (e) { if (r && r.ok) corps = null; }
      if (r && r.ok && corps) return corps;
      if (r && corps && corps.code === 'rest_cookie_invalid_nonce' && !jeton) {
        jeton = true;
        try { var n = await (await fetch(C.renouveler, { credentials: 'same-origin' })).text(); if (/^[a-f0-9]{10}$/.test(n)) C.jeton = n; } catch (e) { jeton = false; }
        continue;
      }
      if (r && r.status === 401 || corps && corps.code === 'rest_cookie_invalid_nonce') throw new Error('Vous êtes déconnecté. Reconnectez-vous dans un autre onglet, puis réessayez ici.');
      if (r && r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 409 && r.status !== 429) throw new Error((corps && corps.message) || 'Demande refusée (' + r.status + ').');
      if (r && r.status === 507) throw new Error(corps.message);
      if (r && essai >= 6) throw new Error((corps && corps.message) || 'Le serveur ne répond pas. Réessayez plus tard.');
      if (surAttente) surAttente();
      await attendre(Math.min(30000, 1000 * Math.pow(2, essai)));
    }
  }

  /* ---- Fichiers ---- */
  function sorte(t) { return (t.split('/')[0] || 'fichier'); }
  function ajouter(blob, nom, voix) {
    var f = { cle: uuid(), blob: blob, nom: nom, sorte: voix ? 'voix' : sorte(blob.type), id: 0, fait: 0, erreur: '' };
    var li = f.li = document.createElement('li');
    var url = URL.createObjectURL(blob), vue;
    if (f.sorte === 'image') { vue = document.createElement('img'); vue.alt = ''; vue.src = url; }
    else if (f.sorte === 'voix' || f.sorte === 'audio') { vue = document.createElement('audio'); vue.controls = true; vue.src = url; }
    else { vue = document.createElement('span'); vue.className = 'ce-vignette'; vue.textContent = f.sorte === 'video' ? 'Vidéo' : 'Fichier'; }
    var corps = document.createElement('div');
    corps.innerHTML = '<p class="ce-nom"></p><progress max="1" value="0"></progress><p class="ce-info" role="status"></p>' +
      '<input type="text" maxlength="200" placeholder="Légende" aria-label="Légende"><label class="ce-interne"><input type="checkbox"> Équipage seulement</label>' +
      '<p class="ce-actions"><button type="button" data-reessayer hidden>Réessayer</button> <button type="button" data-retirer>Retirer</button></p>';
    corps.querySelector('.ce-nom').textContent = voix ? 'Message vocal' : nom;
    corps.querySelector('[data-retirer]').onclick = function () { f.retire = true; fichiers.splice(fichiers.indexOf(f), 1); URL.revokeObjectURL(url); li.remove(); suivre(); };
    corps.querySelector('[data-reessayer]').onclick = function () { f.erreur = ''; montrer(f); avancer(); };
    li.append(vue, corps);
    liste.append(li);
    fichiers.push(f);
    if (blob.size > C.max) f.erreur = 'Ce fichier dépasse 2 Go.';
    else if (!blob.size) f.erreur = 'Ce fichier est vide.';
    montrer(f);
    avancer();
  }
  function montrer(f, note) {
    var p = f.li.querySelector('progress'), i = f.li.querySelector('.ce-info');
    p.value = f.fait; p.hidden = !!f.id || !!f.erreur;
    f.li.querySelector('[data-reessayer]').hidden = !f.erreur || f.blob.size > C.max || !f.blob.size;
    i.classList.toggle('est-erreur', !!f.erreur);
    i.textContent = f.erreur || note || (f.id ? (f.trace ? "Reçu. La position qu'il contient n'a pas pu être effacée : ce fichier restera réservé à l'équipage." : 'Reçu.') : f.fait ? Math.round(f.fait * 100) + ' %' : 'En attente');
  }
  function suivre() {
    var reste = fichiers.filter(function (f) { return !f.id && !f.erreur; }).length;
    if (!envoi) dire(reste ? 'Envoi des fichiers : encore ' + reste + '.' : '');
  }
  async function televerser(f) {
    while (!f.id && !f.retire) {
      var debut = f.recu || 0, bout = f.blob.slice(debut, debut + C.morceau);
      var q = new URLSearchParams({ cle: f.cle, nom: f.nom, debut: debut, total: f.blob.size });
      var u = new URL(C.api + 'morceau'); q.forEach(function (v, k) { u.searchParams.set(k, v); });
      var r = await demander(u, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await bout.arrayBuffer() },
        function () { montrer(f, "Pas de réseau. L'envoi reprendra tout seul."); });
      if (r.id) { f.id = r.id; f.trace = r.trace_gps; f.fait = 1; }
      else { f.recu = r.recu; f.fait = r.recu / f.blob.size; }
      montrer(f);
    }
  }
  async function avancer() {
    if (enCours) return;
    enCours = true;
    for (var f; (f = fichiers.find(function (x) { return !x.id && !x.erreur; }));) {
      suivre();
      try { await televerser(f); } catch (e) { f.erreur = e.message; montrer(f); }
    }
    enCours = false;
    suivre();
  }
  form.querySelectorAll('[data-fichiers]').forEach(function (e) {
    e.addEventListener('change', function () { Array.from(e.files).forEach(function (x) { ajouter(x, x.name); }); e.value = ''; });
  });

  /* ---- Voix ---- */
  var voix = $('[data-voix]'), micro = null;
  if (!navigator.mediaDevices || !window.MediaRecorder) voix.hidden = true;
  voix.addEventListener('click', async function () {
    if (micro) { micro.stop(); return; }
    var flux;
    voix.disabled = true;
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { dire("Le micro n'est pas autorisé pour ce site. Vérifiez les réglages du navigateur.", true); return; }
    finally { voix.disabled = false; }
    var mp4 = MediaRecorder.isTypeSupported('audio/mp4'), bouts = [], depart = Date.now();
    micro = new MediaRecorder(flux, { mimeType: mp4 ? 'audio/mp4' : 'audio/webm' });
    var h = setInterval(function () { var s = Math.floor((Date.now() - depart) / 1000); voix.textContent = 'Arrêter (' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ')'; }, 250);
    micro.ondataavailable = function (e) { if (e.data.size) bouts.push(e.data); };
    micro.onstop = function () {
      clearInterval(h);
      flux.getTracks().forEach(function (t) { t.stop(); });
      micro = null; voix.textContent = 'Enregistrer ma voix'; voix.setAttribute('aria-pressed', 'false');
      var d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(function (x) { return String(x).padStart(2, '0'); }).join('-');
      ajouter(new Blob(bouts, { type: mp4 ? 'audio/mp4' : 'audio/webm' }), 'voix-' + date + (mp4 ? '.mp4' : '.webm'), true);
    };
    micro.start(1000);
    voix.setAttribute('aria-pressed', 'true');
  });

  /* ---- Position ---- */
  $('[data-position]').addEventListener('click', function () {
    if (position) { position = null; reglages(); garder(); return; }
    var c = $('[data-coords]');
    if (!navigator.geolocation) { c.textContent = 'Position indisponible sur cet appareil.'; return; }
    c.textContent = 'Recherche…';
    navigator.geolocation.getCurrentPosition(function (p) { position = { lat: p.coords.latitude, lon: p.coords.longitude }; reglages(); garder(); },
      function () { c.textContent = "Position introuvable. Vérifiez l'autorisation, puis réessayez."; }, { enableHighAccuracy: true, timeout: 30000 });
  });

  /* ---- Envoi du texte ---- */
  async function envoyer(enBrouillon) {
    if (envoi) return;
    if (micro) { dire("Arrêtez d'abord l'enregistrement.", true); return; }
    if (fichiers.some(function (f) { return f.erreur; })) { dire("Un fichier n'est pas passé. Réessayez ou retirez-le.", true); return; }
    if (!form.titre.value.trim() && !form.texte.value.trim() && !form.note.value.trim() && !fichiers.length) { dire('Écrivez quelques mots ou ajoutez un fichier.', true); form.titre.focus(); return; }
    if (form.visible.value === 'public' && !enBrouillon && !confirm('Publier pour tout le monde ? Le texte sera visible sur le site public.')) return;
    envoi = true; publier.disabled = brouillon.disabled = true;
    try {
      dire('Envoi en cours. Gardez cette page ouverte.');
      while (fichiers.some(function (f) { return !f.id && !f.erreur; })) await new Promise(function (ok) { setTimeout(ok, 300); });
      if (fichiers.some(function (f) { return f.erreur; })) throw new Error("Un fichier n'est pas passé. Réessayez ou retirez-le.");
      var d = { cle: cleTexte, brouillon: enBrouillon, visible: form.visible.value, rubrique: Number(form.rubrique.value), lat: position && position.lat, lon: position && position.lon,
        fichiers: fichiers.map(function (f) { return { id: f.id, sorte: f.sorte, legende: f.li.querySelector('input[type=text]').value, interne: f.li.querySelector('.ce-interne input').checked }; }) };
      CHAMPS.forEach(function (c) { d[c] = form[c].value; });
      var r = await demander(C.api + 'texte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }, function () { dire("Pas de réseau. L'envoi reprendra tout seul, gardez cette page ouverte."); });
      try { localStorage.removeItem(CLE); } catch (e) { /* rien */ }
      fichiers = [];
      form.reset();
      location.href = r.lien;
    } catch (e) { dire(e.message, true); envoi = false; publier.disabled = brouillon.disabled = false; }
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); envoyer(false); });
  brouillon.addEventListener('click', function () { envoyer(true); });
  form.addEventListener('input', garder);
  form.addEventListener('change', function () { reglages(); garder(); });
  window.addEventListener('beforeunload', function (e) { if (fichiers.length || micro) e.preventDefault(); });

  reprendre();
  reglages();
})();
