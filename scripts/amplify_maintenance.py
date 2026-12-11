"""Offline Amplify hosting configuration, health and release checks."""
from datetime import datetime
import re


def production(snapshot):
    amplify = snapshot['amplify']
    matches = [(app, domain, mapping) for app in amplify['matches'] or []
               for domain in app['domains'] for mapping in domain['mappings']
               if mapping['exact_requested_host']]
    if len(matches) != 1:
        raise ValueError('Unique production hostname mapping required')
    app, domain, mapping = matches[0]
    branch, = [item for item in app['mapped_branches'] if item['branch_ref'] == mapping['branch_ref']]
    return amplify, app, domain, mapping, branch


def configuration(amplify, app, domain, mapping, branch):
    return {
        'hosting_region': amplify['hosting_region'], 'hostname': amplify['requested_domain'],
        'app_id': app['app_id'], 'production_branch_ref': app['production_branch_ref'],
        'selected_branch_ref': mapping['branch_ref'], 'host_ref': mapping['host_ref'],
        'association_ref': domain['association_ref'], 'certificate_type': domain['certificate_type'],
        'custom_certificate_ref': domain['custom_certificate_ref'], 'auto_subdomains': domain['auto_subdomains'],
        'all_domain_mappings': sorted((entry['host_ref'], entry['branch_ref']) for entry in domain['mappings']),
        'app_settings': {k: v for k, v in app['configuration'].items() if k != 'updated_utc'},
        'branch_settings': {k: branch[k] for k in ('stage', 'auto_build', 'basic_auth_enabled',
                                                  'pull_request_preview', 'performance_mode')},
    }


def job_identity(job):
    return (job['job_id'], job['commit_id']) if job else None


def release_check(receipt, source, amplify, app, branch, job):
    if not job:
        return 'pending: latest successful production job unavailable'
    required = {'hostname', 'hosting_region', 'app_id', 'branch_ref', 'job_id', 'source_revision',
                'source_archive_sha256', 'artifact_sha256'}
    if not required <= receipt.keys():
        return 'pending: incomplete release receipt'
    if (receipt['hostname'], receipt['hosting_region'], receipt['app_id'], receipt['branch_ref'], receipt['job_id']) != (
            amplify['requested_domain'], amplify['hosting_region'], app['app_id'], branch['branch_ref'], job['job_id']):
        return 'failed: receipt differs from observed production job'
    if job['commit_id'] and receipt['source_revision'] != job['commit_id']:
        return 'failed: source revision differs from Amplify commit'
    if not receipt['source_revision'] or receipt['source_archive_sha256'] != source['frontend']['sha256']:
        return 'failed: receipt does not link the reviewed source archive'
    if not re.fullmatch(r'[0-9a-fA-F]{64}', receipt['artifact_sha256']):
        return 'pending: recorded artifact SHA-256 required'
    return 'documented: receipt links observed job, reviewed source and build digest'


def compare_amplify(snapshot, baseline, as_of, max_age, receipt=None, source=None):
    if snapshot.get('account') != '797205944334' or not snapshot.get('identity_verified'):
        raise ValueError('Unverified Dentomic account')
    age = (as_of - datetime.fromisoformat(snapshot['finished_utc']).date()).days
    if age < 0:
        raise ValueError('Snapshot is dated after the report')
    if age > max_age:
        yield 'snapshot', 'outdated'
        return
    for row in snapshot['checks']:
        if row['check'].startswith('amplify.') and row['status'] in {'unsuccessful', 'unresolved'}:
            yield row['check'], 'inaccessible' if row.get('reason', '').startswith('AccessDenied') else 'pending: incomplete collection'
    if not snapshot.get('amplify'):
        yield 'production mapping', 'pending: Amplify metadata missing'
        return
    try:
        amplify, app, domain, mapping, branch = production(snapshot)
    except ValueError:
        yield 'production mapping', 'pending: no unique production hostname mapping'
        return
    yield 'domain', ('passed: available and verified' if domain['status'] == 'AVAILABLE' and mapping['verified']
                     else 'failed: domain unavailable or mapping unverified')
    update = domain['update_status']
    yield 'SSL configuration', (
        'failed: certificate or domain update failed' if update in {'FAILED', 'UPDATE_FAILED'} else
        'pending: certificate status or update incomplete'
        if not domain['certificate_type'] or domain['status'] != 'AVAILABLE' or not mapping['verified']
        or update not in {None, 'AVAILABLE', 'UPDATE_COMPLETE'} else
        'passed: Amplify association healthy; live TLS and expiry unverified')
    latest = branch['latest_job']
    successful = branch['latest_successful_job']
    status = latest['status'] if latest else None
    yield 'latest deployment', ('failed: latest job failed or cancelled' if status in {'FAILED', 'CANCELLED'} else
                                'passed: latest job succeeded' if status == 'SUCCEED' else 'pending: no completed job')
    failed = branch['recent_failed_jobs']
    if failed is None:
        yield 'recent build failures', 'pending: job history unavailable'
    else:
        build_failures = sum(any(step['step'] == 'BUILD' and step['status'] == 'FAILED'
                                 for step in branch['steps_by_job'].get(item['job_id']) or []) for item in failed)
        unavailable = sum(not branch['steps_by_job'].get(item['job_id']) for item in failed)
        yield 'recent build failures', (f'failed: {build_failures} confirmed build failure(s)' if build_failures else
                                       'pending: some failed jobs lack build steps' if unavailable else
                                       'passed: no failed build step in reviewed jobs')
        if unavailable:
            yield 'build step coverage', f'pending: {unavailable} failed job(s) lack step evidence'
    if baseline:
        if not baseline.get('identity_verified') or baseline.get('account') != snapshot.get('account'):
            raise ValueError('Baseline account not verified')
        old = production(baseline)
        yield 'configuration', ('passed: matches approved baseline'
                                if configuration(*old) == configuration(amplify, app, domain, mapping, branch)
                                else 'failed: configuration drift')
        old_job = old[-1]['latest_successful_job']
        if not successful or not old_job:
            yield 'deployment change', 'pending: successful job evidence missing'
        elif job_identity(successful) != job_identity(old_job):
            yield 'deployment change', 'review required: production deployment differs from approved baseline'
        else:
            yield 'deployment change', 'passed: successful job matches approved baseline'
    else:
        yield 'baseline', 'review required: approved Amplify baseline missing'
    if receipt and source and (domain['status'] != 'AVAILABLE' or not mapping['verified']):
        yield 'frontend release correspondence', 'pending: production domain mapping is unverified'
    elif receipt and source:
        yield 'frontend release correspondence', release_check(receipt, source, amplify, app, branch, successful)
    else:
        yield 'frontend release correspondence', 'pending: screened build receipt and source record required'
