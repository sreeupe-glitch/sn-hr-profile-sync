const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/HrProfileDelta');

const ref = { departments: { D100: 1 }, workers: { W1: 1, W2: 1 } };
const base = { worker_id: 'W2', preferred_name: 'Sam', work_email: 'sam@example.com', department_code: 'D100',
  manager_worker_id: 'W1', location_code: 'LOC-1', employment_status: 'active', hire_date: '2020-01-15', termination_date: '' };

test('valid record has no errors', () => assert.deepEqual(D.validate(base, ref), []));

test('each validation rule produces its reason code', () => {
  const reasons = (r) => D.validate(r, ref).map((e) => e.reason);
  assert.ok(reasons({ ...base, work_email: '' }).includes('MISSING_FIELD'));
  assert.ok(reasons({ ...base, work_email: 'nope' }).includes('BAD_FORMAT'));
  assert.ok(reasons({ ...base, hire_date: '15/01/2020' }).includes('BAD_FORMAT'));
  assert.ok(reasons({ ...base, manager_worker_id: 'W404' }).includes('UNKNOWN_MANAGER'));
  assert.ok(reasons({ ...base, department_code: 'D999' }).includes('UNKNOWN_DEPARTMENT'));
  assert.ok(reasons({ ...base, employment_status: 'terminated' }).includes('TERMINATED_WITHOUT_DATE'));
});

test('diff reports only changed fields using profile field names', () => {
  const c = D.diff({ ...base, location_code: 'LOC-2' }, base);
  assert.deepEqual(c, { location: { from: 'LOC-1', to: 'LOC-2' } });
});

test('batch splits creates, updates, unchanged and errors', () => {
  const recs = [base, { ...base, worker_id: 'W1', manager_worker_id: '' }, { ...base, location_code: 'LOC-9' }, { ...base, worker_id: 'W3', work_email: 'bad' }];
  const cur = { W2: { ...base } };
  // record 0 unchanged, 1 create, 2 update (same W2), 3 error
  const r = D.processBatch(recs, cur, ref);
  assert.equal(r.unchanged, 1);
  assert.equal(r.creates.length, 1);
  assert.equal(r.updates.length, 1);
  assert.equal(r.errors.length, 1);
  assert.equal(r.summary.BAD_FORMAT, 1);
});

test('synthetic data set processes without throwing', () => {
  const path = require('path');
  const dir = path.join(__dirname, '..', 'data');
  const r = D.processBatch(require(path.join(dir, 'worker_feed.json')), require(path.join(dir, 'current_profiles.json')), require(path.join(dir, 'reference.json')));
  assert.equal(r.creates.length + r.updates.length + r.unchanged + r.errors.length, 1200);
  assert.ok(r.errors.length > 0);
});
