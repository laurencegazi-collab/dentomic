"""Configuration-only audit for the authorised Dentomic AWS Identity Center role."""

import argparse
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess


PROFILE = 'dentomic-audit'
ACCOUNT = '797205944334'
ROLE = 'AWSReservedSSO_DentomicComplianceAudit'
PRIMARY = 'eu-west-2'
ROOT = Path(__file__).resolve().parents[1]
REGION = re.compile(r'(?:[a-z]{2}(?:-[a-z]+)+)-\d{1,2}')
NAME = re.compile(r'[A-Za-z0-9/][A-Za-z0-9._/#-]{0,511}')
PROFILE_ID = re.compile(r'(?:eu|us|apac|global)\.[a-z0-9][a-z0-9._:-]{0,119}')
ARN = re.compile(r'arn:aws:[a-z0-9-]+:[a-z0-9-]*:\d{0,12}:[A-Za-z0-9][A-Za-z0-9/_.:#*+=@-]{0,511}')
STAMP = re.compile(r'20\d\d-\d\d-\d\d[T ][\d:.+-]+Z?')
SCHEDULE = re.compile(r'(?:cron|rate)\([0-9A-Za-z */?,#LW-]{1,100}\)')
AWS_TYPE = re.compile(r'AWS::[A-Za-z0-9]+::[A-Za-z0-9]+')
ENUM = {
    'Enabled', 'Disabled', 'Suspended', 'ENABLED', 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS',
    'DISABLED', 'ACTIVE', 'INACTIVE', 'SYSTEM_DEFINED', 'APPLICATION', 'ENABLING', 'DISABLING',
    'REGIONAL', 'GLOBAL', 'AES256', 'aws:kms', 'aws:kms:dsse', 'KMS', 'AES-256',
    'PROVISIONED', 'PAY_PER_REQUEST', 'STANDARD', 'STANDARD_INFREQUENT_ACCESS', 'DELIVERY',
    'AWS_OWNED_KMS_KEY', 'AWS_MANAGED_KMS_KEY', 'CUSTOMER_MANAGED_KMS_KEY',
    'USER', 'SYSTEM', 'AWS_BACKUP', 'AVAILABLE', 'CREATING', 'DELETED', 'NOT_APPLICABLE',
    'ReadOnly', 'WriteOnly', 'All', 'CLOUDWATCH_METRIC', 'COMPOSITE', 'OK', 'ALARM',
    'INSUFFICIENT_DATA', 'EXPLICIT_DENY', 'SINGLE_DESTINATION', 'MULTIPLE_DESTINATIONS',
    'ALL', 'DynamoDB', 'S3', 'EBS', 'EC2', 'RDS', 'EFS', 'Aurora', 'Storage Gateway',
}
ABSENT = {
    'NoSuchLifecycleConfiguration', 'ReplicationConfigurationNotFoundError',
    'ServerSideEncryptionConfigurationNotFoundError', 'NoSuchPublicAccessBlockConfiguration',
    'NoSuchCORSConfiguration',
}
MASKED_FIELDS = {
    'Name', 'Id', 'Arn', 'Kms', 'Destination', 'Destinations', 'Source', 'Target', 'Rule', 'Prefix', 'Topic',
    'Role', 'LogGroup', 'Bucket', 'Alarm', 'Stack', 'Table', 'Profile', 'Key', 'Vault', 'Bus',
}


