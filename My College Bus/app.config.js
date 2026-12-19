const fs = require("fs");
const path = require("path");
const base = require("./app.json");

const googleServicesPath =
  process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const resolvedGoogleServices = path.resolve(__dirname, googleServicesPath);

const android = { ...(base.expo.android || {}) };
if (fs.existsSync(resolvedGoogleServices)) {
  android.googleServicesFile = googleServicesPath;
}

module.exports = {
  expo: {
    ...base.expo,
    android,
  },
};
