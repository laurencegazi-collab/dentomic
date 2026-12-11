"""Read additional assurance metadata for application-stack resources only."""

from collections import Counter
from datetime import datetime, timezone
import argparse
import hashlib
import json

import aws_configuration as audit


def collect(runner):
    audit.verify_identity(runner)
    rows = []

    def read(service, operation, action, projection, kinds, *args):
        state, reason, data = runner([service, operation, *args, '--query', projection], audit.PRIMARY)
        rows.append({'operation': f'{service} {operation}', 'permission': action, 'controls': kinds,
                     'region': audit.PRIMARY, 'profile': audit.PROFILE, 'status': state,
                     'resource_ref': audit.alias(args[-1]) if args else None,
                     'command': [service, operation, *([args[0], '<ref>'] if args else []),
                                 '--query', projection, '--profile', audit.PROFILE, '--region', audit.PRIMARY,
                                 '--no-cli-pager', '--no-cli-auto-prompt', '--output', 'json'],
                     'reason': reason, 'result': None})
        return data if state == 'observed' else None

    stacks = read('cloudformation', 'list-stacks', 'cloudformation:ListStacks',
                  "StackSummaries[?StackStatus!='DELETE_COMPLETE'].{Id:StackId}", ['D28', 'D32'])
    rows[-1]['result'] = {'stack_count': len(stacks)} if isinstance(stacks, list) else None
    for stack in stacks or []:
        stack_id = stack.get('Id')
        if not audit.valid_arg(stack_id):
            continue
        resources = read('cloudformation', 'list-stack-resources', 'cloudformation:ListStackResources',
                         'StackResourceSummaries[].{Type:ResourceType,Id:PhysicalResourceId,Name:LogicalResourceId}',
                         ['D01', 'D28'], '--stack-name', stack_id)
        if not isinstance(resources, list):
            continue
        types = Counter(row['Type'] for row in resources if audit.AWS_TYPE.fullmatch(row['Type']))
        rows[-1]['result'] = {'counts': dict(types)}
        if not types['AWS::ApiGatewayV2::Api'] or not types['AWS::Cognito::UserPool']:
            continue
        for resource in resources:
            id_ = resource.get('Id')
            if not audit.valid_arg(id_):
                continue
            if resource['Type'] == 'AWS::ApiGatewayV2::Api':
                routes = read('apigatewayv2', 'get-routes', 'apigateway:GET',
                              'Items[].{Authorization:AuthorizationType,HasAuthorizer:AuthorizerId!=`null`}',
                              ['D01', 'D28'], '--api-id', id_)
                if isinstance(routes, list):
                    allowed = {'NONE', 'AWS_IAM', 'JWT', 'CUSTOM'}
                    rows[-1]['result'] = {'route_count': len(routes), 'authorization_counts': dict(Counter(
                        x.get('Authorization') if x.get('Authorization') in allowed else 'unclassified' for x in routes
                    )), 'authorizer_references': sum(x.get('HasAuthorizer') is True for x in routes)}
            if resource['Type'] == 'AWS::Cognito::UserPool':
                settings = read('cognito-idp', 'describe-user-pool', 'cognito-idp:DescribeUserPool',
                                'UserPool.{Mfa:MfaConfiguration,Deletion:DeletionProtection,'
                                'MinimumLength:Policies.PasswordPolicy.MinimumLength,Digits:Policies.PasswordPolicy.RequireNumbers,'
                                'Lower:Policies.PasswordPolicy.RequireLowercase,Upper:Policies.PasswordPolicy.RequireUppercase,'
                                'Symbols:Policies.PasswordPolicy.RequireSymbols,AdminCreateOnly:AdminCreateUserConfig.AllowAdminCreateUserOnly}',
                                ['D28'], '--user-pool-id', id_)
                if isinstance(settings, dict):
                    rows[-1]['result'] = {k: (v if v in ('ON', 'OFF', 'OPTIONAL', 'ACTIVE', 'INACTIVE') else audit.screen(v,k))
                                          for k,v in settings.items()}
            if resource['Type'] == 'AWS::Lambda::Function' and audit.resource_class(resource['Type'],resource.get('Name')) == 'AI handler':
                url = read('lambda', 'get-function-url-config', 'lambda:GetFunctionUrlConfig',
                           '{Auth:AuthType,InvokeMode:InvokeMode,CorsConfigured:Cors!=`null`}',
                           ['D01', 'D28'], '--function-name', id_)
                if isinstance(url, dict):
                    rows[-1]['result'] = {k: (v if v in ('NONE', 'AWS_IAM', 'BUFFERED', 'RESPONSE_STREAM') else audit.screen(v,k))
                                          for k,v in url.items()}
            if resource['Type'] == 'AWS::SNS::Topic':
                attrs = read('sns', 'get-topic-attributes', 'sns:GetTopicAttributes',
                             'Attributes.{Confirmed:SubscriptionsConfirmed,Pending:SubscriptionsPending,Deleted:SubscriptionsDeleted,'
                             'KmsConfigured:KmsMasterKeyId!=`null`}', ['D04', 'D28'], '--topic-arn', id_)
                if isinstance(attrs, dict):
                    rows[-1]['result'] = {k: int(v) if isinstance(v, str) and v.isdecimal() else audit.screen(v,k)
                                          for k,v in attrs.items()}
    return {'utc': datetime.now(timezone.utc).isoformat(), 'identity_verified': True,
            'region': audit.PRIMARY, 'scope': 'application-stack authorisation and notification configuration', 'checks': rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--authorised-metadata-only', action='store_true', required=True)
    parser.parse_args()
    try:
        report = collect(audit.run_cli)
    except (OSError, ValueError) as e:
        parser.exit(2, f'Assurance collection stopped: {type(e).__name__}\n')
    timestamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    path = audit.ROOT / 'compliance' / 'evidence' / f'aws-launch-metadata-{timestamp}.json'
    with path.open('x', encoding='utf-8') as f:
        json.dump(report, f, indent=2)
        f.write('\n')
    print(path.relative_to(audit.ROOT))
    print(hashlib.sha256(path.read_bytes()).hexdigest())
    print(dict(Counter(row['status'] for row in report['checks'])))


if __name__ == '__main__':
    main()