def alias(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()[:16]


def screen(value, key=''):
    """Keep only preselected, typed configuration fields and pseudonymise references."""
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, list):
        parts = [screen(item, key) for item in value]
        return sorted(parts, key=lambda item: json.dumps(item, sort_keys=True))
    if isinstance(value, dict):
        return {k: screen(v, k) for k, v in value.items()}
    if not isinstance(value, str):
        return '[excluded]'
    if key in MASKED_FIELDS:
        # Preserve destination service/region hints without resource names.
        arn = value.split(':', 5)
        if key in {'Destination', 'Destinations', 'Target'} and ARN.fullmatch(value):
            return {'service': arn[2], 'region': arn[3] or None,
                    'same_account': (arn[4] == ACCOUNT) if arn[4] else None, 'ref': alias(value)}
        return alias(value)
    if key == 'Region' and (REGION.fullmatch(value) or value in {'EU', 'US'}):
        return value
    if key == 'Schedule' and SCHEDULE.fullmatch(value):
        return value
    if key in {'At', 'Updated', 'Created', 'Earliest', 'Latest', 'Expires'} and STAMP.fullmatch(value):
        return value
    if key == 'Type' and AWS_TYPE.fullmatch(value):
        return value
    if re.fullmatch(r'[A-Z_]+_(?:COMPLETE|IN_PROGRESS|FAILED|CLEANUP_IN_PROGRESS)', value) and key == 'State':
        return value
    return value if value in ENUM else '[excluded]'


def aws_executable():
    if os.name == 'nt':
        path = Path(r'C:\Program Files\Amazon\AWSCLIV2\aws.exe')
        if path.is_file():
            return str(path)
    tool = shutil.which('aws')
    if not tool:
        raise OSError('AWS CLI unavailable')
    return tool


def classify_error(stderr):
    match = re.search(r'\(([A-Za-z0-9][A-Za-z0-9_.-]{1,75})\) when calling', stderr)
    code = match[1] if match else ''
    if code in ABSENT:
        return 'absent', code
    if code in {'AccessDenied', 'AccessDeniedException', 'UnauthorizedOperation', 'UnauthorizedException',
                'Forbidden', 'ForbiddenException', '403'}:
        cause = 'explicit SCP deny' if re.search(r'explicit deny in a service control policy', stderr, re.I) else (
            'permission not included' if re.search(r'no identity-based policy allows', stderr, re.I) else 'reason unspecified'
        )
        return 'inaccessible', f'{code}: {cause}'
    if code in {'ResourceNotFoundException', 'NotFoundException', 'NoSuchBucket', 'TrailNotFoundException'}:
        return 'unavailable', 'resource no longer found'
    if code in {'ExpiredToken', 'ExpiredTokenException', 'InvalidClientTokenId', 'UnauthorizedSSOTokenError',
                'UnrecognizedClientException', 'OptInRequired'}:
        return 'unavailable', f'{code}: region or temporary session unavailable'
    if code in {'ThrottlingException', 'Throttling', 'TooManyRequestsException', 'LimitExceededException'}:
        return 'unavailable', 'rate limited'
    if re.search(r'endpoint URL|proxy|timed out', stderr, re.I):
        return 'unavailable', 'connection unavailable'
    if re.search(r'SSO.*(?:expired|invalid|Token)|sso login', stderr, re.I):
        return 'unavailable', 'temporary session unavailable'
    return 'unavailable', 'unclassified AWS CLI response'


def run_cli(parts, region):
    if not REGION.fullmatch(region):
        raise ValueError('invalid AWS region')
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith('AWS_')}
    env.update(AWS_EC2_METADATA_DISABLED='true', AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true',
               AWS_RETRY_MODE='standard', AWS_MAX_ATTEMPTS='2')
    cmd = [aws_executable(), *parts, '--profile', PROFILE, '--region', region,
           '--no-cli-pager', '--no-cli-auto-prompt', '--output', 'json',
           '--cli-connect-timeout', '8', '--cli-read-timeout', '12']
    try:
        proc = subprocess.run(cmd, env=env, capture_output=True, text=True, encoding='utf-8',
                              errors='replace', timeout=40, check=False)
    except subprocess.TimeoutExpired:
        return 'unavailable', 'local timeout', None
    if proc.returncode:
        return (*classify_error(proc.stderr), None)
    try:
        return 'observed', '', json.loads(proc.stdout)
    except ValueError:
        return 'unavailable', 'invalid JSON output', None


