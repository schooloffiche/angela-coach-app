'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const productionConfigSource = fs.readFileSync(path.join(root, 'docs', 'firebase-config.js'), 'utf8');
const environmentSource = fs.readFileSync(path.join(root, 'docs', 'firebase-environment.js'), 'utf8');
const pageSource = fs.readFileSync(path.join(root, 'docs', 'index.html'), 'utf8');
const serviceWorkerSource = fs.readFileSync(path.join(root, 'docs', 'sw.js'), 'utf8');
const firebaseRc = JSON.parse(fs.readFileSync(path.join(root, '.firebaserc'), 'utf8'));

function loadEnvironment() {
  const context = vm.createContext({});
  vm.runInContext(productionConfigSource, context, { filename: 'firebase-config.js' });
  vm.runInContext(environmentSource, context, { filename: 'firebase-environment.js' });
  return context;
}

function resolve(context, hostname, search = '') {
  context.testHostname = hostname;
  context.testSearch = search;
  return vm.runInContext(
    'resolveFirebaseEnvironment({hostname:testHostname,search:testSearch})',
    context
  );
}

test('production remains the default Firebase project', () => {
  for (const hostname of [
    'health-coach-2ab07.web.app',
    'health-coach-2ab07.firebaseapp.com',
    'coach.example.com',
    'angela-coach-staging.example.com'
  ]) {
    const selected = resolve(loadEnvironment(), hostname);
    assert.equal(selected.name, 'production');
    assert.equal(selected.config.projectId, 'health-coach-2ab07');
  }
});

test('Firebase CLI aliases keep production default and make staging explicit', () => {
  assert.equal(firebaseRc.projects.default, 'health-coach-2ab07');
  assert.equal(firebaseRc.projects.staging, 'angela-coach-staging');
});

test('explicit staging Hosting names select only the staging project', () => {
  for (const hostname of [
    'angela-coach-staging.web.app',
    'angela-coach-staging.firebaseapp.com',
    'angela-coach-staging--review-42.web.app'
  ]) {
    const selected = resolve(loadEnvironment(), hostname);
    assert.equal(selected.name, 'staging');
    assert.equal(selected.config.projectId, 'angela-coach-staging');
    assert.equal(selected.vapidKey, null);
  }
});

test('staging fails closed when its configuration is missing or wrong', () => {
  const missing = loadEnvironment();
  vm.runInContext('stagingFirebaseConfig = undefined', missing);
  assert.throws(
    () => resolve(missing, 'angela-coach-staging.web.app'),
    /must use project angela-coach-staging/
  );

  const wrong = loadEnvironment();
  vm.runInContext('stagingFirebaseConfig.projectId = "health-coach-2ab07"', wrong);
  assert.throws(
    () => resolve(wrong, 'angela-coach-staging.web.app'),
    /must use project angela-coach-staging/
  );
});

test('production cannot silently use the staging project', () => {
  const context = loadEnvironment();
  vm.runInContext('firebaseConfig.projectId = "angela-coach-staging"', context);
  assert.throws(
    () => resolve(context, 'coach.example.com'),
    /must use project health-coach-2ab07/
  );
});

test('loopback emulator mode is isolated from production and staging configs', () => {
  const context = loadEnvironment();
  vm.runInContext('firebaseConfig = undefined; stagingFirebaseConfig = undefined', context);
  const selected = resolve(context, 'localhost', '?emulator=1');
  assert.equal(selected.name, 'emulator');
  assert.equal(selected.config.projectId, 'demo-angela-v2d');
  assert.equal(selected.vapidKey, null);
});

test('emulator marker is rejected outside loopback hosts', () => {
  assert.throws(
    () => resolve(loadEnvironment(), 'angela-coach-staging.web.app', '?emulator=1'),
    /restricted to loopback hosts/
  );
});

test('page and service worker both initialize from the selected environment', () => {
  assert.match(pageSource, /firebase\.initializeApp\(firebaseEnvironment\.config\)/);
  assert.match(pageSource, /firebaseEnvironment\.name === 'staging'/);
  assert.match(pageSource, /badge\.textContent='STAGING'/);
  assert.match(pageSource, /\.\/sw\.js\?emulator=1/);
  assert.doesNotMatch(pageSource, /firebase\.initializeApp\(emulatorMode\s*\?/);

  assert.match(serviceWorkerSource, /resolveFirebaseEnvironment\(/);
  assert.match(serviceWorkerSource, /firebase\.initializeApp\(firebaseEnvironment\.config\)/);
  assert.match(serviceWorkerSource, /firebaseEnvironment\.name !== 'emulator'/);
});
