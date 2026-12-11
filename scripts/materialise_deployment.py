"""Materialise bounded deployment inputs from matched local receipts. No AWS calls."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from local_release_assurance import screen
from package_application_candidate import missing_assets

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'operations/working/application-integration-2026-12-05-03'
T=ROOT/'inputs/application/t'
FUNCTIONS=('data','ai','transcribe','purge')
CONFIG_KEYS={'region','userPoolId','clientId','authDomain','apiUrl','aiUrl'}
SECURITY={
    'Strict-Transport-Security':'max-age=31536000',
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'strict-origin-when-cross-origin',
    'X-Frame-Options':'DENY',
    'Permissions-Policy':'microphone=(self), camera=(), geolocation=()',
}

def header_file(headers):
    return ('customHeaders:\n  - pattern: "**"\n    headers:\n'+''.join(
        f'      - key: {key}\n        value: {json.dumps(value)}\n' for key,value in headers.items())).encode()

def load_archive(path):
    names=screen(path)
    with ZipFile(path) as source:
        return {name:source.read(name) for name in names}

def put_zip(path, files):
    with ZipFile(path,'x',compression=ZIP_DEFLATED) as bundle:
        for name,data in sorted(files.items()):
            item=ZipInfo(name,date_time=(2026,12,5,0,0,0))
            item.compress_type=ZIP_DEFLATED
            bundle.writestr(item,data)
    with ZipFile(path) as bundle:
        if bundle.testzip() or any(bundle.read(name)!=data for name,data in files.items()):
            raise ValueError('Archive failed read-back')
    return {'sha256':sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,
            'files':len(files)}

def validate_config(config,scope):
    allowed={'staging':('718376253441','staging.dentomic.co.uk'),'production':('797205944334','app.dentomic.co.uk')}
    account,host=allowed[scope]
    actual_host=config.get('host')
    host_ok=actual_host==host or (scope=='staging' and isinstance(actual_host,str)
                                and re.fullmatch(r'staging\.[a-z0-9]{7,32}\.amplifyapp\.com',actual_host))
    if (config.get('account')!=account or not host_ok or config.get('reviewed') is not True
        or config.get('environment')!=scope
        or not re.fullmatch(r'[a-f0-9]{64}',str(config.get('backendReceiptSha256') or ''))):
        raise ValueError('Exact environment and reviewed backend receipt required')
    values=config.get('publicRuntime')
    if not isinstance(values,dict) or set(values)!=CONFIG_KEYS or not all(isinstance(v,str) for v in values.values()):
        raise ValueError('Expected the six allowlisted public config fields')
    patterns={'region':r'eu-west-2','userPoolId':r'eu-west-2_[A-Za-z0-9]+','clientId':r'[a-z0-9]{12,64}',
        'authDomain':r'https://[a-z0-9-]+\.auth\.eu-west-2\.amazoncognito\.com',
        'apiUrl':r'https://[a-z0-9]+\.execute-api\.eu-west-2\.amazonaws\.com(?:/[A-Za-z0-9_-]+)?',
        'aiUrl':r'https://[a-z0-9]+\.lambda-url\.eu-west-2\.on\.aws/?'}
    if scope == 'staging':
        patterns['aiUrl'] = r'https://[a-z0-9]+\.execute-api\.eu-west-2\.amazonaws\.com(?:/[A-Za-z0-9_-]+)?/ai'
        if values['aiUrl'] != values['apiUrl'].rstrip('/')+'/ai':
            raise ValueError('Staging AI must use the same JWT-protected API')
    if any(not re.fullmatch(patterns[k],v) for k,v in values.items()):
        raise ValueError('Config fields are outside the reviewed London endpoint patterns')
    return values


def verified_staging_runtime(config, backend_receipt, backend_archive):
    values = validate_config(config, 'staging')
    receipt_bytes = backend_receipt.read_bytes()
    if sha256(receipt_bytes).hexdigest() != config['backendReceiptSha256']:
        raise ValueError('Staging runtime receipt does not match the reviewed backend receipt bytes')
    receipt = json.loads(receipt_bytes)
    if (receipt.get('account') != config['account'] or receipt.get('region') != values['region']
            or receipt.get('environment') != 'staging' or receipt.get('reviewed') is not True
            or receipt.get('publicRuntime') != values
            or receipt.get('backendSourceSha256') != sha256(backend_archive.read_bytes()).hexdigest()):
        raise ValueError('Backend receipt disagrees with staging ownership, runtime values or backend source')
    return values

def clinical_assets(source, runtime=None):
    # Discard captured environment values. The reviewed deployment must supply public values explicitly.
    source.pop('js/aws-config.js',None)
    source.pop('js/demo.js',None)
    html=source['index.html'].decode('utf-8-sig')
    html=re.sub(r'<script src="js/demo\.js(?:\?[^"]*)?"></script>','',html)
    if runtime is None:
        html=re.sub(r'<body(?=[ >])>', '<body><p role="status" style="padding:12px">Deployment review bundle. Connected services require a reviewed environment configuration.</p>',html,count=1)
    source['index.html']=html.encode()
    missing=missing_assets({**source,'js/aws-config.js':b''})
    if missing:
        raise ValueError('Missing clinical assets: '+', '.join(missing))
    source['js/aws-config.js']=(('window.DENTOMIC_AWS = '+json.dumps(runtime,sort_keys=True)+';\n') if runtime
                                else '/* Service connection intentionally absent from this review build. */\n').encode()
    # Observe CSP violations during authorised staging before enforcement; retain other restrictive headers.
    policy="default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    source['customHttp.yml']=header_file({**SECURITY,'Content-Security-Policy-Report-Only':policy})
    return source

def admin_assets():
    path=ROOT/'inputs/application/admin-portal/public'
    files={n:(path/n).read_bytes() for n in ('style.css','brand.css')}
    template=(path/'index.html').read_text(encoding='utf8')
    head=template[template.index('<head>'):template.index('</head>')+7].replace('<script src="/app.js" defer></script>','')
    brand=template[template.index('<header>'):template.index('</header>')+9].replace('<button id="logout" hidden>Sign out</button>','')
    files['index.html']=('<!doctype html><html lang="en-GB">'+head+'<body>'+brand+
        '<main><section id="sign-in"><h1>Dentomic Administration</h1><p>Administration access awaits the approved environment connection.</p></section></main></body></html>').encode()
    files['customHttp.yml']=header_file({**SECURITY,'Permissions-Policy':'microphone=(), camera=(), geolocation=()',
        'Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'"})
    return files

def dependency_files(top,lock):
    tree=T/'node_modules'
    queue=[(name,tree) for name in top]
    result={}
    checked=set()
    while queue:
        name,parent=queue.pop()
        candidate=(parent/name)
        while not (candidate/'package.json').is_file():
            if parent==tree:
                raise ValueError(f'Pinned installed dependency missing: {name}')
            parent=parent.parent
            if parent.name!='node_modules':
                parent=parent.parent
            if not parent.is_relative_to(tree):
                parent=tree
            candidate=parent/name
        if candidate in checked:
            continue
        checked.add(candidate)
        relative=candidate.relative_to(T).as_posix()
        package=json.loads((candidate/'package.json').read_bytes())
        if lock.get(relative,{}).get('version')!=package.get('version'):
            raise ValueError('Installed package differs from pinned lock: '+relative)
        for dependency in package.get('dependencies',{}):
            queue.append((dependency,candidate/'node_modules'))
        for file in candidate.rglob('*'):
            sub=file.relative_to(candidate)
            if file.is_file() and not file.is_symlink() and 'node_modules' not in sub.parts and not any(part.startswith('.') for part in sub.parts):
                result[file.relative_to(T).as_posix()]=file.read_bytes()
    return result

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--runtime-receipt',type=Path)
    parser.add_argument('--backend-receipt',type=Path, help='Independently reviewed staging backend receipt')
    parser.add_argument('--environment',choices=['staging','production'])
    args=parser.parse_args()
    if bool(args.runtime_receipt)!=bool(args.environment):
        parser.error('Runtime receipt and environment must be supplied together')
    if bool(args.backend_receipt) != (args.environment == 'staging'):
        parser.error('Staging builds require the reviewed backend receipt file')
    frontend=SOURCE/'Dentomic-Frontend-2026-12-05-integration-03.zip'
    backend=SOURCE/'Dentomic-Backend-2026-12-05-integration-03.zip'
    config = json.loads(args.runtime_receipt.read_bytes()) if args.runtime_receipt else None
    runtime = (verified_staging_runtime(config, args.backend_receipt, backend) if args.environment == 'staging'
               else validate_config(config, args.environment) if config is not None else None)
    front=clinical_assets(load_archive(frontend),runtime)
    admin=admin_assets()
    back=load_archive(backend)
    output=args.output
    output.mkdir(parents=True,exist_ok=False)
    report={'state':'local deployment input; no upload or activation','environment':args.environment or 'unbound',
            'clinical_config_bound':bool(runtime),'admin_identity_bound':False,'artifacts':{},
            'source_archives':{p.name:sha256(p.read_bytes()).hexdigest() for p in (frontend,backend)}}
    def emit(name,files):
        report['artifacts'][name]=put_zip(output/name,files)
    emit('Dentomic-Clinical-Amplify.zip',front)
    emit('Dentomic-Admin-Amplify.zip',admin)
    deployment_source={n:b for n,b in back.items() if n in {'package.json','package-lock.json','cdk.json'} or n.startswith(('bin/','lib/','lambda/','scripts/')) and 'ownership-candidate' not in n}
    package=json.loads(deployment_source['package.json'])
    package['scripts']={name:command for name,command in package.get('scripts',{}).items() if not name.startswith('deploy:')}
    deployment_source['package.json']=json.dumps(package,indent=2).encode()
    emit('Dentomic-Clinical-Backend-Deployment-Source.zip',deployment_source)
    admin_root=ROOT/'inputs/application/admin-portal'
    emit('Dentomic-Admin-Backend-Wiring.zip',{name:(admin_root/name).read_bytes() for name in ('gateway.mjs','service.mjs')})
    lock=json.loads(back['package-lock.json'])['packages']
    sdk=dependency_files([key for key in package['dependencies'] if key.startswith('@aws-sdk/') or key=='aws-jwt-verify'],lock)
    shared={name:data for name,data in deployment_source.items() if name.startswith('lambda/shared/')}
    for function in FUNCTIONS:
        files={**sdk,**shared,f'lambda/{function}/index.mjs':deployment_source[f'lambda/{function}/index.mjs']}
        emit(f'Dentomic-Lambda-{function}.zip',files)
    report['lambda_handler']='lambda/<function>/index.handler, Node.js 24.x; reviewed stack configuration required'
    report['limits']=['No production or staging upload performed','Admin static shell has no preview sign-in or live identity adapter','Clinical report-only CSP is for staging review; merge existing headers and validate the complete policy','Staging runtime and production correspondence still need separately reviewed receipts']
    (output/'DEPLOYMENT-RECEIPT.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
    print(f'Created {len(report["artifacts"])} local artifacts. Config bound: {bool(runtime)}')

if __name__=='__main__':
    main()