def verify_identity(runner):
    state, reason, info = runner(['sts', 'get-caller-identity'], PRIMARY)
    if state != 'observed':
        raise PermissionError(f'identity unavailable: {reason}')
    expected = rf'arn:aws:sts::{ACCOUNT}:assumed-role/{ROLE}(?:_[0-9A-Fa-f]{{16}})?/[^/]+'
    if info.get('Account') != ACCOUNT or not re.fullmatch(expected, info.get('Arn', '')):
        raise PermissionError('account or role mismatch')


@dataclass(frozen=True)
class Check:
    service: str
    operation: str
    permission: str
    controls: str
    query: str
    sensitivity: str
    flag: str = ''


def check(service, operation, action, controls, projection, sensitivity, flag=''):
    return Check(service, operation, action, controls, projection, sensitivity, flag)


S3 = (
    check('s3api','get-bucket-location','s3:GetBucketLocation','D01 D04','{Region:LocationConstraint}','bucket region'),
    check('s3api','get-bucket-encryption','s3:GetEncryptionConfiguration','D04 D28',
          'ServerSideEncryptionConfiguration.Rules[].{Algorithm:ApplyServerSideEncryptionByDefault.SSEAlgorithm,Kms:ApplyServerSideEncryptionByDefault.KMSMasterKeyID,BucketKey:BucketKeyEnabled}','encryption and key reference'),
    check('s3api','get-public-access-block','s3:GetBucketPublicAccessBlock','D04 D28',
          'PublicAccessBlockConfiguration.{BlockPublicAcls:BlockPublicAcls,IgnorePublicAcls:IgnorePublicAcls,BlockPublicPolicy:BlockPublicPolicy,RestrictPublicBuckets:RestrictPublicBuckets}','bucket public access controls'),
    check('s3api','get-bucket-policy-status','s3:GetBucketPolicyStatus','D28','PolicyStatus.{Public:IsPublic}','policy public indicator'),
    check('s3api','get-bucket-lifecycle-configuration','s3:GetLifecycleConfiguration','D04 D10 D11 D12',
          'Rules[].{State:Status,Days:Expiration.Days,At:Expiration.Date,ExpiredMarker:Expiration.ExpiredObjectDeleteMarker,NoncurrentDays:NoncurrentVersionExpiration.NoncurrentDays,MultipartDays:AbortIncompleteMultipartUpload.DaysAfterInitiation,LegacyPrefix:Prefix,Filtered:Filter!=`null`}','retention and scope indicator; filters excluded'),
    check('s3api','get-bucket-versioning','s3:GetBucketVersioning','D04 D10 D11',
          '{State:Status,MfaDelete:MFADelete}','versioning and MFA delete'),
    check('s3api','get-bucket-replication','s3:GetReplicationConfiguration','D04 D06 D11',
          'ReplicationConfiguration.Rules[].{State:Status,Destination:Destination.Bucket,DeleteMarker:DeleteMarkerReplication.Status}','replication destination reference'),
)
DDB = (
    check('dynamodb','describe-table','dynamodb:DescribeTable','D04 D10 D11 D28',
          'Table.{State:TableStatus,Billing:BillingModeSummary.BillingMode,Encryption:SSEDescription.SSEType,EncryptionState:SSEDescription.Status,Kms:SSEDescription.KMSMasterKeyArn,Replicas:Replicas[].{Region:RegionName,State:ReplicaStatus},Streams:StreamSpecification.StreamEnabled,DeletionProtection:DeletionProtectionEnabled}','table configuration and replica regions'),
    check('dynamodb','describe-time-to-live','dynamodb:DescribeTimeToLive','D04 D10 D12',
          'TimeToLiveDescription.{State:TimeToLiveStatus,Name:AttributeName}','expiry setting, attribute pseudonymised'),
    check('dynamodb','describe-continuous-backups','dynamodb:DescribeContinuousBackups','D04 D11 D19',
          'ContinuousBackupsDescription.{State:ContinuousBackupsStatus,Pitr:PointInTimeRecoveryDescription.PointInTimeRecoveryStatus,Days:PointInTimeRecoveryDescription.RecoveryPeriodInDays,Earliest:PointInTimeRecoveryDescription.EarliestRestorableDateTime,Latest:PointInTimeRecoveryDescription.LatestRestorableDateTime}','continuous backup and recoverability window'),
    check('dynamodb','list-backups','dynamodb:ListBackups','D04 D11 D19',
          'BackupSummaries[].{State:BackupStatus,Type:BackupType,Created:BackupCreationDateTime,Expires:BackupExpiryDateTime}','backup status and metadata'),
)
LOG_LIST = check('logs','describe-log-groups','logs:DescribeLogGroups','D04 D11',
                 'logGroups[].{Name:logGroupName,Days:retentionInDays,Kms:kmsKeyId,Type:logGroupClass}','log group name fingerprint, retention, key')
