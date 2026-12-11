#!/usr/bin/env python3
"""Manual Dentomic London CloudShell collector. Standard library and AWS CLI v2 only."""
import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess


ACCOUNT = '797205944334'
REGION = 'eu-west-2'
ROLES = ('data', 'ai', 'transcribe', 'purge')
HISTORICAL_LOG_REFS = ('00e313d484e5d116', '9734cf8340fd5e04', '77d258b8e3b9314c', '9a6184837f515416')
HISTORICAL_ALARM_REF = 'bc7f635f250a1670'
KNOWN_ROUTE = re.compile(
    r'(?:GET|POST|PUT|DELETE) /(?:data/\{col\}(?:/\{id\})?|transcribe/(?:upload|start|rt-token|\{jobId\})|audio/\{sessionId\})'
)
REGION_PATTERN = re.compile(r'[a-z]{2}(?:-[a-z]+)+-[0-9]+')
STAMP = re.compile(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})')
LAMBDA_ARN = re.compile(rf'arn:aws:lambda:{REGION}:{ACCOUNT}:function:([A-Za-z0-9_-]{{1,64}})(?::([A-Za-z0-9_$-]+))?')
VERSION = re.compile(r'\$LATEST|[1-9][0-9]*')
SCHEDULE = re.compile(r'(?:cron|rate)\([A-Za-z0-9 *,/?#-]{1,100}\)')
STATES = {'ENABLED', 'DISABLED', 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
          'OK', 'ALARM', 'INSUFFICIENT_DATA', 'DEPLOYED', 'PENDING', 'FAILED',
          'AWS_IAM', 'NONE', 'JWT', 'CUSTOM', 'BUFFERED', 'RESPONSE_STREAM', 'All',
          'ReadOnly', 'WriteOnly', 'STANDARD', 'INFREQUENT_ACCESS', 'DELIVERY',
          'GENERAL_LOGS', 'APPLICATION_LOGS', 'ERROR_LOGS', 'WARNING_LOGS', 'DELIVERY_LOGS'}
ERRORS = {'AccessDenied', 'AccessDeniedException', 'UnauthorizedOperation', 'UnauthorizedException',
          'ForbiddenException', 'ExpiredToken', 'ExpiredTokenException', 'InvalidClientTokenId',
          'ResourceNotFoundException', 'NotFoundException', 'TrailNotFoundException',
          'Throttling', 'ThrottlingException', 'TooManyRequestsException', 'ValidationException',
          'UnsupportedOperationException', 'OperationNotPermittedException'}
AMPLIFY_JOB_STATES = re.compile(r'CREATED|PENDING|PROVISIONING|RUNNING|FAILED|SUCCEED|CANCELLING|CANCELLED')
AMPLIFY_DOMAIN_STATES = re.compile(
    r'PENDING_VERIFICATION|IN_PROGRESS|AVAILABLE|IMPORTING_CUSTOM_CERTIFICATE|PENDING_DEPLOYMENT|'
    r'AWAITING_APP_CNAME|FAILED|CREATING|REQUESTING_CERTIFICATE|UPDATING|UPDATE_COMPLETE|UPDATE_FAILED'
)
HOSTNAME = re.compile(r'[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+')
AMPLIFY_JOB_FIELDS = '{id:jobId,status:status,type:jobType,commit:commitId,commit_time:commitTime,start:startTime,end:endTime}'


def utc():
    return datetime.now(timezone.utc).replace(microsecond=0)


def ref(value):
    """Use the same identifier fingerprint as the local historical audit."""
    return hashlib.sha256(value.encode()).hexdigest()[:16] if isinstance(value, str) and value else None


def token(value, pattern):
    return value if isinstance(value, str) and pattern.fullmatch(value) else None


def enum(value):
    return value if isinstance(value, str) and value in STATES else None


def number(value):
    return value if type(value) in (int, float) else None


def flag(value):
    return value if isinstance(value, bool) else None


def qualifier(value):
    return token(value, VERSION) or {'alias_ref': ref(value)}


def action(value):
    parts = value.split(':', 5) if isinstance(value, str) else []
    service = parts[2] if len(parts) == 6 else None
    return {'ref': ref(value), 'service': service if service in
            {'sns', 'lambda', 'autoscaling', 'ec2', 'ssm', 'aiops', 'events'} else None}


