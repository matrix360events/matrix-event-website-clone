// Import enquiries exported from the current (ChatGPT Sites) lead inbox into Supabase.
//
// 1. On the live site, open /admin.html, sign in, press "Download CSV" (Matrix_Events_Enquiries.csv).
// 2. Dry run (no changes, shows what would be imported):
//      node scripts/import-leads-csv.mjs Matrix_Events_Enquiries.csv
// 3. Import:
//      SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/import-leads-csv.mjs Matrix_Events_Enquiries.csv --apply
//
// Safe to re-run: each record's id is derived from its reference and date, so a second run overwrites the
// same rows instead of creating duplicates. Records keep their original reference (ME-XXXXXXXX), type,
// status, date and every form field. The export has no newsletter withdrawal tokens, so imported
// subscribers get new tokens; withdrawal links shown before the move will not work after it.
import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { createSupabaseBucket } from '../platform/supabase-bucket.mjs';

export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(cell => cell !== ''));
}

// admin.js prefixes cells starting with = + @ - with an apostrophe (spreadsheet-formula protection). Undo it.
const unprotect = s => (/^'[=+@-]/.test(s) ? s.slice(1) : s);

// Deterministic UUID whose first 8 characters match the reference, like records created by the site.
function idFor(reference, createdAt) {
  const prefix = reference.replace(/^ME-/i, '').toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(prefix)) throw new Error('Unexpected reference format: ' + reference);
  const h = createHash('sha256').update(reference + '|' + createdAt).digest('hex');
  return `${prefix}-${h.slice(0, 4)}-4${h.slice(5, 8)}-${'89ab'[parseInt(h[8], 16) % 4]}${h.slice(9, 12)}-${h.slice(12, 24)}`;
}

export function toRecords(csvText) {
  const [header, ...rows] = parseCsv(csvText.replace(/^﻿/, ''));
  const expected = ['Reference', 'Type', 'Status', 'Date', 'Name', 'Email', 'Phone', 'Details'];
  if (!header || expected.some((name, i) => header[i] !== name)) throw new Error('This does not look like the lead inbox CSV. Expected columns: ' + expected.join(', '));
  return rows.map((cells, n) => {
    const [reference, kind, status, createdAt, name, email, phone, details] = cells.map(unprotect);
    if (!['event', 'talent', 'newsletter'].includes(kind)) throw new Error(`Row ${n + 2}: unknown type "${kind}"`);
    if (Number.isNaN(Date.parse(createdAt))) throw new Error(`Row ${n + 2}: invalid date "${createdAt}"`);
    let values = {};
    try { values = details ? JSON.parse(details) : {}; } catch { throw new Error(`Row ${n + 2}: Details column is not valid JSON`); }
    if (!values.email && email) values.email = email.toLowerCase();
    if (!values.name && !values['Contact name'] && name) values.name = name;
    if (!values.phone && !values.Phone && phone) values.phone = phone;
    const id = idFor(reference, createdAt);
    const record = {
      id, reference, kind, createdAt, status, values,
      consent: { purpose: kind === 'newsletter' ? 'newsletter' : 'enquiry_response', version: '2026-11-24', at: createdAt, importedFrom: 'chatgpt-sites-csv' },
      summary: '', page: '', campaign: {}
    };
    if (kind === 'newsletter') record.token = randomUUID();
    return record;
  });
}

async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.error('Usage: node scripts/import-leads-csv.mjs <export.csv> [--apply]'); process.exit(1); }
  const records = toRecords(fs.readFileSync(file, 'utf8'));
  const counts = records.reduce((a, r) => ({ ...a, [r.kind]: (a[r.kind] || 0) + 1 }), {});
  console.log(`${records.length} records found:`, counts);
  if (flag !== '--apply') { console.log('Dry run only. Add --apply to write to Supabase.'); return; }
  const bucket = createSupabaseBucket({ url: process.env.SUPABASE_URL, secretKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY });
  if (!bucket) { console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the environment (never in a file in this repository).'); process.exit(1); }
  for (const record of records) {
    const existing = await bucket.get('leads/' + record.id);
    if (existing && record.kind === 'newsletter') record.token = JSON.parse(await existing.text()).token || record.token; // keep tokens stable on re-runs
    await bucket.put('leads/' + record.id, JSON.stringify(record));
  }
  console.log(`Imported ${records.length} records into Supabase.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