LOG_SUB = check('logs','describe-subscription-filters','logs:DescribeSubscriptionFilters','D04 D06 D11',
                'subscriptionFilters[].{Destination:destinationArn}','subscription destinations; patterns excluded')
BED_LIST = check('bedrock','list-inference-profiles','bedrock:ListInferenceProfiles','D01 D02 D06',
                 'inferenceProfileSummaries[].{Profile:inferenceProfileId,State:status,Type:type}','profile refs and classification')
BED_GET = check('bedrock','get-inference-profile','bedrock:GetInferenceProfile','D01 D02 D06',
                '{State:status,Type:type,Models:models[].{Destination:modelArn}}','profile declared destinations; no invocation')
BED_LOG = check('bedrock','get-model-invocation-logging-configuration','bedrock:GetModelInvocationLoggingConfiguration',
                'D04 D11','{Configuration:loggingConfig.{Text:textDataDeliveryEnabled,Image:imageDataDeliveryEnabled,Embedding:embeddingDataDeliveryEnabled,Video:videoDataDeliveryEnabled,LogGroup:cloudWatchConfig.logGroupName,Bucket:s3Config.bucketName}}','invocation logging destinations and payload flags')
BACKUP = (
    check('backup','list-backup-plans','backup:ListBackupPlans','D04 D11 D19','BackupPlansList[].{Name:BackupPlanName,Id:BackupPlanId}','backup plans'),
    check('backup','list-backup-vaults','backup:ListBackupVaults','D04 D11 D19','BackupVaultList[].{Name:BackupVaultName,Points:NumberOfRecoveryPoints,Locked:Locked,MinDays:MinRetentionDays,MaxDays:MaxRetentionDays,Kms:EncryptionKeyArn}','vault policy and recovery point counts'),
    check('backup','list-protected-resources','backup:ListProtectedResources','D04 D11 D19','Results[].{Arn:ResourceArn,Type:ResourceType,At:LastBackupTime,Destination:LastBackupVaultArn}','protected resource types and refs'),
)
STACK_LIST = check('cloudformation','list-stacks','cloudformation:ListStacks','D04 D28 D32',
                   'StackSummaries[?StackStatus!=\'DELETE_COMPLETE\'].{Name:StackName,Id:StackId,State:StackStatus,Created:CreationTime,Updated:LastUpdatedTime}','stack inventory; excludes parameters and outputs')
STACK_RES = check('cloudformation','list-stack-resources','cloudformation:ListStackResources','D01 D04 D10 D28',
                  'StackResourceSummaries[].{Name:LogicalResourceId,Id:PhysicalResourceId,Type:ResourceType,State:ResourceStatus}','resource types and aliases; no resource data')
TRAIL_LIST = check('cloudtrail','list-trails','cloudtrail:ListTrails','D01 D04 D28',
                   'Trails[].{Name:Name,Arn:TrailARN,Region:HomeRegion}','trail home regions and refs')
TRAIL_CONFIG = check('cloudtrail','get-trail','cloudtrail:GetTrail','D04 D28',
                     'Trail.{Region:HomeRegion,MultiRegion:IsMultiRegionTrail,GlobalEvents:IncludeGlobalServiceEvents,Validated:LogFileValidationEnabled,Organisation:IsOrganizationTrail,Kms:KmsKeyId,Bucket:S3BucketName,Destination:CloudWatchLogsLogGroupArn}','trail configuration; no events')
