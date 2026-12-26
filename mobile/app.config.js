const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

// Google Maps sur iPhone si la clé est là, sinon Apple Plans. Une clé de carte est lisible dans toute app publiée : elle doit être limitée à cette app chez Google.
// Sur Android, il n'y a que Google Maps, et l'app s'arrête s'il n'y a aucune clé : sans vraie clé, elle en reçoit une fausse et la carte reste vide.
module.exports = ({ config }) => {
  // Un retour à la ligne collé avec la clé suffit pour que Google la refuse.
  const cle = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS?.trim();
  const plugins = [...config.plugins];
  if (cle) plugins.push(['react-native-maps', { iosGoogleMapsApiKey: cle }]);
  // Essais avec un serveur local, sans HTTPS : Android le refuse sinon. Jamais dans l'app publiée.
  if (process.env.EXPO_PUBLIC_SITE?.startsWith('http://')) plugins.push((c) => withAndroidManifest(c, (m) => { m.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true'; return m; }));
  // Allègement du code désactivé : il retire une classe des tâches de fond (androidx.work), et l'app s'arrête dès l'ouverture.
  plugins.push((c) => withGradleProperties(c, (m) => {
    const key = 'android.enableMinifyInReleaseBuilds';
    m.modResults = [...m.modResults.filter((p) => p.key !== key), { type: 'property', key, value: 'false' }];
    return m;
  }));
  // Google Play refuse deux envois du même numéro : la construction donne le sien.
  const versionCode = Number(process.env.VERSION_ANDROID) || 1;
  return { ...config, plugins, android: { ...config.android, versionCode, config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID?.trim() || 'sans-cle' } } } };
};
