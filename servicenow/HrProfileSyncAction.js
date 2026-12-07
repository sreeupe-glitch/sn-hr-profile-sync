/**
 * Script step for an IntegrationHub custom action ("Apply HR profile batch").
 * Representative portfolio code for a personal developer instance.
 *
 * Inputs:  inputs.records (JSON string from the HR system REST step)
 * Outputs: outputs.created, outputs.updated, outputs.errors
 *
 * Failed rows are written to an error-queue table (illustrative: x_portfolio_hr_sync_error)
 * so they show on a dashboard and can be re-processed, rather than living only in the system log.
 */
(function execute(inputs, outputs) {
    var records = JSON.parse(inputs.records || '[]');
    var ref = { departments: {}, workers: {} }, current = {};

    var dept = new GlideRecord('cmn_department');
    dept.query();
    while (dept.next()) { ref.departments[dept.getValue('id')] = true; }

    var prof = new GlideRecord('sn_hr_core_profile');
    prof.query();
    while (prof.next()) {
        var num = prof.getValue('employee_number');
        ref.workers[num] = true;
        current[num] = {
            preferred_name: prof.getValue('preferred_name'),
            work_email: prof.getValue('work_email'),
            employment_status: prof.getValue('employment_status')
            // remaining mapped fields read the same way
        };
    }

    var res = HrProfileDelta.processBatch(records, current, ref);

    res.errors.forEach(function (e) {
        var q = new GlideRecord('x_portfolio_hr_sync_error');
        q.initialize();
        q.setValue('worker_id', e.worker_id);
        q.setValue('reasons', e.problems.map(function (p) { return p.reason + ':' + p.field; }).join(', '));
        q.setValue('payload', JSON.stringify(records[e.row]));
        q.setValue('state', 'new');
        q.insert();
    });

    // Writes to sn_hr_core_profile for res.creates / res.updates go here, one setValue per changed field.

    outputs.created = res.creates.length;
    outputs.updated = res.updates.length;
    outputs.errors = res.errors.length;
})(inputs, outputs);
