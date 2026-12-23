// Attend SECONDES sans lire l'écran : sur la machine d'essai, chaque lecture bloque l'app, qui n'avance plus.
// Le petit serveur lancé par simulateur.sh répond au bout de 8 secondes.
for (let s = 0; s < Number(SECONDES); s += 8) http.get('http://localhost:8099');