class Collector:
    def __init__(self, runner=subprocess.run):
        self.runner = runner
        self.checks = []
        self.result = {'schema': 'dentomic-cloudshell-evidence-v1', 'account': ACCOUNT,
                       'region': REGION, 'started_utc': utc().isoformat(), 'checks': self.checks}

    def record(self, name, status, reason):
        self.checks.append({'check': name, 'utc': utc().isoformat(), 'status': status, 'reason': reason})

    def call(self, name, operation, projection, *args, region=REGION):
        row = {'check': name, 'utc': utc().isoformat(), 'method': 'aws ' + ' '.join(operation),
               'projection': projection, 'region': region}
        self.checks.append(row)
        command = ['aws', *operation, *args, '--region', region, '--output', 'json',
                   '--no-cli-pager', '--no-cli-auto-prompt', '--cli-connect-timeout', '10',
                   '--cli-read-timeout', '25', '--query', projection]
        env = {k: v for k, v in os.environ.items() if not k.startswith('AWS_ENDPOINT_URL')
               and k not in ('AWS_PROFILE', 'AWS_DEFAULT_PROFILE', 'AWS_CLI_HISTORY_FILE')}
        env.update(AWS_PAGER='', AWS_CLI_AUTO_PROMPT='off', AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true',
                   AWS_CONFIG_FILE='/dev/null', AWS_DATA_PATH='')
        try:
            proc = self.runner(command, env=env, capture_output=True, text=True, timeout=120)
            if proc.returncode:
                match = re.search(r'\(([A-Za-z]+)\) when calling', proc.stderr)
                code = match[1] if match and match[1] in ERRORS else 'AWS CLI command failed'
                row.update(status='unsuccessful', reason=code)
                return None
            data = json.loads(proc.stdout, parse_constant=lambda _: None)
        except (OSError, subprocess.TimeoutExpired, ValueError):
            row.update(status='unsuccessful', reason='CLI unavailable, timed out, or returned invalid JSON')
            return None
        row['status'] = 'collected'
        return data

    def verify(self):
        region_values = {os.environ[k] for k in ('AWS_REGION', 'AWS_DEFAULT_REGION') if os.environ.get(k)}
        if region_values != {REGION}:
            self.record('cloudshell.region', 'aborted', 'Open CloudShell in London without overriding its region variables')
            return False
        identity = self.call('identity', ('sts', 'get-caller-identity'), '{account:Account}')
        if not isinstance(identity, dict) or identity.get('account') != ACCOUNT:
            self.record('account.guard', 'aborted', 'Expected member account could not be verified')
            return False
        self.result['identity_verified'] = True
        return True

    def discover(self, stack):
        if stack:
            candidates = [stack]
        else:
            rows = self.call('stack.inventory', ('cloudformation', 'list-stacks'),
                             "StackSummaries[?StackStatus!='DELETE_COMPLETE'].StackId")
            candidates = [item for item in (rows or []) if isinstance(item, str) and
                          item.startswith(f'arn:aws:cloudformation:{REGION}:{ACCOUNT}:stack/')]
        matches = []
        for candidate in candidates:
            rows = self.call('stack.resources.' + ref(candidate), ('cloudformation', 'list-stack-resources'),
                             'StackResourceSummaries[].{logical:LogicalResourceId,physical:PhysicalResourceId,type:ResourceType}',
                             '--stack-name', candidate)
            roles = {k: [] for k in ROLES}
            for item in rows or []:
                if item['type'] != 'AWS::Lambda::Function':
                    continue
                for role in ROLES:
                    physical = item['physical']
                    if (re.fullmatch(rf'{role}(?:[0-9A-F]{{8}})?', item['logical'], re.I)
                            and isinstance(physical, str) and re.fullmatch(r'[A-Za-z0-9_-]{1,64}', physical)):
                        roles[role].append(physical)
            if all(len(values) == 1 for values in roles.values()):
                matches.append((candidate, rows, {key: value[0] for key, value in roles.items()}))
        if len(matches) != 1:
            self.record('application.stack', 'unresolved', 'Expected one stack with four distinct CDK function constructs. Use --stack if ambiguous')
            return [], {}
        selected, resources, names = matches[0]
        if len(set(names.values())) != 4:
            self.record('application.stack', 'unresolved', 'Duplicate function association')
            return [], {}
        self.result['stack_ref'] = ref(selected)
        return resources, names

    def lambda_metadata(self, names):
        result = {}
        for role, name in names.items():
            versions = self.call('lambda.versions.' + role, ('lambda', 'list-versions-by-function'),
                                 'Versions[].{v:Version,d:CodeSha256,t:LastModified}', '--function-name', name)
            aliases = self.call('lambda.aliases.' + role, ('lambda', 'list-aliases'),
                                'Aliases[].{name:Name,p:FunctionVersion,w:RoutingConfig.AdditionalVersionWeights}',
                                '--function-name', name)
            result[role] = {
                'function_ref': ref(name),
                'versions': None if versions is None else [
                    {'version': token(row['v'], VERSION), 'code_sha256': token(row['d'], re.compile(r'[A-Za-z0-9+/]{43}=')),
                     'last_modified': token(row['t'], STAMP)} for row in versions],
                'aliases': None if aliases is None else [
                    {'alias_ref': ref(row['name']), 'primary': token(row['p'], VERSION),
                     'secondary_weights': {v: number(w) for v, w in (row['w'] or {}).items() if token(v, VERSION)},
                     'primary_weight': round(1 - sum((row['w'] or {}).values()), 12)} for row in aliases],
            }
        self.result['lambda'] = result

    def target(self, value, names):
        value = value or ''
        if value.startswith('arn:aws:apigateway:'):
            match = re.search(r'/functions/(arn:aws:lambda:[^/]+)/invocations$', value)
            value = match[1] if match else value
        match = LAMBDA_ARN.fullmatch(value)
        if not match:
            return {'target_ref': ref(value), 'classification': 'unmatched'}
        name, target_qualifier = match.groups()
        return {'function_ref': ref(name),
                'role': next((role for role, function in names.items() if function == name), None),
                'qualifier': qualifier(target_qualifier or '$LATEST')}

    def routes(self, resources, names):
        apis = []
        for resource in resources:
            if resource['type'] != 'AWS::ApiGatewayV2::Api' or not resource['physical']:
                continue
            api = resource['physical']
            stamp = ref(api)
            stages = self.call('api.stages.' + stamp, ('apigatewayv2', 'get-stages'),
                               'Items[].{stage:StageName,deployment:DeploymentId,auto:AutoDeploy,updated:LastUpdatedDate}',
                               '--api-id', api)
            deployments = self.call('api.deployments.' + stamp, ('apigatewayv2', 'get-deployments'),
                                    'Items[].{id:DeploymentId,state:DeploymentStatus,time:CreatedDate}', '--api-id', api)
            routes = self.call('api.routes.' + stamp, ('apigatewayv2', 'get-routes'),
                               'Items[].{route:RouteKey,target:Target,auth:AuthorizationType}', '--api-id', api)
            integrations = self.call('api.integrations.' + stamp, ('apigatewayv2', 'get-integrations'),
                                     'Items[].{id:IntegrationId,uri:IntegrationUri}', '--api-id', api)
            by_id = {'integrations/' + row['id']: row['uri'] for row in integrations or []}
            dep = {row['id']: row for row in deployments or []}
            apis.append({
                'api_ref': stamp,
                'stages': None if stages is None else [
                    {'stage_ref': ref(row['stage']), 'default_stage': row['stage'] == '$default',
                     'deployment_ref': ref(row['deployment']), 'auto_deploy': flag(row['auto']),
                     'deployment_state': enum(dep.get(row['deployment'], {}).get('state')),
                     'deployment_created': token(dep.get(row['deployment'], {}).get('time'), STAMP),
                     'stage_updated': token(row['updated'], STAMP)} for row in stages],
                'current_routes': None if routes is None else [
                    {'route_ref': ref(row['route']), 'known_route': token(row['route'], KNOWN_ROUTE),
                     'auth': enum(row['auth']), 'integration_ref': ref(row['target']),
                     'lambda_target': self.target(by_id.get(row['target']), names)} for row in routes],
            })
        self.result['api_gateway'] = apis
        if not apis:
            self.record('api.scope', 'unresolved', 'No HTTP API identified in the selected stack')
        if 'ai' in names:
            rows = self.call('lambda.function_urls.ai', ('lambda', 'list-function-url-configs'),
                             'FunctionUrlConfigs[].{arn:FunctionArn,auth:AuthType,mode:InvokeMode,updated:LastModifiedTime}',
                             '--function-name', names['ai'])
            self.result['ai_function_urls'] = None if rows is None else [
                {'target': self.target(item['arn'], names), 'auth': enum(item['auth']),
                 'mode': enum(item['mode']), 'updated': token(item['updated'], STAMP)} for item in rows]

    def metrics(self, label, namespace, metric, primary, resource, start, end):
        rows = self.call(label + '.series', ('cloudwatch', 'list-metrics'), 'Metrics[].Dimensions',
                         '--namespace', namespace, '--metric-name', metric, '--dimensions', f'Name={primary},Value={resource}')
        if rows == []:
            self.record(label, 'no_series', 'No attributable metric series discovered')
        output = []
        allowed = {'AWS/Lambda': {'FunctionName', 'Resource', 'ExecutedVersion'},
                   'AWS/Events': {'RuleName', 'EventBusName'},
                   'AWS/Scheduler': {'ScheduleGroup'}}[namespace]
        for i, dimensions in enumerate(rows or []):
            dims = {entry['Name']: entry['Value'] for entry in dimensions}
            if not set(dims) <= allowed or dims.get(primary) != resource:
                continue
            stats = self.call(label + '.sum.' + str(i), ('cloudwatch', 'get-metric-statistics'),
                              'Datapoints[].Sum', '--namespace', namespace, '--metric-name', metric,
                              '--dimensions', *(f'Name={k},Value={v}' for k, v in dims.items()),
                              '--start-time', start, '--end-time', end, '--period', '3600', '--statistics', 'Sum')
            summary = {'datapoints': None if stats is None else len(stats),
                       'sum': sum(stats) if stats else None}
            if namespace == 'AWS/Lambda':
                routed = dims.get('Resource')
                summary.update(executed_version=token(dims.get('ExecutedVersion'), VERSION),
                               resource_kind='function_aggregate' if not routed else 'resource',
                               resource_qualifier=qualifier(routed.split(':', 1)[1])
                               if routed and ':' in routed else None)
            elif namespace == 'AWS/Events':
                summary['bus_ref'] = ref(dims.get('EventBusName'))
            else:
                summary['schedule_group_ref'] = ref(dims.get('ScheduleGroup'))
            output.append(summary)
        return None if rows is None else output

    def schedules(self, resources, names, start, end):
        result = []
        for row in resources:
            if not row['physical'] or not re.search(r'purge|cleanup', row['logical'], re.I):
                continue
            name, kind = row['physical'], row['type']
            label = 'purge.schedule.' + ref(name)
            if kind == 'AWS::Events::Rule':
                rule = self.call(label, ('events', 'describe-rule'),
                                 '{state:State,schedule:ScheduleExpression,bus:EventBusName}', '--name', name)
                if rule is None:
                    continue
                args = ['--rule', name]
                if rule['bus']:
                    args += ['--event-bus-name', rule['bus']]
                targets = self.call(label + '.targets', ('events', 'list-targets-by-rule'),
                                    'Targets[].{arn:Arn,retry:RetryPolicy.MaximumRetryAttempts,age:RetryPolicy.MaximumEventAgeInSeconds,dlq:DeadLetterConfig.Arn!=`null`}',
                                    *args)
                result.append({
                    'rule_ref': ref(name), 'bus_ref': ref(rule['bus']), 'state': enum(rule['state']),
                    'schedule': token(rule['schedule'], SCHEDULE), 'time_zone': 'UTC',
                    'targets': None if targets is None else [
                        {'lambda_target': self.target(item['arn'], names), 'max_retries': number(item['retry']),
                         'max_event_age_seconds': number(item['age']), 'dead_letter_configured': flag(item['dlq'])}
                        for item in targets],
                    'metrics': {metric: self.metrics(label + '.' + metric, 'AWS/Events', metric,
                                                     'RuleName', name, start, end)
                                for metric in ('TriggeredRules', 'Invocations', 'FailedInvocations',
                                               'InvocationAttempts', 'SuccessfulInvocationAttempts',
                                               'RetryInvocationAttempts', 'InvocationsSentToDLQ')},
                })
            elif kind == 'AWS::Scheduler::Schedule':
                inventory = self.call(label + '.lookup', ('scheduler', 'list-schedules'),
                                      'Schedules[].{name:Name,group:GroupName,arn:Arn}')
                matches = [item for item in inventory or [] if name in (item['name'], item['arn'])]
                if len(matches) != 1:
                    self.record(label, 'unresolved', 'Scheduler name and group could not be uniquely resolved')
                    continue
                item = matches[0]
                rule = self.call(label, ('scheduler', 'get-schedule'),
                                 '{state:State,expr:ScheduleExpression,tz:ScheduleExpressionTimezone,mode:FlexibleTimeWindow.Mode,target:Target.Arn,retry:Target.RetryPolicy.MaximumRetryAttempts,age:Target.RetryPolicy.MaximumEventAgeInSeconds,dlq:Target.DeadLetterConfig.Arn!=`null`}',
                                 '--name', item['name'], '--group-name', item['group'])
                if rule is None:
                    continue
                result.append({
                    'schedule_ref': ref(name), 'group_ref': ref(item['group']), 'state': enum(rule['state']),
                    'schedule': token(rule['expr'], re.compile(r'(?:cron|rate|at)\([A-Za-z0-9 :*,/?#-]{1,100}\)')),
                    'time_zone': token(rule['tz'], re.compile(r'UTC|[A-Za-z_]+(?:/[A-Za-z_+-]+)+')),
                    'flexible_window': rule['mode'] if rule['mode'] in ('OFF', 'FLEXIBLE') else None,
                    'target': self.target(rule['target'], names), 'max_retries': number(rule['retry']),
                    'max_event_age_seconds': number(rule['age']), 'dead_letter_configured': flag(rule['dlq']),
                    'metric_scope': 'schedule group, may include other schedules',
                    'metrics': {metric: self.metrics(label + '.' + metric, 'AWS/Scheduler', metric,
                                                     'ScheduleGroup', item['group'], start, end)
                                for metric in ('InvocationAttemptCount', 'TargetErrorCount',
                                               'InvocationDroppedCount')},
                })
        self.result['purge_schedules'] = result
        if not result:
            self.record('purge.schedules', 'unresolved', 'No purge schedule configuration verified in the selected stack')

    def logging(self, names):
        rows = self.call('logs.retention', ('logs', 'describe-log-groups'),
                         'logGroups[].{name:logGroupName,days:retentionInDays,class:logGroupClass,created:creationTime}')
        groups = None if rows is None else [
            {'log_group_ref': ref(row['name']), 'class': enum(row['class']), 'created_epoch_ms': number(row['created']),
             'lambda_role': next((role for role, name in names.items()
                                  if row['name'] == '/aws/lambda/' + name), None)}
            for row in rows if row['days'] is None]
        scanned = {ref(row['name']): row['days'] for row in rows or []}
        self.result['log_retention'] = {
            'groups_scanned': None if rows is None else len(rows),
            'historical_missing_groups': [
                {'log_group_ref': key, 'current_state': (
                    'inaccessible' if rows is None else 'not_in_current_inventory' if key not in scanned
                    else 'still_without_retention' if scanned[key] is None else 'retention_configured'),
                 'retention_days': number(scanned.get(key))} for key in HISTORICAL_LOG_REFS],
            'current_missing_count': None if groups is None else len(groups), 'without_retention': groups,
        }

    def trails(self):
        rows = self.call('cloudtrail.inventory', ('cloudtrail', 'list-trails'),
                         'Trails[].{arn:TrailARN,home:HomeRegion}')
        results = []
        for row in rows or []:
            arn, home = row['arn'], row['home']
            stamp = ref(arn)
            if not stamp:
                continue
            trail = {'trail_ref': stamp, 'home_region': token(home, REGION_PATTERN)}
            results.append(trail)
            if home != REGION:
                self.record('cloudtrail.' + stamp, 'skipped', 'Trail home region is outside the London-only collection')
                continue
            config = self.call('cloudtrail.config.' + stamp, ('cloudtrail', 'get-trail'),
                               'Trail.{multi:IsMultiRegionTrail,org:IsOrganizationTrail,global:IncludeGlobalServiceEvents,validation:LogFileValidationEnabled,bucket:S3BucketName!=`null`,key:KmsKeyId!=`null`,cloudwatch:CloudWatchLogsLogGroupArn!=`null`}',
                               '--name', arn)
            status = self.call('cloudtrail.status.' + stamp, ('cloudtrail', 'get-trail-status'),
                               '{logging:IsLogging,latest:LatestDeliveryTime,error:LatestDeliveryError!=`null` && LatestDeliveryError!=\'\'}',
                               '--name', arn)
            selectors = self.call('cloudtrail.selectors.' + stamp, ('cloudtrail', 'get-event-selectors'),
                                  '{basic:EventSelectors[].{access:ReadWriteType,management:IncludeManagementEvents,data:length(DataResources || `[]`),excluded_management_source_count:length(ExcludeManagementEventSources || `[]`)},advanced:AdvancedEventSelectors[].{fields:length(FieldSelectors || `[]`),category_test_count:length(FieldSelectors[?Field==\'eventCategory\'] || `[]`)}}',
                                  '--trail-name', arn)
            trail['configuration'] = None if config is None else {
                k: flag(config.get(k)) for k in ('multi', 'org', 'global', 'validation', 'bucket', 'key', 'cloudwatch')}
            trail['logging_status'] = None if status is None else {
                'logging': flag(status['logging']), 'latest_delivery': token(status['latest'], STAMP),
                'delivery_error_present': flag(status['error'])}
            trail['selectors'] = None if selectors is None else {
                'basic': [{'access': enum(s['access']), 'management': flag(s['management']),
                           'data_selector_count': number(s['data']),
                           'excluded_management_source_count': number(s['excluded_management_source_count'])}
                          for s in selectors['basic'] or []],
                'advanced': [{'field_count': number(s['fields']), 'event_category_test_count': number(s['category_test_count'])}
                             for s in selectors['advanced'] or []]}
        self.result['cloudtrail'] = None if rows is None else results

    def alarms_and_topics(self, resources):
        alarms = []
        topics = {f"arn:aws:sns:{REGION}:{ACCOUNT}:{row['physical']}"
                  for row in resources if row['type'] == 'AWS::SNS::Topic' and row['physical']
                  and ':' not in row['physical']}
        topics.update(row['physical'] for row in resources
                      if row['type'] == 'AWS::SNS::Topic' and row['physical'] and ':' in row['physical'])
        for row in resources:
            if (row['type'] != 'AWS::CloudWatch::Alarm' or not row['physical']
                    or (ref(row['physical']) != HISTORICAL_ALARM_REF
                        and not re.search(r'purge|cleanup', row['logical'], re.I))):
                continue
            name = row['physical']
            projection = '{metric:MetricAlarms[].{state:StateValue,at:StateUpdatedTimestamp,enabled:ActionsEnabled,alarm:AlarmActions,ok:OKActions,insufficient:InsufficientDataActions},composite:CompositeAlarms[].{state:StateValue,at:StateUpdatedTimestamp,enabled:ActionsEnabled,alarm:AlarmActions,ok:OKActions,insufficient:InsufficientDataActions}}'
            data = self.call('purge.alarm.' + ref(name), ('cloudwatch', 'describe-alarms'), projection,
                             '--alarm-names', name, '--alarm-types', 'MetricAlarm', 'CompositeAlarm')
            for item in (data or {}).get('metric', []) + (data or {}).get('composite', []):
                actions = {k: [action(arn) for arn in item[k] or []] for k in ('alarm', 'ok', 'insufficient')}
                topics.update(arn for k in actions for arn in item[k] or [] if isinstance(arn, str) and ':sns:' in arn)
                alarms.append({'alarm_ref': ref(name), 'state': enum(item['state']),
                               'state_updated': token(item['at'], STAMP), 'actions_enabled': flag(item['enabled']),
                               'actions': actions})
        self.result['purge_alarms'] = {'historical_alarm_ref': HISTORICAL_ALARM_REF, 'current': alarms}
        if not alarms:
            self.record('purge.alarms', 'unresolved', 'No purge or cleanup alarm verified in the selected stack')
        subscriptions = []
        for arn in sorted(topics):
            if not re.fullmatch(rf'arn:aws:sns:{REGION}:{ACCOUNT}:[A-Za-z0-9_.-]+', arn):
                self.record('sns.' + ref(arn), 'skipped', 'Topic is outside the authorised account or region')
                continue
            projection = "Subscriptions[].{protocol:Protocol,status:SubscriptionArn=='PendingConfirmation' && 'pending' || SubscriptionArn=='Deleted' && 'deleted' || starts_with(SubscriptionArn || '', 'arn:') && 'confirmed' || 'unknown'}"
            data = self.call('sns.subscriptions.' + ref(arn), ('sns', 'list-subscriptions-by-topic'),
                             projection, '--topic-arn', arn)
            accepted = {'http', 'https', 'email', 'email-json', 'sms', 'sqs', 'application', 'lambda', 'firehose'}
            grouped = Counter((item['protocol'] if item['protocol'] in accepted else 'other',
                               item['status'] if item['status'] in {'pending', 'deleted', 'confirmed'} else 'unknown')
                              for item in data or [])
            subscriptions.append({'topic_ref': ref(arn), 'recipient_details': 'excluded',
                                  'counts': None if data is None else [
                                      {'protocol': pair[0], 'status': pair[1], 'count': count}
                                      for pair, count in sorted(grouped.items())]})
        self.result['sns_subscriptions'] = subscriptions
        if not topics:
            self.record('sns.scope', 'unresolved', 'No topic found in the selected stack or purge alarm actions')

    @staticmethod
    def amplify_job(item):
        return {
            'job_id': token(item['id'], re.compile(r'[0-9]{1,255}')),
            'status': token(item['status'], AMPLIFY_JOB_STATES),
            'type': token(item['type'], re.compile(r'RELEASE|RETRY|MANUAL|WEB_HOOK')),
            'commit_id': token(item['commit'], re.compile(r'[0-9a-fA-F]{40}|[0-9a-fA-F]{64}')),
            'commit_utc': token(item['commit_time'], STAMP), 'start_utc': token(item['start'], STAMP),
            'end_utc': token(item['end'], STAMP),
        }

    def amplify_branch(self, read, app_id, branch, settings):
        branch_ref = ref(branch)
        rows = read('jobs.' + branch_ref, 'list-jobs', 'jobSummaries[].' + AMPLIFY_JOB_FIELDS,
                    '--app-id', app_id, '--branch-name=' + branch, '--max-items', '50')
        recent = None if rows is None else sorted(
            (self.amplify_job(item) for item in rows), key=lambda item: int(item['job_id'] or 0), reverse=True)
        successful = next((item for item in recent or [] if item['status'] == 'SUCCEED'), None)
        branch_result = {
            'branch_ref': branch_ref, 'job_history_limit': 50,
            'stage': token(settings.get('stage'), re.compile(r'PRODUCTION|BETA|DEVELOPMENT|EXPERIMENTAL|PULL_REQUEST')),
            'auto_build': flag(settings.get('build')), 'basic_auth_enabled': flag(settings.get('auth')),
            'pull_request_preview': flag(settings.get('preview')), 'performance_mode': flag(settings.get('performance')),
            'latest_job': recent[0] if recent else None, 'latest_successful_job': successful,
            'recent_failed_jobs': None if recent is None else [item for item in recent if item['status'] == 'FAILED'],
        }
        if not successful:
            self.record('amplify.successful_job.' + branch_ref, 'unresolved',
                        'No successful job found in the bounded job history')
        detail_jobs = {item['job_id'] for item in (branch_result['latest_job'], successful)
                       if item and item['job_id']}
        detail_jobs.update(item['job_id'] for item in (branch_result['recent_failed_jobs'] or [])[:5] if item['job_id'])
        steps = {}
        for job in sorted(detail_jobs, key=int):
            items = read('job_steps.' + branch_ref + '.' + job, 'get-job',
                         "job.steps[].{name:stepName,state:status,start:startTime,end:endTime,artifact_available:artifactsUrl!=`null` && artifactsUrl!=''}",
                         '--app-id', app_id, '--branch-name=' + branch, '--job-id', job)
            steps[job] = None if items is None else [
                {'step': token(item['name'], re.compile(r'BUILD|DEPLOY|VERIFY|PROVISION|TEST')),
                 'status': token(item['state'], AMPLIFY_JOB_STATES),
                 'start_utc': token(item['start'], STAMP), 'end_utc': token(item['end'], STAMP),
                 'artifact_available': flag(item['artifact_available'])} for item in items]
        branch_result['steps_by_job'] = steps
        if successful and successful['job_id']:
            ids = read('artifacts.' + branch_ref, 'list-artifacts', 'artifacts[].artifactId',
                       '--app-id', app_id, '--branch-name=' + branch, '--job-id', successful['job_id'])
            branch_result['test_artifact_refs'] = None if ids is None else [ref(item) for item in ids if ref(item)]
        return branch_result

    def amplify(self, domain, region, expected_app=None, expected_branch=None):
        def read(label, operation, projection, *args):
            return self.call('amplify.' + label, ('amplify', operation), projection, *args, region=region)

        apps = read('inventory', 'list-apps',
                    'apps[].{name:name,id:appId,arn:appArn,platform:platform,updated:updateTime,repo:repository!=\'\' && repository!=`null`,prod:productionBranch.branchName,autocreate:enableAutoBranchCreation,autobuild:enableBranchAutoBuild,autodelete:enableBranchAutoDeletion,auth:enableBasicAuth,cache:cacheConfig.type}')
        result = {'requested_domain': domain, 'hosting_region': region, 'matches': [] if apps is not None else None}
        self.result['amplify'] = result
        for app in apps or []:
            if expected_app and app.get('name') != expected_app:
                continue
            app_id = token(app['id'], re.compile(r'd[a-z0-9]{1,19}'))
            if not app_id or app['arn'] != f'arn:aws:amplify:{region}:{ACCOUNT}:apps/{app_id}':
                self.record('amplify.app_scope', 'unresolved', 'App ARN did not match the verified account and selected region')
                continue
            domains = read('domains.' + app_id, 'list-domain-associations',
                           'domainAssociations[].{name:domainName,state:domainStatus,update:updateStatus,auto:enableAutoSubDomain,cert:certificate.type,custom:certificate.customCertificateArn,mappings:subDomains[].{prefix:subDomainSetting.prefix,branch:subDomainSetting.branchName,verified:verified}}',
                           '--app-id', app_id)
            relevant = [item for item in domains or [] if isinstance(item['name'], str) and
                        (domain == item['name'].lower().rstrip('.') or
                         domain.endswith('.' + item['name'].lower().rstrip('.')))]
            if not relevant:
                continue
            branches = read('branches.' + app_id, 'list-branches',
                            'branches[].{name:branchName,stage:stage,build:enableAutoBuild,auth:enableBasicAuth,preview:enablePullRequestPreview,performance:enablePerformanceMode}',
                            '--app-id', app_id)
            settings = {item['name']: item for item in branches or []}
            targets = set()
            screened_domains = []
            for item in relevant:
                base = item['name'].lower().rstrip('.')
                mappings = []
                for mapping in item['mappings'] or []:
                    prefix = mapping['prefix'] or ''
                    hostname = prefix.lower() + '.' + base if prefix else base
                    if domain == hostname or domain == base:
                        branch = mapping['branch']
                        if isinstance(branch, str) and branch:
                            targets.add(branch)
                        mappings.append({'host_ref': ref(hostname), 'exact_requested_host': domain == hostname,
                                         'branch_ref': ref(branch), 'verified': flag(mapping['verified'])})
                screened_domains.append({
                    'association_ref': ref(base), 'status': token(item['state'], AMPLIFY_DOMAIN_STATES),
                    'update_status': token(item['update'], AMPLIFY_DOMAIN_STATES), 'auto_subdomains': flag(item['auto']),
                    'certificate_type': token(item['cert'], re.compile(r'AMPLIFY_MANAGED|CUSTOM')),
                    'custom_certificate_ref': ref(item['custom']), 'mappings': mappings,
                })
            result['matches'].append({
                'app_id': app_id, 'production_branch_ref': ref(app['prod']), 'domains': screened_domains,
                'configuration': {
                    'platform': token(app['platform'], re.compile(r'WEB|WEB_DYNAMIC|WEB_COMPUTE')),
                    'repository_connected': flag(app['repo']), 'updated_utc': token(app['updated'], STAMP),
                    'auto_branch_creation': flag(app['autocreate']), 'branch_auto_build': flag(app['autobuild']),
                    'auto_branch_deletion': flag(app['autodelete']), 'basic_auth_enabled': flag(app['auth']),
                    'cache_mode': token(app['cache'], re.compile(r'AMPLIFY_MANAGED|AMPLIFY_MANAGED_NO_COOKIES')),
                },
                'mapped_branches': [self.amplify_branch(read, app_id, branch, settings.get(branch, {}))
                                    for branch in sorted(targets)],
            })
        exact = sum(mapping['exact_requested_host'] for app in result['matches'] or []
                    for association in app['domains'] for mapping in association['mappings'])
        if exact != 1:
            self.record('amplify.production_mapping', 'unresolved',
                        'Expected one exact host mapping. Confirm the production hostname and Amplify region.')
        elif expected_branch and not any(
            mapping['exact_requested_host'] and mapping['branch_ref'] == ref(expected_branch)
            for app in result['matches'] for association in app['domains'] for mapping in association['mappings']
        ):
            self.record('amplify.expected_branch', 'unresolved',
                        'The exact production host did not map to the expected branch')

    def collect(self, stack, days, amplify_domain=None, amplify_region=REGION,
                amplify_only=False, amplify_app=None, amplify_branch=None):
        if not self.verify():
            return 2
        if amplify_only:
            self.result['scope'] = 'amplify supplemental evidence'
            self.amplify(amplify_domain, amplify_region, amplify_app, amplify_branch)
            return int(any(row['status'] in {'unresolved', 'unsuccessful'} for row in self.checks))
        resources, names = self.discover(stack)
        end = utc() - timedelta(minutes=15)
        start = (end - timedelta(days=days)).isoformat()
        end = end.isoformat()
        self.result['metrics_window'] = {'start_utc': start, 'end_utc_exclusive': end,
                                         'statistic': 'Sum', 'period_seconds': 3600,
                                         'attribution': 'Series can overlap. Missing datapoints do not establish zero activity.'}
        if names:
            self.lambda_metadata(names)
            self.routes(resources, names)
            self.schedules(resources, names, start, end)
            self.alarms_and_topics(resources)
            self.result['lambda_invocation_metrics'] = {
                role: self.metrics('lambda.invocations.' + role, 'AWS/Lambda', 'Invocations',
                                   'FunctionName', name, start, end) for role, name in names.items()}
        self.logging(names)
        self.trails()
        if amplify_domain:
            self.amplify(amplify_domain, amplify_region, amplify_app, amplify_branch)
        return int(not names or any(row['status'] in {'unresolved', 'unsuccessful'} for row in self.checks))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stack', help='Production application stack name, if known')
    parser.add_argument('--days', type=int, choices=range(1, 15), default=7, metavar='1-14')
    parser.add_argument('--amplify-domain', default='dentomic.co.uk', help='Exact public production hostname')
    parser.add_argument('--amplify-region', default=REGION, help='Explicit Amplify hosting region, if different from London')
    parser.add_argument('--amplify-app', help='Require the exact Amplify application name')
    parser.add_argument('--amplify-branch', help='Check that the exact production host maps to this branch')
    parser.add_argument('--amplify-only', action='store_true', help='Collect only supplemental Amplify evidence')
    parser.add_argument('--output', type=Path, default=Path.home() / 'dentomic-cloudshell-evidence.json')
    args = parser.parse_args()
    if args.stack and not re.fullmatch(r'[A-Za-z][A-Za-z0-9-]{0,127}', args.stack):
        parser.error('Supply only the CloudFormation stack name')
    if not HOSTNAME.fullmatch(args.amplify_domain) or not REGION_PATTERN.fullmatch(args.amplify_region):
        parser.error('Supply a lowercase public Amplify hostname and valid AWS region')
    collector = Collector()
    os.umask(0o077)
    try:
        with args.output.open('x', encoding='utf-8') as output:
            try:
                result = collector.collect(args.stack, args.days, args.amplify_domain, args.amplify_region,
                                           args.amplify_only, args.amplify_app, args.amplify_branch)
            except (ValueError, KeyError, TypeError, AttributeError):
                collector.record('collector', 'unsuccessful', 'Unexpected response shape; partial screened evidence retained')
                result = 1
            collector.result['finished_utc'] = utc().isoformat()
            json.dump(collector.result, output, indent=2, allow_nan=False)
            output.write('\n')
    except OSError:
        parser.exit(2, 'Cannot write evidence. Use a new output filename in your CloudShell home.\n')
    print('Screened evidence file: ' + str(args.output))
    print('Review checks and unresolved items before interpreting results.')
    return result


if __name__ == '__main__':
    raise SystemExit(main())
