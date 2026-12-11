"""Screen London table, log-group and stack metadata into purpose candidates."""
import json
import re
from datetime import datetime, timezone

import aws_configuration as audit


def purpose(name, resource, mapped=None):
    if mapped:
        return mapped
    words = set(re.sub(r'([a-z])([A-Z])', r'\1 \2', name).casefold().replace('/', ' ').replace('-', ' ').replace('_', ' ').split())
    if resource == 'table':
        if 'waitlist' in words or {'wait', 'list'} <= words:
            return 'waitlist name signal; owner confirmation needed'
        if words & {'billing', 'payment', 'payments', 'stripe'}:
            return 'billing name signal; owner confirmation needed'
        return 'unclassified table'
    if words & {'audit', 'auth', 'cognito', 'security', 'identity', 'trail', 'vpcflow'}:
        return 'security/authentication candidate; owner confirmation needed'
    if words & {'lambda', 'purge', 'transcribe', 'api', 'gateway', 'application', 'logs'}:
        return 'application diagnostic candidate; owner confirmation needed'
    return 'unclassified log group'


def collect(runner):
    audit.verify_identity(runner)
    results = []
    def read(parts, permission):
        state, reason, rows = runner(parts, audit.PRIMARY)
        results.append({'operation': parts[:2], 'permission': permission, 'status': state, 'reason': reason})
        return (rows or []) if state == 'observed' else []
    stacks = read(['cloudformation','list-stacks','--query',"StackSummaries[?StackStatus!='DELETE_COMPLETE'].StackId"], 'cloudformation:ListStacks')
    mapping = {}
    for stack in stacks:
        if not audit.valid_arg(stack):
            continue
        for row in read(['cloudformation','list-stack-resources','--stack-name',stack,
                         '--query','StackResourceSummaries[].{Type:ResourceType,Name:LogicalResourceId,Id:PhysicalResourceId}'],
                        'cloudformation:ListStackResources'):
            category = audit.resource_class(row['Type'],row['Name'])
            if category and row.get('Id'):
                mapping[(row['Type'],row['Id'])] = category
    tables = read(['dynamodb','list-tables','--query','TableNames'], 'dynamodb:ListTables')
    log_groups = read(['logs','describe-log-groups','--query','logGroups[].{Name:logGroupName,Days:retentionInDays}'], 'logs:DescribeLogGroups')
    return {'utc':datetime.now(timezone.utc).isoformat(),'identity_verified':True,'region':audit.PRIMARY,'checks':results,
            'tables':[{'ref':audit.alias(n),'purpose':purpose(n,'table',mapping.get(('AWS::DynamoDB::Table',n)))} for n in tables],
            'log_groups':[{'ref':audit.alias(r['Name']),'days':r.get('Days'),
                          'purpose':purpose(r['Name'],'log',mapping.get(('AWS::Logs::LogGroup',r['Name'])))} for r in log_groups],
            'limit':'Name signals are tentative. No log events, table data, deployments or policy changes.'}


if __name__ == '__main__':
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--authorised-metadata-only', action='store_true', required=True)
    p.parse_args()
    try:
        report=collect(audit.run_cli)
    except (ValueError,OSError) as exc:
        p.exit(2,f'Metadata collection stopped: {type(exc).__name__}.\n')
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    out=audit.ROOT/'compliance'/'evidence'/f'aws-retention-classification-{stamp}.json'
    with out.open('x',encoding='utf-8') as f:
        json.dump(report,f,indent=2)
        f.write('\n')
    print(out.relative_to(audit.ROOT))
