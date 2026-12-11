"""Build the bounded, provider-free Scheduler smoke configuration."""
from datetime import timedelta, timezone

from bootstrap_dentomic_staging import ACCOUNT, GROUP, document, expiry_trust
from build_staging_fixture import FUNCTION_ARN


ROLE = 'DentomicStagingFixtureSmokeScheduler'
ROLE_ARN = f'arn:aws:iam::{ACCOUNT}:role/{ROLE}'


def controls(at, expiry):
    if at.utcoffset() != timedelta(0) or expiry.utcoffset() != timedelta(0):
        raise ValueError('UTC schedule and expiry required')
    if not timedelta(minutes=8) <= expiry - at <= timedelta(hours=24):
        raise ValueError('Leave at least eight minutes for evidence and cleanup before fallback expiry')
    at = at.astimezone(timezone.utc).replace(microsecond=0)
    end = at + timedelta(minutes=3)
    permissions = document({
        'Effect': 'Allow', 'Action': 'lambda:InvokeFunction', 'Resource': FUNCTION_ARN,
        'Condition': {'DateGreaterThanEquals': {'aws:CurrentTime': at.isoformat()},
                      'DateLessThan': {'aws:CurrentTime': end.isoformat()}},
    })
    schedule = {
        'Name': 'InvokeApprovedSmokeOnce', 'GroupName': GROUP,
        'ScheduleExpression': f'at({at:%Y-%m-%dT%H:%M:%S})',
        'ScheduleExpressionTimezone': 'UTC',
        'FlexibleTimeWindow': {'Mode': 'OFF'}, 'ActionAfterCompletion': 'DELETE',
        'State': 'ENABLED',
        'Target': {'Arn': FUNCTION_ARN, 'RoleArn': ROLE_ARN,
                   'Input': '{"input_tokens":1,"output_tokens":1,"audio_seconds":1}',
                   'RetryPolicy': {'MaximumRetryAttempts': 0, 'MaximumEventAgeInSeconds': 60}},
    }
    return {
        'trust': expiry_trust(),
        'permissions': permissions, 'schedule': schedule,
        'lambda_async': {'MaximumRetryAttempts': 0, 'MaximumEventAgeInSeconds': 60},
    }