TRAIL_STATUS = check('cloudtrail','get-trail-status','cloudtrail:GetTrailStatus','D04 D28',
                     '{Logging:IsLogging,Latest:LatestDeliveryTime,DeliveryError:LatestDeliveryError!=`null`}','trail delivery state; error text excluded')
TRAIL_SELECT = check('cloudtrail','get-event-selectors','cloudtrail:GetEventSelectors','D04 D28',
                     '{Basic:EventSelectors[].{Access:ReadWriteType,Management:IncludeManagementEvents,DataSelectors:length(DataResources || `[]`)},AdvancedCount:length(AdvancedEventSelectors || `[]`)}','selector counts, not events or selector values')
EVENT_RULE = check('events','list-rules','events:ListRules','D04 D10 D11',
                   'Rules[].{Name:Name,State:State,Schedule:ScheduleExpression,Bus:EventBusName}','rule state and cadence; event filters and targets excluded')
ALARM = check('cloudwatch','describe-alarms','cloudwatch:DescribeAlarms','D04 D10 D11 D28',
              '{Metric:MetricAlarms[].{Name:AlarmName,State:StateValue,Actions:ActionsEnabled,Destinations:AlarmActions},Composite:CompositeAlarms[].{Name:AlarmName,State:StateValue,Actions:ActionsEnabled,Destinations:AlarmActions}}','alarm state and action refs; rule expressions excluded')


def valid_arg(value):
    return isinstance(value, str) and any(rx.fullmatch(value) for rx in (NAME, ARN, PROFILE_ID))


def resource_class(kind, logical):
    """Return a fixed resource purpose category from a CloudFormation logical ID."""
    for pattern, purpose in {
        'AWS::S3::Bucket': [(r'audio', 'audio bucket'), (r'staging|asset', 'deployment assets bucket')],
        'AWS::DynamoDB::Table': [(r'doc|session', 'documents table'), (r'user|usage|entitle', 'user or entitlement table')],
        'AWS::Events::Rule': [(r'purge|cleanup', 'purge-related rule'), (r'health|monitor', 'monitoring-related rule')],
        'AWS::Lambda::Function': [(r'purge', 'purge handler'), (r'transcrib', 'transcription handler'),
                                 (r'data', 'data handler'), (r'ai', 'AI handler')],
        'AWS::CloudWatch::Alarm': [(r'purge', 'purge-related alarm'), (r'health|monitor', 'monitoring-related alarm')],
    }.get(kind, []):
        if re.search(pattern, logical or '', re.I):
            return purpose
    return None


