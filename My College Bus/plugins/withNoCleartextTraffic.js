const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Ensures release/prebuild AndroidManifest.xml explicitly disallows cleartext HTTP traffic.
 */
module.exports = function withNoCleartextTraffic(config) {
  return withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (application) {
      application.$["android:usesCleartextTraffic"] = "false";
    }
    return mod;
  });
};
