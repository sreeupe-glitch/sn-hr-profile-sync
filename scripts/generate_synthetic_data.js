#!/usr/bin/env node
// Generates a deterministic synthetic worker feed + current profile snapshot.
// No real people: names are drawn from small fixed lists and emails use example.com.
const fs = require('fs');
const path = require('path');

const n = parseInt(process.argv[2] || '1200', 10);
let seed = 42;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rand() * a.length)];

const first = ['Alex', 'Jordan', 'Sam', 'Taylor', 'Riley', 'Morgan', 'Casey', 'Jamie', 'Avery', 'Quinn'];
const depts = { D100: 'Claims Ops', D200: 'Member Services', D300: 'IT', D400: 'Finance', D500: 'HR' };
const locs = ['LOC-RDU', 'LOC-CLT', 'LOC-REMOTE'];

const workers = {};
const feed = [];
const current = {};
for (let i = 0; i < n; i++) {
  const id = 'W' + String(100000 + i);
  workers[id] = true;
  const name = pick(first) + ' ' + String.fromCharCode(65 + (i % 26)) + '.';
  const rec = {
    worker_id: id,
    preferred_name: name,
    work_email: name.toLowerCase().replace(/[^a-z]/g, '') + i + '@example.com',
    department_code: pick(Object.keys(depts)),
    manager_worker_id: i > 10 ? 'W' + String(100000 + Math.floor(rand() * 10)) : '',
    location_code: pick(locs),
    employment_status: 'active',
    hire_date: '20' + (15 + Math.floor(rand() * 10)) + '-0' + (1 + Math.floor(rand() * 9)) + '-15',
    termination_date: ''
  };
  // Current profile: most identical, some changed, some missing (new hires)
  const r = rand();
  if (r < 0.80) current[id] = { ...rec };
  else if (r < 0.95) current[id] = { ...rec, department_code: pick(Object.keys(depts)), location_code: pick(locs) };
  // inject a few bad records
  if (rand() < 0.02) rec.work_email = 'broken-email';
  if (rand() < 0.01) rec.manager_worker_id = 'W999999';
  if (rand() < 0.01) { rec.employment_status = 'terminated'; }
  feed.push(rec);
}

const outDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'worker_feed.json'), JSON.stringify(feed, null, 1));
fs.writeFileSync(path.join(outDir, 'current_profiles.json'), JSON.stringify(current, null, 1));
fs.writeFileSync(path.join(outDir, 'reference.json'), JSON.stringify({ departments: depts, workers }, null, 1));
console.log(`Wrote ${feed.length} synthetic workers to data/`);
