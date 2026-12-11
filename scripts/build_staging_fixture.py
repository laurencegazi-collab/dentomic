"""Build the first isolated, provider-free Dentomic CloudFormation fixture."""
import argparse
import hashlib
import json
from pathlib import Path

from bootstrap_dentomic_staging import ACCOUNT, REGION, ROLE_ARN, document, trust


SCOPE = 'DentomicStaging'
FUNCTION = 'DentomicStagingFixture'
BUCKET = f'dentomic-staging-{ACCOUNT}-{REGION}'
TABLE = 'DentomicStagingSessions'
RUNTIME = f'arn:aws:iam::{ACCOUNT}:role/DentomicStagingFixtureRuntime'
FUNCTION_ARN = f'arn:aws:lambda:{REGION}:{ACCOUNT}:function:{FUNCTION}'
TAG = {'Key': 'DentomicScope', 'Value': SCOPE}
HANDLER = '''
import os
import time

def handler(event, context):
    if int(time.time()) >= int(os.environ['FIXTURE_EXPIRY_EPOCH']):
        return {'allowed': False, 'status': 'expired'}
    if not isinstance(event, dict) or set(event) - {'input_tokens', 'output_tokens', 'audio_seconds'}:
        return {'allowed': False, 'status': 'invalid_fixture'}
    for field, maximum in (('input_tokens', 4000), ('output_tokens', 1000), ('audio_seconds', 120)):
        number = event.get(field, 0)
        if type(number) is not int or not 0 <= number <= maximum:
            return {'allowed': False, 'status': 'limit'}
    return {'allowed': True, 'status': 'synthetic_only'}
'''.lstrip()


def template():
    def ref(name):
        return {'Ref': name}
    def resource(kind, **props):
        return {'Type': kind, 'Condition': 'StagingOnly', 'Properties': props}
    return {
        'AWSTemplateFormatVersion': '2010-09-09',
        'Description': 'Dentomic fixture smoke stack. No public endpoint, data or live provider access.',
        'Parameters': {'ExpiryEpoch': {'Type': 'String', 'AllowedPattern': '[0-9]{10}',
                                       'Description': 'Exact UTC epoch from the approved expiry gate'}},
        'Conditions': {'StagingOnly': {'Fn::And': [
            {'Fn::Equals': [ref('AWS::AccountId'), ACCOUNT]}, {'Fn::Equals': [ref('AWS::Region'), REGION]},
        ]}},
        'Resources': {
            'FixtureVpc': resource('AWS::EC2::VPC', CidrBlock='10.193.0.0/24',
                                   EnableDnsSupport=False, EnableDnsHostnames=False, Tags=[TAG]),
            'FixtureSubnet': resource('AWS::EC2::Subnet', VpcId=ref('FixtureVpc'), CidrBlock='10.193.0.0/26',
                                      MapPublicIpOnLaunch=False, Tags=[TAG]),
            # A one-rule egress list replaces the VPC default outbound permission.
            # TEST-NET and the VPC local route cannot reach a provider or production VPC.
            'FixtureSecurityGroup': resource('AWS::EC2::SecurityGroup', GroupDescription='Isolated fixture',
                VpcId=ref('FixtureVpc'), SecurityGroupEgress=[{'IpProtocol': 'tcp', 'FromPort': 1, 'ToPort': 1,
                'CidrIp': '192.0.2.1/32'}], Tags=[TAG]),
            'Fixture': resource('AWS::Lambda::Function', FunctionName=FUNCTION, Runtime='python3.13',
                Handler='index.handler', Role=RUNTIME, MemorySize=512, Timeout=5, ReservedConcurrentExecutions=1,
                Code={'ZipFile': HANDLER}, Environment={'Variables': {'FIXTURE_EXPIRY_EPOCH': ref('ExpiryEpoch')}},
                VpcConfig={'SubnetIds': [ref('FixtureSubnet')], 'SecurityGroupIds': [ref('FixtureSecurityGroup')]},
                Tags=[TAG]),
            'FixtureBucket': resource('AWS::S3::Bucket', BucketName=BUCKET, Tags=[TAG],
                PublicAccessBlockConfiguration={key: True for key in ('BlockPublicAcls', 'IgnorePublicAcls',
                                                 'BlockPublicPolicy', 'RestrictPublicBuckets')},
                OwnershipControls={'Rules': [{'ObjectOwnership': 'BucketOwnerEnforced'}]},
                BucketEncryption={'ServerSideEncryptionConfiguration': [
                    {'ServerSideEncryptionByDefault': {'SSEAlgorithm': 'AES256'}}]}),
            'FixtureTable': resource('AWS::DynamoDB::Table', TableName=TABLE, BillingMode='PAY_PER_REQUEST',
                AttributeDefinitions=[{'AttributeName': 'fixture', 'AttributeType': 'S'}],
                KeySchema=[{'AttributeName': 'fixture', 'KeyType': 'HASH'}], Tags=[TAG]),
        },
    }


