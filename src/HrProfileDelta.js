/**
 * HrProfileDelta
 *
 * Representative portfolio project (clean-room, synthetic data). Not production code from any employer or client.
 *
 * Core logic for a nightly HR-system -> ServiceNow HR profile sync:
 *  1. validate each inbound worker record
 *  2. compute the field-level delta against the current HR profile
 *  3. route failures to an error queue with a reason code instead of only logging them
 *
 * ES5 so it can run inside a ServiceNow Script Include called from an IntegrationHub
 * flow action, and in Node tests.
 */
var HrProfileDelta = (function () {
    'use strict';

    // inbound field -> HR profile field
    var FIELD_MAP = {
        worker_id: 'employee_number',
        preferred_name: 'preferred_name',
        work_email: 'work_email',
        department_code: 'department',
        manager_worker_id: 'manager',
        location_code: 'location',
        employment_status: 'employment_status',
        hire_date: 'employment_start_date',
        termination_date: 'employment_end_date'
    };
    var REQUIRED = ['worker_id', 'work_email', 'employment_status'];
    var STATUSES = ['active', 'leave', 'terminated'];

    var REASON = {
        MISSING_FIELD: 'MISSING_FIELD',
        BAD_FORMAT: 'BAD_FORMAT',
        UNKNOWN_MANAGER: 'UNKNOWN_MANAGER',
        UNKNOWN_DEPARTMENT: 'UNKNOWN_DEPARTMENT',
        TERMINATED_WITHOUT_DATE: 'TERMINATED_WITHOUT_DATE'
    };

    function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)); }

    /**
     * @param {Object} rec inbound worker
     * @param {{departments:Object, workers:Object}} ref lookup sets keyed by code / worker_id
     * @returns {Array<{reason:string, field:string}>}
     */
    function validate(rec, ref) {
        var errs = [];
        REQUIRED.forEach(function (f) {
            if (!rec[f]) { errs.push({ reason: REASON.MISSING_FIELD, field: f }); }
        });
        if (rec.work_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rec.work_email)) {
            errs.push({ reason: REASON.BAD_FORMAT, field: 'work_email' });
        }
        if (rec.employment_status && STATUSES.indexOf(rec.employment_status) === -1) {
            errs.push({ reason: REASON.BAD_FORMAT, field: 'employment_status' });
        }
        ['hire_date', 'termination_date'].forEach(function (f) {
            if (rec[f] && !isDate(rec[f])) { errs.push({ reason: REASON.BAD_FORMAT, field: f }); }
        });
        if (rec.employment_status === 'terminated' && !rec.termination_date) {
            errs.push({ reason: REASON.TERMINATED_WITHOUT_DATE, field: 'termination_date' });
        }
        if (rec.manager_worker_id && !(ref.workers && ref.workers[rec.manager_worker_id])) {
            errs.push({ reason: REASON.UNKNOWN_MANAGER, field: 'manager_worker_id' });
        }
        if (rec.department_code && !(ref.departments && ref.departments[rec.department_code])) {
            errs.push({ reason: REASON.UNKNOWN_DEPARTMENT, field: 'department_code' });
        }
        return errs;
    }

    /** Field-level changes between inbound record and the current profile (both in inbound naming). */
    function diff(rec, current) {
        var changes = {}, f;
        for (f in FIELD_MAP) {
            if (!FIELD_MAP.hasOwnProperty(f) || f === 'worker_id') { continue; }
            var a = rec[f] === undefined ? '' : String(rec[f]);
            var b = (current && current[f] !== undefined) ? String(current[f]) : '';
            if (a !== b) { changes[FIELD_MAP[f]] = { from: b, to: a }; }
        }
        return changes;
    }

    /**
     * Process a batch.
     * @returns {{updates:Array, creates:Array, unchanged:number, errors:Array, summary:Object}}
     */
    function processBatch(records, currentProfiles, ref) {
        var out = { updates: [], creates: [], unchanged: 0, errors: [], summary: {} };
        (records || []).forEach(function (rec, i) {
            var errs = validate(rec, ref);
            if (errs.length) {
                out.errors.push({ row: i, worker_id: rec.worker_id || null, problems: errs });
                errs.forEach(function (e) { out.summary[e.reason] = (out.summary[e.reason] || 0) + 1; });
                return;
            }
            var current = currentProfiles[rec.worker_id];
            var changes = diff(rec, current);
            if (!current) { out.creates.push({ employee_number: rec.worker_id, changes: changes }); }
            else if (Object.keys(changes).length) { out.updates.push({ employee_number: rec.worker_id, changes: changes }); }
            else { out.unchanged++; }
        });
        return out;
    }

    return { validate: validate, diff: diff, processBatch: processBatch, FIELD_MAP: FIELD_MAP, REASON: REASON };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = HrProfileDelta; }