def configuration(runner, candidate_profiles=(), *, regional_sweep=False, logging_followup=False):
    verify_identity(runner)
    results = []
    seen_regions = {PRIMARY}

    def run(spec, *, region=PRIMARY, resource=None, flag=None):
        seen_regions.add(region)
        args = [spec.service, spec.operation]
        command = args.copy()
        if resource is not None:
            if not valid_arg(resource):
                return None
            args += [flag, resource]
            command += [flag, '<ref>']
            if spec.service == 's3api':
                args += ['--expected-bucket-owner', ACCOUNT]
                command += ['--expected-bucket-owner', '<verified account>']
        if spec.flag:
            args += spec.flag.split()
            command += spec.flag.split()
        args += ['--query', spec.query]
        status, reason, raw = runner(args, region)
        screened = screen(raw) if status == 'observed' else None
        if spec is S3[0] and status == 'observed' and raw.get('Region') is None:
            screened = {'Region': 'us-east-1'}
        if spec is STACK_RES and isinstance(raw, list):
            # Preserve resource-type counts independently of the pseudonymised inventory.
            screened = {'counts': dict(Counter(screen(row.get('Type'),'Type') for row in raw)), 'resources': screened}
            screened['purpose_refs'] = sorted([
                {'purpose': purpose, 'ref': alias(item['Id'])}
                for item in raw if isinstance(item.get('Id'), str)
                if (purpose := resource_class(item.get('Type'), item.get('Name')))
            ],key=lambda item:(item['purpose'], item['ref']))
        if spec is LOG_LIST and isinstance(raw, list):
            screened = sorted([
                {**screen(item), 'LambdaRef': alias(item['Name'].split('/aws/lambda/',1)[1])
                 if item['Name'].startswith('/aws/lambda/') else None}
                for item in raw
            ],key=lambda item:item['Name'])
        if spec is DDB[1] and status == 'observed' and isinstance(raw,dict):
            screened['MatchesCandidateExpiryAttribute'] = raw.get('Name') == 'expiresAt'
        row = {'command': command + ['--query', spec.query, '--profile', PROFILE, '--region', region,
                                    '--no-cli-pager','--no-cli-auto-prompt','--output','json'],
               'permission':spec.permission,'controls':spec.controls.split(),'region':region,
               'resource':alias(resource) if resource else None,'status':status,
               'sensitivity':spec.sensitivity}
        if reason:
            row['reason'] = reason
        if screened is not None:
            row['configuration'] = screened
        elif status == 'observed':
            row['configuration'] = None
        results.append(row)
        return raw if status == 'observed' else None

    if logging_followup:
        for region in (PRIMARY, 'eu-south-1', 'eu-south-2'):
            run(BED_LOG, region=region)
        shadow_trails = check('cloudtrail', 'describe-trails', 'cloudtrail:DescribeTrails', 'D04 D28',
                              'trailList[].{Region:HomeRegion,Organisation:IsOrganizationTrail,MultiRegion:IsMultiRegionTrail,GlobalEvents:IncludeGlobalServiceEvents}',
                              'organisation and shadow-trail scope; excludes names and destinations', '--include-shadow-trails')
        run(shadow_trails)
        listed_trails = run(TRAIL_LIST) or []
        for trail in listed_trails:
            region = trail.get('Region')
            if region and REGION.fullmatch(region):
                for spec in (TRAIL_CONFIG, TRAIL_STATUS, TRAIL_SELECT):
                    run(spec, region=region, resource=trail['Arn'], flag='--trail-name' if spec is TRAIL_SELECT else '--name')
        return {'utc':datetime.now(timezone.utc).isoformat(),'account_suffix':ACCOUNT[-4:],
                'profile':PROFILE,'role':ROLE,'identity_verified':True,'regions':sorted(seen_regions),
                'scope':'logging follow-up only','checks':results}

    buckets = run(check('s3api','list-buckets','s3:ListAllMyBuckets','D01 D04 D10 D28',
                        'Buckets[].{Name:Name,Region:BucketRegion}','account bucket inventory'))
    for bucket in buckets or []:
        name = bucket['Name']
        if not valid_arg(name):
            continue
        location = run(S3[0],resource=name,flag='--bucket')
        location_hint = (location.get('Region') or 'us-east-1') if location is not None else bucket.get('Region')
        if location_hint == 'EU':
            location_hint = 'eu-west-1'
        results[-1]['resource_class'] = 'audio-name candidate' if re.search(r'audio|recording',name,re.I) else 'other'
        if not location_hint or not REGION.fullmatch(location_hint):
            # Use the primary endpoint only when no bucket region hint was returned.
            location_hint = PRIMARY
        for spec in S3[1:]:
            run(spec,region=location_hint,resource=name,flag='--bucket')

    tables = run(check('dynamodb','list-tables','dynamodb:ListTables','D04 D10 D11',
                       'TableNames[].{Name:@}','regional table inventory'))
    for table in tables or []:
        for spec in DDB:
            run(spec,resource=table['Name'],flag='--table-name')

    groups = run(LOG_LIST)
    for group in groups or []:
        run(LOG_SUB,resource=group['Name'],flag='--log-group-name')
    run(check('logs','describe-account-policies','logs:DescribeAccountPolicies','D04 D06 D11',
              'accountPolicies[].{Name:policyName,Scope:scope,Updated:lastUpdatedTime}','regional subscription policy metadata; policy body excluded',
              '--policy-type SUBSCRIPTION_FILTER_POLICY'))

    profiles = run(BED_LIST)
    available = {row['Profile'] for row in profiles or []}
    selected = {p for p in candidate_profiles if PROFILE_ID.fullmatch(p)}
    # Candidate IDs remain valid inspection leads even when a list is incomplete or denied.
    bedrock_destinations = set()
    for profile in sorted(selected):
        raw = run(BED_GET,resource=profile,flag='--inference-profile-identifier')
        for model in (raw or {}).get('Models', []):
            arn = model.get('Destination','').split(':',5)
            if len(arn)==6 and arn[2]=='bedrock' and REGION.fullmatch(arn[3]):
                bedrock_destinations.add(arn[3])
    for region in sorted({PRIMARY} | bedrock_destinations):
        run(BED_LOG,region=region)

    for spec in BACKUP:
        run(spec)
    for stack in run(STACK_LIST) or []:
        run(STACK_RES,resource=stack['Id'] or stack['Name'],flag='--stack-name')
    for trail in run(TRAIL_LIST) or []:
        region = trail.get('Region')
        if region and REGION.fullmatch(region):
            for spec in (TRAIL_CONFIG, TRAIL_STATUS, TRAIL_SELECT):
                run(spec,region=region,resource=trail['Arn'],flag='--trail-name' if spec is TRAIL_SELECT else '--name')
    run(EVENT_RULE)
    run(ALARM)
    if regional_sweep:
        # Target regions come only from successful profile metadata reads.
        for region in sorted(bedrock_destinations - {PRIMARY}):
            run(check('dynamodb','list-tables','dynamodb:ListTables','D04 D06 D11',
                      'TableNames[].{Name:@}','regional table discovery only'),region=region)
            run(LOG_LIST,region=region)
            for spec in BACKUP:
                run(spec,region=region)
    return {'utc':datetime.now(timezone.utc).isoformat(),'account_suffix':ACCOUNT[-4:],
            'profile':PROFILE,'role':ROLE,'identity_verified':True,'regions':sorted(seen_regions),
            'candidate_profile_refs':sorted(alias(p) for p in selected),
            'list_matched_profile_count':len(available & selected),
            'declared_bedrock_destinations':sorted(bedrock_destinations),'checks':results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--authorised-metadata-only',action='store_true',required=True)
    parser.add_argument('--candidate-cdk',type=Path)
    parser.add_argument('--logging-followup',action='store_true',help='Check only CloudTrail and London, Milan and Spain Bedrock logging')
    parser.add_argument('--regional-sweep',action='store_true',
                        help='Discover tables, log groups and backup metadata in declared profile destinations')
    args = parser.parse_args()
    try:
        ids = []
        if args.candidate_cdk:
            source = json.loads(args.candidate_cdk.read_text(encoding='utf-8-sig'))
            ids = [value for value in source.get('context',{}).values() if isinstance(value,str)]
        snapshot = configuration(run_cli,ids,regional_sweep=args.regional_sweep,logging_followup=args.logging_followup)
    except (ValueError, OSError, PermissionError) as error:
        # Only identity errors contain a fixed diagnostic from this module.
        parser.exit(2, f'Audit stopped: {str(error) if isinstance(error, PermissionError) else type(error).__name__}\n')
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    out=ROOT/'compliance'/'evidence'/f'aws-configuration-{stamp}.json'
    with out.open('x',encoding='utf-8') as stream:
        json.dump(snapshot,stream,indent=2)
        stream.write('\n')
    print(out.relative_to(ROOT))
    print('SHA256:',hashlib.sha256(out.read_bytes()).hexdigest())
    print('Results:',dict(Counter(row['status'] for row in snapshot['checks'])))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
