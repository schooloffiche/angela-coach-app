'use strict';

const Model = require('../docs/js/v2/model');
const Rules = require('../docs/js/v2/habit-rules');
const Shared = require('../shared/v2/engine');
const WeeklyCoach = require('../shared/v2/weekly-coach');
const Auth = require('../functions/node_modules/firebase-tools/lib/auth');
const { Client } = require('../functions/node_modules/firebase-tools/lib/apiv2');
const { firestoreOrigin } = require('../functions/node_modules/firebase-tools/lib/api');
const { convertInputToValue, firestoreDocumentToJson } = require('../functions/node_modules/firebase-tools/lib/mcp/tools/firestore/converter');

const AUTHORIZED_PROJECT = 'angela-coach-staging';
const AUTHORIZED_UID = 'uD0rC5MC6pdOqk2tv7JtKvJMq9s2';
const AUTHORIZED_SCREENS_OFF = '20:30';
const AUTHORIZED_TIMEZONE = 'America/Chicago';
const TIMESTAMP_MARKER = '<SERVER_TIMESTAMP_AT_WRITE>';

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : null;
}

function assertAuthorizedInput() {
  const project = arg('project');
  const uid = arg('uid');
  const startDate = arg('start');
  const screensOff = arg('screens-off');
  const write = process.argv.includes('--write');
  const allowed = new Set(['--project', '--uid', '--start', '--screens-off', '--write']);
  for (const token of process.argv.slice(2)) {
    if (token.startsWith('--') && !allowed.has(token)) throw new Error(`Unsupported argument: ${token}`);
  }
  if (project !== AUTHORIZED_PROJECT) throw new Error(`Refusing project ${project || '(missing)'}. Expected ${AUTHORIZED_PROJECT}.`);
  if (uid !== AUTHORIZED_UID) throw new Error(`Refusing UID ${uid || '(missing)'}.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '')) throw new Error('A valid --start YYYY-MM-DD is required.');
  if (screensOff !== AUTHORIZED_SCREENS_OFF) throw new Error(`Refusing Screens Off value ${screensOff || '(missing)'}. Expected ${AUTHORIZED_SCREENS_OFF}.`);
  return { project, uid, startDate, screensOff, write };
}

function fixture(input) {
  const endDate = Shared.dateAdd(input.startDate, 29);
  const compactDate = input.startDate.replaceAll('-', '');
  const sprintId = `pilot-30d-${compactDate}`;
  const definitions = [
    Model.createHabitDefinition({ habitId:'pilot-strength-training', name:'Strength Training', pillar:'move', type:'frequency', source:'user' }, TIMESTAMP_MARKER),
    Model.createHabitDefinition({ habitId:'pilot-water', name:'Water', pillar:'fuel', type:'target', unit:'oz', source:'user' }, TIMESTAMP_MARKER),
    Model.createHabitDefinition({ habitId:'pilot-screens-off', name:'Screens Off', pillar:'rest', type:'time', source:'user' }, TIMESTAMP_MARKER),
    Model.createHabitDefinition({ habitId:'pilot-journaling', name:'Journaling', pillar:'mind', type:'frequency', source:'user' }, TIMESTAMP_MARKER)
  ];
  const membershipInputs = [
    { membershipId:'m-strength-training', habitId:'pilot-strength-training', habitNameSnapshot:'Strength Training', pillarSnapshot:'move', typeSnapshot:'frequency', active:true, anchor:true, priority:1, order:1, rule:{ targetCount:4, period:'week', partialPolicy:{ enabled:true, mode:'fixed_credit', credit:0.5 } }, schedule:{ mode:'flexible' } },
    { membershipId:'m-water', habitId:'pilot-water', habitNameSnapshot:'Water', pillarSnapshot:'fuel', typeSnapshot:'target', active:true, anchor:false, priority:2, order:2, rule:{ targetValue:90, unit:'oz', comparison:'>=', partialPolicy:{ enabled:true, mode:'threshold', threshold:0.75, credit:0.5 } }, schedule:{ mode:'flexible' } },
    { membershipId:'m-screens-off', habitId:'pilot-screens-off', habitNameSnapshot:'Screens Off', pillarSnapshot:'rest', typeSnapshot:'time', active:true, anchor:true, priority:1, order:3, rule:{ targetTime:input.screensOff, comparison:'<=', toleranceMinutes:0, partialPolicy:{ enabled:false } }, schedule:{ mode:'flexible', targetTime:input.screensOff } },
    { membershipId:'m-journaling', habitId:'pilot-journaling', habitNameSnapshot:'Journaling', pillarSnapshot:'mind', typeSnapshot:'frequency', active:true, anchor:false, priority:2, order:4, rule:{ targetCount:3, period:'week', partialPolicy:{ enabled:false } }, schedule:{ mode:'flexible' } }
  ];
  const memberships = membershipInputs.map((membership) => Model.createMembership({ ...membership, effectiveFrom:input.startDate }, TIMESTAMP_MARKER));
  const sprint = {
    ...Model.createSprint({
      name:'30-Day V2 Pilot', status:'active', startDate:input.startDate, endDate,
      plannedDurationDays:30, timezoneAtStart:AUTHORIZED_TIMEZONE,
      goalSummary:'Controlled four-habit v2 staging pilot', startedAt:TIMESTAMP_MARKER
    }, TIMESTAMP_MARKER),
    anchorPolicy:{ requiresOne:true }
  };
  const root = `users/${input.uid}`;
  const manifest = [
    ...definitions.map((document) => ({ path:`${root}/habitDefinitions/${document.habitId}`, document, timestampFields:['createdAt','updatedAt'] })),
    { path:`${root}/sprints/${sprintId}`, document:sprint, timestampFields:['createdAt','startedAt'] },
    ...memberships.map((document) => ({ path:`${root}/sprints/${sprintId}/habits/${document.membershipId}`, document, timestampFields:['createdAt','updatedAt'] }))
  ];
  return { sprintId, startDate:input.startDate, endDate, timezone:AUTHORIZED_TIMEZONE, definitions, sprint, memberships, manifest };
}

function validate(plan) {
  const anchors = WeeklyCoach.validateAnchorChange({ memberships:plan.memberships, changes:[], policy:{ minActive:1, maxActive:2, requiresOne:true } });
  const byId = Object.fromEntries(plan.memberships.map((membership) => [membership.membershipId, membership]));
  const validations = {
    documentCount:plan.manifest.length,
    uniquePaths:new Set(plan.manifest.map((item) => item.path)).size === plan.manifest.length,
    schemaVersions:[...plan.definitions, plan.sprint, ...plan.memberships].every((document) => document.schemaVersion === 2),
    inclusiveDays:(new Date(`${plan.endDate}T00:00:00Z`) - new Date(`${plan.startDate}T00:00:00Z`)) / 86400000 + 1,
    sprintDates:plan.endDate === Shared.dateAdd(plan.startDate, 29),
    membershipDates:plan.memberships.every((membership) => membership.effectiveFrom === plan.startDate && membership.effectiveTo === null),
    timezone:plan.sprint.timezoneAtStart === AUTHORIZED_TIMEZONE,
    screensOff:byId['m-screens-off'].rule.targetTime === AUTHORIZED_SCREENS_OFF && byId['m-screens-off'].schedule.targetTime === AUTHORIZED_SCREENS_OFF && Rules.minutes(AUTHORIZED_SCREENS_OFF) !== null,
    water:Rules.evaluate({ type:'target', rule:byId['m-water'].rule, value:90 }),
    waterPartial:Rules.evaluate({ type:'target', rule:byId['m-water'].rule, value:67.5 }),
    strengthPartial:Shared.completionCredit({ status:'partial', habitId:'pilot-strength-training', ruleSnapshot:byId['m-strength-training'].rule }),
    partialPolicies:Object.fromEntries(plan.memberships.map((membership) => [membership.membershipId, Rules.partialPolicy(membership.rule)])),
    anchors
  };
  if (validations.documentCount !== 9 || !validations.uniquePaths || !validations.schemaVersions || validations.inclusiveDays !== 30 || !validations.sprintDates || !validations.membershipDates || !validations.timezone || !validations.screensOff || validations.water.status !== 'done' || validations.waterPartial.status !== 'partial' || validations.strengthPartial.credit !== 0.5 || !anchors.ok || anchors.activeAnchorCount !== 2) {
    throw Object.assign(new Error('Final fixture validation failed.'), { details:validations });
  }
  return validations;
}

function authenticatedClient(project) {
  const account = Auth.getProjectDefaultAccount(process.cwd()) || Auth.getGlobalDefaultAccount();
  if (!account) throw new Error('Firebase CLI is not authenticated.');
  Auth.setActiveAccount({ project }, account);
  return new Client({ auth:true, apiVersion:'v1', urlPrefix:firestoreOrigin() });
}

function databaseRoot(project) {
  return `projects/${project}/databases/(default)/documents`;
}

async function getDocuments(client, project, paths) {
  const root = databaseRoot(project);
  const response = await client.post(`/${root}:batchGet`, { documents:paths.map((path) => `${root}/${path}`) });
  return {
    found:response.body.filter((row) => row.found).map((row) => firestoreDocumentToJson(row.found)),
    missing:response.body.filter((row) => row.missing).map((row) => row.missing.split('/documents/')[1])
  };
}

async function queryCollection(client, project, parent, collectionId) {
  const response = await client.post(`/${databaseRoot(project)}/${parent}:runQuery`, { structuredQuery:{ from:[{ collectionId }] } });
  return response.body.filter((row) => row.document).map((row) => firestoreDocumentToJson(row.document));
}

async function inventory(client, input, plan) {
  const root = `users/${input.uid}`;
  const collections = {};
  for (const collection of ['habitDefinitions','sprints','opportunities','routines','days','habitStats','weeklyMeetings']) {
    collections[collection] = await queryCollection(client, input.project, root, collection);
  }
  const targets = await getDocuments(client, input.project, plan.manifest.map((item) => item.path));
  const conflicts = Object.entries(collections).filter(([, documents]) => documents.length).map(([collection, documents]) => ({ collection, paths:documents.map((document) => document.__path__) }));
  if (targets.found.length || conflicts.length) throw Object.assign(new Error('Existing v2 data conflicts with the controlled seed.'), { details:{ targets:targets.found.map((document) => document.__path__), conflicts } });
  return { counts:Object.fromEntries(Object.entries(collections).map(([collection, documents]) => [collection, documents.length])), targetDocumentsFound:targets.found.length, targetDocumentsMissing:targets.missing.length };
}

function encodeDocument(document, timestampFields) {
  const fields = {};
  for (const [key, value] of Object.entries(document)) {
    if (!timestampFields.includes(key)) fields[key] = convertInputToValue(value);
  }
  return fields;
}

async function commit(client, input, plan) {
  const root = databaseRoot(input.project);
  const writes = plan.manifest.map((item) => ({
    update:{ name:`${root}/${item.path}`, fields:encodeDocument(item.document, item.timestampFields) },
    currentDocument:{ exists:false },
    updateTransforms:item.timestampFields.map((fieldPath) => ({ fieldPath, setToServerValue:'REQUEST_TIME' }))
  }));
  if (writes.length !== 9) throw new Error(`Refusing non-nine-document commit (${writes.length}).`);
  const response = await client.post(`/${root}:commit`, { writes });
  if (!Array.isArray(response.body.writeResults) || response.body.writeResults.length !== 9) throw new Error('Firestore did not confirm all nine writes.');
  return { commitTime:response.body.commitTime, writeResults:response.body.writeResults.length };
}

async function main() {
  const input = assertAuthorizedInput();
  const plan = fixture(input);
  const validations = validate(plan);
  const client = authenticatedClient(input.project);
  const existing = await inventory(client, input, plan);
  const output = {
    mode:input.write ? 'write' : 'dry-run', project:input.project, uid:input.uid,
    sprintId:plan.sprintId, startDate:plan.startDate, endDate:plan.endDate,
    timezone:plan.timezone, validations, existing,
    manifest:plan.manifest.map(({ path, document }) => ({ path, document }))
  };
  if (input.write) output.result = await commit(client, input, plan);
  console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ ok:false, error:error.message, details:error.details || null }, null, 2));
  process.exitCode = 1;
});
