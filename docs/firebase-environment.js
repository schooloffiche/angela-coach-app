// Firebase environment routing for the plain-JavaScript compat app.
// Production remains the default. Staging is selected only for explicitly
// recognized Firebase Hosting names, and emulator mode is loopback-only.

var stagingFirebaseConfig = {
  apiKey: "AIzaSyB6KtC9T6M5bxvLsuTOxrfBoa8ScHPBJb4",
  authDomain: "angela-coach-staging.firebaseapp.com",
  projectId: "angela-coach-staging",
  storageBucket: "angela-coach-staging.firebasestorage.app",
  messagingSenderId: "786692795975",
  appId: "1:786692795975:web:16a501f9502016324c4b62",
  measurementId: "G-X7MKN7X72H"
};

var emulatorFirebaseConfig = {
  apiKey: "demo-key",
  authDomain: "localhost",
  projectId: "demo-angela-v2d",
  appId: "demo-app"
};

function isStagingFirebaseHostname(hostname) {
  var normalized = String(hostname || "").toLowerCase().replace(/\.$/, "");
  return normalized === "angela-coach-staging.web.app" ||
    normalized === "angela-coach-staging.firebaseapp.com" ||
    /^angela-coach-staging--[a-z0-9-]+\.web\.app$/.test(normalized);
}

function hasEmulatorMarker(search) {
  return /(?:^|[?&])emulator=1(?:&|$)/.test(String(search || ""));
}

function assertFirebaseProject(config, expectedProjectId, environmentName) {
  if (!config || config.projectId !== expectedProjectId) {
    throw new Error(
      "Firebase " + environmentName + " configuration must use project " + expectedProjectId + "."
    );
  }
  return config;
}

function resolveFirebaseEnvironment(options) {
  var hostname = String(options && options.hostname || "").toLowerCase().replace(/\.$/, "");
  var search = String(options && options.search || "");

  if (hasEmulatorMarker(search)) {
    if (hostname !== "localhost" && hostname !== "127.0.0.1") {
      throw new Error("Emulator mode is restricted to loopback hosts.");
    }
    return {
      name: "emulator",
      config: assertFirebaseProject(emulatorFirebaseConfig, "demo-angela-v2d", "emulator"),
      vapidKey: null
    };
  }

  if (isStagingFirebaseHostname(hostname)) {
    return {
      name: "staging",
      config: assertFirebaseProject(stagingFirebaseConfig, "angela-coach-staging", "staging"),
      // A staging-specific Web Push certificate has not been configured.
      // Never reuse the production project's VAPID key in staging.
      vapidKey: null
    };
  }

  return {
    name: "production",
    config: assertFirebaseProject(firebaseConfig, "health-coach-2ab07", "production"),
    vapidKey: typeof VAPID_KEY === "string" ? VAPID_KEY : null
  };
}
