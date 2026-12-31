<?php
// Serveur local : php -S localhost:8080 scripts/serveur.php (après npm run build). Les e-mails sont écrits dans la console.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api') || str_starts_with($path, '/bouteille/') || $path === '/sitemap.xml') {
    putenv('BO_PRIVATE=' . __DIR__ . '/local');
    require __DIR__ . '/../server/public/index.php';
    return true;
}
$file = realpath(__DIR__ . '/../dist' . $path);
if ($path === '/' || $path === '/en/') $file = realpath(__DIR__ . "/../dist{$path}index.html");
if (!$file || !is_file($file) || !str_starts_with($file, realpath(__DIR__ . '/../dist'))) $file = __DIR__ . '/../dist/' . (preg_match('#^/(b|carte|trace|invitation)/.#', (string)$path, $m) ? ['b' => 'partage-lettre', 'carte' => 'partage-carte', 'trace' => 'partage-trace', 'invitation' => 'partage-invitation'][$m[1]] : 'app') . '.html';
if ($path === '/voyage') $file = __DIR__ . '/../dist/partage-voyage.html';
$types = ['js' => 'text/javascript', 'css' => 'text/css', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'webp' => 'image/webp', 'txt' => 'text/plain', 'woff2' => 'font/woff2', 'webmanifest' => 'application/manifest+json'];
header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'text/html') . '; charset=utf-8');
// Même politique de sécurité qu'en ligne, lue dans netlify.toml.
if (preg_match('/Content-Security-Policy = "(.+)"/', (string)file_get_contents(__DIR__ . '/../netlify.toml'), $m)) header('Content-Security-Policy: ' . $m[1]);
readfile($file);
