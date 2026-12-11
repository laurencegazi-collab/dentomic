"""Narrow metadata-only AWS inventory. No clinical-data or write calls."""
import argparse, datetime, json, pathlib, re, subprocess, hashlib, sys

# Fixed operations and projected output; no user-supplied AWS commands.
CHECKS = {
    'lambda': ['lambda','list-functions','--query','Functions[].{Name:FunctionName,Runtime:Runtime,LastModified:LastModified}'],
    'dynamodb': ['dynamodb','list-tables','--query','TableNames'],
    'logs': ['logs','describe-log-groups','--query','logGroups[].{Name:logGroupName,RetentionDays:retentionInDays}'],
    'events': ['events','list-rules','--query','Rules[].{Name:Name,State:State}'],
    'bedrock': ['bedrock','list-inference-profiles','--query','inferenceProfileSummaries[].{ID:inferenceProfileId,Status:status,Type:type}'],
    'backup': ['backup','list-backup-plans','--query','BackupPlansList[].{Name:BackupPlanName,Version:VersionId}'],
}

def aws(args, profile, region):
    cmd=['aws',*args,'--profile',profile,'--region',region,'--output','json','--no-cli-pager']
    p=subprocess.run(cmd,capture_output=True,text=True,timeout=120,check=False)
    if p.returncode:
        # Never save raw stderr, which may include identifiers or sensitive data.
        return {'status':'unavailable','returncode':p.returncode}
    try: return {'status':'observed','data':json.loads(p.stdout)}
    except (ValueError,TypeError): return {'status':'unavailable','reason':'invalid JSON'}

def collect(profile, account, region, runner=aws):
    if region!='eu-west-2' or not re.fullmatch(r'\d{12}',account):
        raise ValueError('Use London and a 12-digit authorised member account ID')
    identity=runner(['sts','get-caller-identity'],profile,region)
    if identity.get('status')!='observed' or identity.get('data',{}).get('Account')!=account:
        raise PermissionError('Account mismatch or identity unavailable; no inventory run')
    if identity.get('data',{}).get('Arn','').endswith(':root'):
        raise PermissionError('Root credentials prohibited')
    result={'utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account_suffix':account[-4:],'region':region,'scope':'London metadata inventory only; observed does not mean compliant','checks':{}}
    for name, args in CHECKS.items():
        try: result['checks'][name]={'operation':' '.join(args[:2]),**runner(args,profile,region)}
        except (OSError,subprocess.TimeoutExpired): result['checks'][name]={'operation':' '.join(args[:2]),'status':'unavailable','reason':'local execution failure or timeout'}
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--profile',required=True); p.add_argument('--account',required=True); p.add_argument('--region',default='eu-west-2'); p.add_argument('--authorised-metadata-only',action='store_true')
    a=p.parse_args()
    if not a.authorised_metadata_only: p.error('Explicit metadata-only authorisation required')
    try: r=collect(a.profile,a.account,a.region)
    except (ValueError,PermissionError,OSError,subprocess.TimeoutExpired) as e: p.exit(2,f'Inventory stopped: {type(e).__name__}\n')
    out=pathlib.Path(__file__).resolve().parents[1]/'compliance'/'evidence'; out.mkdir(parents=True,exist_ok=True)
    stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    dest=out/f'aws-inventory-{stamp}.json'; dest.write_text(json.dumps(r,indent=2)+'\n',encoding='utf-8')
    print(dest); print('SHA256:',hashlib.sha256(dest.read_bytes()).hexdigest()); print('Review unavailable checks; no compliance conclusion.')
if __name__=='__main__':
    if sys.argv[1:2] == ['--phase4']:
        from aws_configuration import main as configuration_main
        del sys.argv[1]
        raise SystemExit(configuration_main())
    main()