def rules(effect, actions, resources, conditions=None):
    statement = {'Effect': effect, 'Action': actions, 'Resource': resources}
    if conditions:
        statement['Condition'] = conditions
    return statement


def runtime_policy():
    ec2 = ['ec2:' + name for name in ('CreateNetworkInterface', 'DescribeNetworkInterfaces',
           'DescribeSubnets', 'DeleteNetworkInterface', 'AssignPrivateIpAddresses', 'UnassignPrivateIpAddresses')]
    return document(
        rules('Allow', ec2, '*', {'StringEquals': {'aws:RequestedRegion': REGION}}),
        rules('Deny', ec2, '*', {'ArnEquals': {'lambda:SourceFunctionArn': FUNCTION_ARN}}),
    )


def execution_policy(*, legacy=False):
    london = {'aws:RequestedRegion': REGION}
    tagged = {'StringEquals': {**london, 'ec2:ResourceTag/DentomicScope': SCOPE}}
    new = {'StringEquals': {**london, 'aws:RequestTag/DentomicScope': SCOPE}}
    ec2 = f'arn:aws:ec2:{REGION}:{ACCOUNT}:'
    sub = [ec2 + part for part in ('subnet/*', 'security-group/*')]
    create = ([rules('Allow', ['ec2:CreateVpc', 'ec2:CreateSubnet', 'ec2:CreateSecurityGroup'],
                     [ec2 + 'vpc/*', *sub], new)] if legacy else [
        rules('Allow', 'ec2:CreateVpc', ec2 + 'vpc/*', new),
        rules('Allow', 'ec2:CreateSubnet', sub[0], new),
        rules('Allow', 'ec2:CreateSecurityGroup', sub[1], new),
        rules('Allow', ['ec2:CreateSubnet', 'ec2:CreateSecurityGroup'], ec2 + 'vpc/*', tagged),
    ])
    return document(
        rules('Allow', ['ec2:DescribeVpcs', 'ec2:DescribeVpcAttribute', 'ec2:DescribeSubnets',
            'ec2:DescribeSubnetAttribute', 'ec2:DescribeSecurityGroups', 'ec2:DescribeSecurityGroupRules',
            'ec2:DescribeNetworkInterfaces'], '*', {'StringEquals': london}),
        *create,
        rules('Allow', 'ec2:CreateTags', [ec2 + 'vpc/*', *sub],
              {'StringEquals': {**new['StringEquals'], 'ec2:CreateAction':
                                ['CreateVpc', 'CreateSubnet', 'CreateSecurityGroup']}}),
        rules('Allow', ['ec2:ModifyVpcAttribute', 'ec2:ModifySubnetAttribute', 'ec2:DeleteVpc',
              'ec2:DeleteSubnet', 'ec2:DeleteSecurityGroup', 'ec2:AuthorizeSecurityGroupEgress',
              'ec2:RevokeSecurityGroupEgress'], [ec2 + 'vpc/*', *sub], tagged),
        rules('Allow', ['lambda:CreateFunction', 'lambda:GetFunction', 'lambda:GetFunctionConfiguration',
              'lambda:DeleteFunction', 'lambda:PutFunctionConcurrency', 'lambda:GetFunctionConcurrency',
              'lambda:DeleteFunctionConcurrency', 'lambda:TagResource', 'lambda:ListTags'], FUNCTION_ARN,
              {'StringEquals': london}),
        rules('Allow', 'iam:PassRole', RUNTIME, {'StringEquals': {'iam:PassedToService': 'lambda.amazonaws.com'}}),
        rules('Allow', ['s3:CreateBucket', 's3:DeleteBucket', 's3:GetBucketLocation',
              's3:GetBucketTagging', 's3:PutBucketTagging', 's3:GetBucketPublicAccessBlock',
              's3:PutBucketPublicAccessBlock', 's3:GetBucketOwnershipControls', 's3:PutBucketOwnershipControls',
              's3:GetEncryptionConfiguration', 's3:PutEncryptionConfiguration'],
              f'arn:aws:s3:::{BUCKET}', {'StringEquals': london}),
        rules('Allow', ['dynamodb:CreateTable', 'dynamodb:DescribeTable', 'dynamodb:DeleteTable',
              'dynamodb:TagResource', 'dynamodb:ListTagsOfResource'],
              f'arn:aws:dynamodb:{REGION}:{ACCOUNT}:table/{TABLE}', {'StringEquals': london}),
        *([] if legacy else [
            rules('Allow', ['ec2:DescribeNetworkAcls', 'ec2:DescribeVpcEncryptionControls',
                            'ec2:DescribeInstances'], '*', {'StringEquals': london}),
            rules('Allow', ['lambda:GetFunctionCodeSigningConfig', 'lambda:GetRuntimeManagementConfig',
                            'lambda:GetFunctionRecursionConfig', 'lambda:GetFunctionScalingConfig'],
                  FUNCTION_ARN, {'StringEquals': london}),
            rules('Allow', ['s3:TagResource', 's3:ListTagsForResource', 's3:GetBucketAcl', 's3:ListBucket',
                            's3:GetAccelerateConfiguration', 's3:GetLifecycleConfiguration',
                            's3:GetAnalyticsConfiguration', 's3:GetBucketCORS', 's3:GetInventoryConfiguration',
                            's3:GetBucketLogging', 's3:GetMetricsConfiguration', 's3:GetBucketNotification',
                            's3:GetBucketVersioning', 's3:GetReplicationConfiguration', 's3:GetBucketWebsite',
                            's3:GetBucketObjectLockConfiguration', 's3:GetBucketAbac',
                            's3:GetIntelligentTieringConfiguration', 's3:GetBucketMetadataTableConfiguration',
                            's3:GetBucketDefaultStorageClass'], f'arn:aws:s3:::{BUCKET}', {'StringEquals': london}),
            rules('Allow', ['dynamodb:DescribeTimeToLive', 'dynamodb:DescribeContinuousBackups',
                            'dynamodb:DescribeContributorInsights', 'dynamodb:DescribeKinesisStreamingDestination',
                            'dynamodb:GetResourcePolicy'],
                  f'arn:aws:dynamodb:{REGION}:{ACCOUNT}:table/{TABLE}', {'StringEquals': london}),
        ]),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True)
    files = {'fixture-template.json': template(), 'fixture-runtime-trust.json': trust('lambda.amazonaws.com'),
             'fixture-runtime-policy.json': runtime_policy(), 'fixture-cloudformation-policy.json': execution_policy()}
    for name, data in files.items():
        (args.output / name).write_bytes((json.dumps(data, indent=2) + '\n').encode())
    digest = hashlib.sha256((args.output / 'fixture-template.json').read_bytes()).hexdigest()
    print(f'{ROLE_ARN} | fixture template SHA-256 {digest} | offline candidate')


if __name__ == '__main__':
    main()
