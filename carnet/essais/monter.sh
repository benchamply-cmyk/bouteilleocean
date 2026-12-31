#!/bin/sh
# Monte un WordPress jetable sur http://localhost:8090, avec le thème et l'extension du dépôt.
# Compte : cap@essai.test, mot de passe motdepasse-essai. Les e-mails s'écrivent dans /tmp/mails.log du conteneur.
set -e
cd "$(dirname "$0")/.."
./construire.sh > /dev/null
docker rm -fv carnet-web carnet-base > /dev/null 2>&1 || true
docker network create carnet > /dev/null 2>&1 || true
docker run -d --name carnet-base --network carnet -e MARIADB_ROOT_PASSWORD=essai -e MARIADB_DATABASE=wp mariadb:11 > /dev/null
docker run -d --name carnet-web --network carnet -p 8090:8090 -e WORDPRESS_DB_HOST=carnet-base -e WORDPRESS_DB_USER=root -e WORDPRESS_DB_PASSWORD=essai -e WORDPRESS_DB_NAME=wp -e WORDPRESS_DEBUG=1 wordpress:php8.4-apache > /dev/null
outil="${WP_CLI_PHAR:-/tmp/wp-cli.phar}"
[ -f "$outil" ] || curl -fsSL -o "$outil" https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
docker cp -q "$outil" carnet-web:/usr/local/bin/wp
[ ! -f "${WP_FRANCAIS:-}" ] || docker cp -q "$WP_FRANCAIS" carnet-web:/tmp/fr.zip
docker cp -q ../dist-carnet carnet-web:/tmp/carnet
until docker exec carnet-base mariadb -h127.0.0.1 -uroot -pessai -e 'select 1' wp > /dev/null 2>&1 && docker exec carnet-web test -f wp-config.php; do sleep 1; done
docker exec carnet-web bash -c '
set -e
chmod 755 /usr/local/bin/wp
echo "Listen 8090" >> /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:80 *:8090>/" /etc/apache2/sites-enabled/000-default.conf
apache2ctl graceful 2> /dev/null
mkdir -p wp-content/mu-plugins
cat > wp-content/mu-plugins/essai.php <<"X"
<?php
add_filter("pre_wp_mail", function ($n, $a) { file_put_contents("/tmp/mails.log", json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND); return true; }, 10, 2);
add_filter("pre_http_request", fn($r, $a, $u) => str_starts_with($u, "http://localhost:8090") ? $r : new WP_Error("essai", "Pas de réseau pendant les essais"), 10, 3);
error_reporting(E_ALL); ini_set("display_errors", "0"); ini_set("log_errors", "1"); ini_set("error_log", "/tmp/php.log");
X
touch /tmp/mails.log /tmp/php.log; chmod 666 /tmp/mails.log /tmp/php.log
chown -R www-data: wp-content
wp() { runuser -u www-data -- /usr/local/bin/wp "$@"; }
wp core install --url=http://localhost:8090 --title="Carnet d’essai" --admin_user=cap --admin_password=motdepasse-essai --admin_email=cap@essai.test --skip-email
wp theme install /tmp/carnet/carnet.zip --activate
wp plugin install /tmp/carnet/carnet-equipage.zip --activate
[ ! -f /tmp/fr.zip ] || { mkdir -p wp-content/languages; php -r '\''$z = new ZipArchive; $z->open("/tmp/fr.zip"); $z->extractTo("wp-content/languages");'\''; chown -R www-data: wp-content/languages; wp option update WPLANG fr_FR; wp option update date_format "j F Y"; }
' 2>&1 | grep -E 'Success|Error|Fatal'
