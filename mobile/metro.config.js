const { getDefaultConfig } = require('expo/metro-config');
const { resolve } = require('node:path');

const config = getDefaultConfig(__dirname);
// Les calculs (core/) et la carte des pays sont partagés avec le site.
config.watchFolders = [...config.watchFolders, resolve(__dirname, '../core'), resolve(__dirname, '../web/public')];
config.resolver.nodeModulesPaths = [resolve(__dirname, 'node_modules')];
config.resolver.assetExts.push('txt', 'bin', 'woff2');
module.exports = config;
