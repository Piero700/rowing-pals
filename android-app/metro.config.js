const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const web = path.resolve(__dirname, "../web/src");

// The rules shared with the web apps are read from web/src, and their packages from this app.
config.watchFolders = [...(config.watchFolders ?? []), web];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];

module.exports = config;
