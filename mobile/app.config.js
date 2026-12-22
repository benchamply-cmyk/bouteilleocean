// Google Maps sur iPhone si la clé est là, sinon Apple Plans. Une clé de carte est lisible dans toute app publiée : elle doit être limitée à cette app chez Google.
module.exports = ({ config }) => {
  const cle = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS;
  return cle ? { ...config, plugins: [...config.plugins, ['react-native-maps', { iosGoogleMapsApiKey: cle }]] } : config;
};
