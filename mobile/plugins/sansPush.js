/** L'app n'affiche que des notifications créées par le téléphone lui-même : le droit « Push », ajouté par expo-notifications, est retiré.
 * À placer avant expo-notifications : la dernière extension de la liste agit la première. */
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) => withEntitlementsPlist(config, (c) => { delete c.modResults['aps-environment']; return c; });
