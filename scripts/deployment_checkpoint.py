"""Compute a resumable evidence checkpoint; never uploads, deploys or spends."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import json
from pathlib import Path
import re
from local_release_assurance import file_hash, ROOT
from testing_budget import exposure

EVIDENCE=ROOT/'compliance'/'evidence'
PACKAGE=ROOT/'operations'/'working'/'deployment-2026-12-05-02'
LEDGER=ROOT/'operations'/'working'/'testing-expenditure.csv'
ATTEMPTS=['2026-12-04T20:03:23Z','2026-12-04T20:50:13Z']

def load(path):
    return json.loads(path.read_bytes())

def finance(record, projected, now):
    if not record or projected is None:
        return 'Payer evidence and supported remaining smoke estimate required'
    try:
        if (record.get('staging_account')!='718376253441' or record.get('attempt_start_times_utc')!=ATTEMPTS
            or record.get('reservation_id')!='AWS-B02-initial-window' or record.get('currency')!='GBP'
            or record.get('tax_included') is not True or record.get('pending_basis') not in {'confirmed','conservative bound'}
            or not re.fullmatch(r'[A-Za-z0-9_-]{4,120}',record.get('payer_evidence_ref') or '')):
            return 'Payer receipt is outside the exact account, attempt, tax or reservation scope'
        as_of=datetime.fromisoformat(record['as_of_utc'])
        if as_of.tzinfo is None or not datetime.fromisoformat(ATTEMPTS[-1])<=as_of<=now:
            return 'Invalid payer receipt time'
        parts=[Decimal(str(record[k])) for k in ('posted_staging_charges','additional_pending_staging_charges_excluding_posted')]+[projected]
        if any(not n.is_finite() or n<0 for n in parts):
            return 'Invalid or unbounded expenditure'
        if sum(parts)>Decimal('1.92'):
            return 'Combined confirmed and estimated exposure exceeds the existing reservation'
    except (KeyError,ValueError,TypeError,InvalidOperation):
        return 'Incomplete payer or estimate information'
    return ''

def checkpoint(package, assurance, payer=None, projected=None):
    utc=datetime.now(timezone.utc)
    entries,total,_=exposure(LEDGER)
    receipt=load(package/'DEPLOYMENT-RECEIPT.json')
    seen=receipt.get('artifacts',{})
    if not seen or any(re.fullmatch(r'Dentomic-[A-Za-z-]+\.zip',name) is None or file_hash(package/name)!=value['sha256'] for name,value in seen.items()):
        raise ValueError('Deployment package integrity failed')
    checks=load(assurance)
    test_expected={'frontend_screen','backend_screen','combined_screen','admin_screen','pair','workspace_python',
                   'workspace_node','exact_backend','exact_frontend_browser','workspace_admin_browser'}
    test_rows=checks.get('checks',{})
    bound=all(receipt['source_archives'].get(Path(checks['archives'][kind]['file']).name)==checks['archives'][kind]['sha256']
              for kind in ('frontend','backend'))
    offline=test_expected<=set(test_rows) and all(test_rows[k]['state']=='passed' for k in test_expected) and bound
    financial=finance(payer,projected,utc)
    if total>=Decimal('35') or entries.get('AWS-B02-initial-window')!=('AWS','B02','committed',Decimal('1.92')):
        financial='Existing reservation or active spend ceiling could not be confirmed'
    stages=[
        ('local preparation','passed','Built ZIP integrity verified'),
        ('offline regression','passed' if offline else 'pending','Registered source review and backend/browser evidence; transport packaging separately checked'),
        ('financial preflight','blocked' if financial else 'passed',financial or 'Within existing held reservation'),
        ('infrastructure preflight','pending','Capacity evidence previously passed; verify exact current SCP, scoped role, change set and expiry during the existing operator session'),
        ('deployment readiness','blocked','Requires reviewed runtime bindings, admin identity, DNS and exact rollback'),
        ('approved staging deployment','blocked','Use existing account-verified staging operator only after approval'),
        ('live website and admin inspection','blocked','Requires verified staging hostname, temporary MFA roles and deployment receipt'),
        ('provider and data lifecycle validation','blocked','Requires authorised fictional pilot and supplier/expenditure checks'),
        ('cleanup and release readiness','blocked','Require independently verified teardown, then clinical and professional acceptance'),
    ]
    return {'utc':utc.isoformat(),'environment':'offline preflight','package_sha':file_hash(package/'DEPLOYMENT-RECEIPT.json'),
            'assurance_sha':file_hash(assurance),'ledger_sha':file_hash(LEDGER),
            'gross_recorded_gbp':str(total),'unallocated_active_gbp':str(Decimal('35')-total),
            'stages':[dict(stage=key,state=state,evidence=detail) for key,state,detail in stages]}

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--package',type=Path,default=PACKAGE)
    parser.add_argument('--assurance',type=Path,default=EVIDENCE/'LOCAL-RELEASE-ASSURANCE-20261205-03.json')
    parser.add_argument('--payer',type=Path)
    parser.add_argument('--smoke-estimate-gbp',type=Decimal)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    report=checkpoint(args.package,args.assurance,load(args.payer) if args.payer else None,args.smoke_estimate_gbp)
    with args.output.open('x',encoding='utf8') as out:
        json.dump(report,out,indent=2)
    for row in report['stages']:
        print(row['stage'],row['state'])

if __name__=='__main__':
    main()
