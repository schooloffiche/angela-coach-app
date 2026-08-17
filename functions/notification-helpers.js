'use strict';

function normalizeSchedule(schedule, validTypes, limit = 7) {
  const allowed = new Set(validTypes);
  const seen = new Set();
  const result = [];
  for (const slot of Array.isArray(schedule) ? schedule : []) {
    if (!slot || typeof slot.time !== 'string' || typeof slot.type !== 'string') continue;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time) || !allowed.has(slot.type)) continue;
    const key = `${slot.time}\u0000${slot.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ time: slot.time, type: slot.type });
    if (result.length >= limit) break;
  }
  return result;
}

function tokenRecordsFromSnapshotDocs(docs) {
  const seen = new Set();
  const records = [];
  for (const doc of docs) {
    const data = typeof doc.data === 'function' ? doc.data() : {};
    const token = data && typeof data.token === 'string' && data.token ? data.token : doc.id;
    if (!token || seen.has(token)) continue;
    seen.add(token);
    records.push({ token, ref: doc.ref });
  }
  return records;
}

function dataPayload(message, eventId) {
  return {
    title: String(message.title || 'Coach'),
    body: String(message.body || 'Check in now.'),
    eventId: String(eventId),
    url: './index.html'
  };
}

module.exports = { normalizeSchedule, tokenRecordsFromSnapshotDocs, dataPayload };
