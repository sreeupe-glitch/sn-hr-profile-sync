#!/usr/bin/env node
// Local dry run over the synthetic data; prints the summary a dashboard would show.
const path = require('path');
const D = require('../src/HrProfileDelta');
const dir = path.join(__dirname, '..', 'data');
const res = D.processBatch(require(path.join(dir, 'worker_feed.json')), require(path.join(dir, 'current_profiles.json')), require(path.join(dir, 'reference.json')));
console.log(JSON.stringify({
  creates: res.creates.length, updates: res.updates.length, unchanged: res.unchanged,
  errors: res.errors.length, errors_by_reason: res.summary, sample_error: res.errors[0] || null
}, null, 2));
