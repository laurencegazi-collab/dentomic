"""Import untrusted Dentomic release ZIPs offline without executing their contents."""

import argparse
import ctypes
from dataclasses import dataclass
import json
import os
from pathlib import Path
import re
import stat
import unicodedata
import zipfile


MAX_ARCHIVE = 128 * 1024 * 1024
MAX_FILE = 16 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
MAX_ENTRIES = 20_000
MAX_DEPTH = 3
TEXT_SUFFIXES = set("""
 .js .jsx .ts .tsx .mjs .cjs .vue .svelte .astro .html .htm .css .scss .less
 .json .jsonc .yaml .yml .toml .ini .cfg .conf .xml .properties .env
 .txt .md .rst .csv .tsv .sql .graphql .gql .svg .map .tf .tfvars .lock
 .py .rb .php .go .rs .java .kt .cs .sh .bash .ps1 .bat .cmd .npmrc
""".split())
TEXT_NAMES = {
    'dockerfile', 'makefile', 'procfile', 'license', 'readme', '.gitignore',
    '.dockerignore', '.editorconfig', '.nvmrc', '.python-version', '.npmrc',
    '.yarnrc', 'credentials', 'config',
}
VCS_DIRECTORIES = {'.git', '.hg', '.svn'}
PRIVATE_SUFFIXES = {'.pem', '.key', '.p12', '.pfx', '.jks', '.kdbx', '.keystore'}
PRIVATE_NAMES = {'id_rsa', 'id_ed25519', 'id_dsa', 'id_ecdsa'}
SOURCE_SUFFIXES = {'.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.html', '.htm', '.css', '.vue', '.svelte', '.py'}
BRANDING_SUFFIXES = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.avif'}
DEPENDENCY_FILES = {
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml',
    'yarn.lock', 'bun.lock', 'composer.json', 'composer.lock', 'cargo.toml',
    'cargo.lock', 'pyproject.toml', 'poetry.lock', 'uv.lock', 'requirements.txt',
    'gemfile', 'gemfile.lock', 'go.mod', 'go.sum',
}
RESERVED = re.compile(r'(?i)^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)')
KEY = (
    r'[\w.-]*(?:api[_-]?key|access[_-]?key(?:[_-]?id)?|secret(?:[_-]?key)?|'
    r'pass(?:word|phrase|wd)|(?:auth|access|refresh|session|bearer|id)[_-]?token|'
    r'credentials?|private[_-]?key|connection[_-]?string|database[_-]?url|'
    r'_authtoken|authorization|token)[\w.-]*'
)
PREFIX = rf'(?P<prefix>(?<![\w.$-])["\x27]?(?P<key>{KEY})["\x27]?[ \t]*[:=](?!=|>)[ \t]*)'
ASSIGNMENT = re.compile(
    PREFIX + r'''(?P<value>"(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*'|\$\{[A-Za-z_]\w*\}|[^"'\s,;\]}#]+)''',
    re.I,
)
SECRET_FIELD = re.compile(PREFIX, re.I)
KEY_BLOCK = re.compile(r'-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----')
TOKEN = re.compile(
    r'\b(?:AKIA[A-Z0-9]{16}|ASIA[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{20,}|'
    r'github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|'
    r'sk_(?:live|test)_[A-Za-z0-9]{12,}|AIza[A-Za-z0-9_-]{35}|'
    r'eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b'
)
AUTH = re.compile(r'(?i)\b(?:bearer|basic)[ \t]+([A-Za-z0-9._+/=-]{12,})')
URL_AUTH = re.compile(r'(?i)\b[a-z][a-z\d+.-]*://[^\s/@:"\x27]+:[^\s/@"\x27]+@')
EMAIL = re.compile(r'(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b')
PATIENT = re.compile(
    r'''(?ix) ["']?\b(?:patient[_ -]?(?:id|name|address|email|phone|dob|record)|'''
    r'''nhs[_ -]?(?:no|number)|date[_ -]?of[_ -]?birth|dob|medical[_ -]?record|'''
    r'''clinical[_ -]?notes?|consultation[_ -]?transcript)["']?\s*[:=,]\s*'''
    r'''(?:["'][^"'\r\n]+["']|\d[\d /-]{4,}|[A-Z][\w'-]+[ \t]+[A-Z][\w'-]+)'''
)
PATIENT_FIELD = re.compile(
    r'''(?ix) (?<![\w.-]) ["']? (?P<key>patient[ _-]?(?:id|name|address|email|phone|dob|record)|
    nhs[ _-]?(?:no|number)|date[ _-]?of[ _-]?birth|dob|medical[ _-]?record|
    clinical[ _-]?notes?|consultation[ _-]?transcript) ["']? [ \t]* [:=] [ \t]*
    (?P<literal>"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|`[^`\r\n]*`|\d[\d /-]{4,})'''
)
PATIENT_SLOT = re.compile(
    r'(?i)(?:\{\{\s*[\w.]+\s*\}\}|\$\{[\w.]+\}|\[[A-Z_ ]+\]|'
    r'patient (?:name|id|address|email|phone|dob)|date of birth|nhs number|'
    r'clinical notes?|consultation transcript|'
    r'(?:fictional|synthetic) (?:patient|example)(?: [A-Z])?|'
    r'(?:example|test) patient(?: [A-Z])?|(?:fictional|synthetic|example|test)[-_]patient[-_]\d{1,3}|'
    r'[A-Za-z0-9._+-]+@(?:example\.(?:com|org|net)|[a-z0-9.-]+\.invalid))'
)
PATIENT_PROSE = re.compile(
    r'(?i:\b(?:patient name|patient address|clinical notes|consultation transcript):)'
    r'[ \t]+(?P<value>[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+)+)(?=[ \t]*(?:[<.!?\r\n"\x27]|$))'
)
PATIENT_NAME = re.compile(
    r'(?i)(?:patient[_ .-]?(?:records?|exports?|data|notes?|list|[0-9])|'
    r'(?:clinical|consultation|session)[_ .-]?(?:notes?|transcripts?|exports?)|'
    r'nhs[_ .-]?(?:no|number)|(?:transcripts?|recordings?)\b)'
)
ENV_ENTRY = re.compile(r'(?m)^[ \t]*(?:export[ \t]+)?([A-Za-z_][\w.-]*)[ \t]*=[ \t]*([^\r\n]*)')
SAFE_ENV = {
    'PORT': r'\d{1,5}', 'NODE_ENV': r'(?:development|test|production)',
    'LOG_LEVEL': r'(?:debug|info|warn|error)', 'AWS_REGION': r'[a-z]{2}-[a-z]+-\d',
}
AMBIGUOUS = re.compile(
    r'(?i)\b(?:\d{3}[- ]\d{3}[- ]\d{4}|(?:\+44|0)[1-9]\d{2}[ -]?\d{3}[ -]?\d{3,4}|'
    r'\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2})\b'
)
LONG_LITERAL = re.compile(r'''["'][A-Za-z0-9+/=_-]{32,}["']''')
SOURCE_REFERENCE = re.compile(
    r'''(?x)
    (?: (?:await\s+)?[A-Za-z_$][\w$]*(?:\?*\.[A-Za-z_$][\w$]*)*
        (?:\[["'][A-Za-z_][\w.-]*["']\])?
      | (?:process\.env|import\.meta\.env|os\.environ)\[["'][A-Za-z_]\w*["']\]
      | (?:os\.getenv|os\.environ\.get|Deno\.env\.get|getenv)\(["'][A-Za-z_]\w*["']\)
    )(?=\s*(?:[,;}\])]|$|\?\?|\|\||&&|\n))'''
)
PUBLIC_FIELD = re.compile(
    r'(?i)(?:token[_-]?(?:type|endpoint|url|expiry|expires[_-]?in|count|limit|usage|name|path)|'
    r'(?:input|output|max|total|prompt|completion|cached)[_-]?tokens?|'
    r'(?:access[_-]?token|password|api[_-]?key|secret)[_-]?(?:field|label|type|length|name|hint|pattern|policy|enabled)|'
    r'password[_-]?(?:reset|rules)(?:[_-]?(?:url|path|template))?)'
)
SCHEMA_PROPERTY = re.compile(r'''\{\s*["']?(?:type|format|description|required|properties)["']?\s*:''', re.I)
OBJECT_PROPERTY = re.compile(r'''\{\s*(?:["'][\w.-]+["']|[A-Za-z_$][\w$]*)\s*:''')
SEMVER = re.compile(r'v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?')
PUBLIC_EMAIL = re.compile(
    r'(?i)(?:[^@]+@(?:example\.(?:com|org|net)|[a-z0-9.-]+\.invalid)|'
    r'(?:support|help|info|contact|privacy|dpo|hello|security|billing|noreply|no-reply)'
    r'@[a-z0-9.-]+\.[a-z]{2,})'
)
TEMPLATE_REFERENCE = re.compile(
    r'''`(?:Bearer[ \t]+)?\$\{[ \t]*[A-Za-z_$][\w$.?]*[ \t]*\}`''', re.I
)
SOURCE_EXPRESSION_LIMIT = 4096
SYMBOLIC_ATOM = re.compile(
    r'''\s+|(?:process\.env|import\.meta\.env|os\.environ)\[["'][A-Z_][A-Z0-9_]*["']\]|
    (?:os\.getenv|os\.environ\.get|Deno\.env\.get|getenv)\(["'][A-Z_][A-Z0-9_]*["']\)|
    \[["'](?:accessToken|idToken|refreshToken|token|authorization|Authorization)["']\]|
    \.(?:get|getItem)\(\s*["'](?:accessToken|idToken|refreshToken|token|authorization|Authorization)["']\s*\)|
    [A-Za-z_$][\w$]*|""|''|=>|[.!:?+\-/]+|[&|]{2}''', re.X,
)
SYMBOLIC_NUMBER = re.compile(r'\d{1,7}(?:\.\d{1,4})?\b')
FALLBACK_LITERAL = re.compile(
    r'''(?P<literal>"(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*')'''
    r'(?=\s*(?:[,;}\])]|$|\n))'
)
INTEGRITY = re.compile(r'sha(?:1|256|384|512)-[A-Za-z0-9+/]+={0,2}')
PACKAGE_NAME = re.compile(r'(?:@[a-z0-9_.-]+/)?[a-z0-9_.-]+', re.I)
DEPENDENCY_MAPS = {
    'dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies',
    'requires', 'overrides', 'resolutions',
}
DEPENDENCY_SECRET_OPTION = re.compile(
    r'(?i)(?:^|\s)--(?:api[-_]key|password|token|secret|authorization)(?:=|\s+)\S'
)
NHS_LIKE = re.compile(r'(?<!\d)\d{3}[- ]\d{3}[- ]\d{4}(?!\d)')
REFERENCE = re.compile(
    r'(?:\$\{[A-Za-z_][\w]*\}|\$[A-Za-z_][\w]*|'
    r'(?:process\.env|import\.meta\.env|os\.environ|settings|config)\.[\w.]+|'
    r'DENTOMIC_REPLACE_[A-Z_]+|null|undefined|None|true|false)',
)


class ImportRejected(Exception):
    """Fixed diagnostic categories only. Never include source text in exceptions."""


@dataclass
class Budget:
    entries: int = 0
    bytes: int = 0

    def reserve(self, entries, size):
        self.entries += entries
        self.bytes += size
        if self.entries > MAX_ENTRIES or self.bytes > MAX_TOTAL:
            raise ImportRejected('archive expansion limit')


def portable_parts(name):
    parts = name.removesuffix('/').split('/')
    if len(parts) > 24 or len(name) > 200 or any(
        not part or part in {'.', '..'} or part.endswith((' ', '.'))
        or RESERVED.match(part) or re.search(r'~\d', part)
        or any(c in '<>:"\\|?*' or unicodedata.category(c).startswith('C') for c in part)
        for part in parts
    ):
        raise ImportRejected('unsafe archive path')
    return tuple(parts)


def entries(archive, budget):
    """Check member types and Windows collisions before extracting any member."""
    infos = archive.infolist()
    budget.reserve(len(infos), sum(info.file_size for info in infos))
    paths = {}
    explicit = set()
    for info in infos:
        parts = portable_parts(info.orig_filename)
        kind = stat.S_IFMT(info.external_attr >> 16)
        if kind not in {0, stat.S_IFREG, stat.S_IFDIR} or info.external_attr & 0x400:
            raise ImportRejected('link, reparse point or special member')
        if info.is_dir() and info.file_size:
            raise ImportRejected('invalid directory member')
        if info.flag_bits & 1:
            raise ImportRejected('encrypted ZIP')
        if info.file_size > MAX_FILE:
            raise ImportRejected('member size limit')
        for length in range(1, len(parts) + 1):
            spelling = parts[:length]
            key = tuple(unicodedata.normalize('NFKC', part).casefold() for part in spelling)
            directory = length < len(parts) or info.is_dir()
            item = spelling, directory
            if paths.setdefault(key, item) != item:
                raise ImportRejected('archive path collision')
            if length == len(parts):
                if key in explicit:
                    raise ImportRejected('duplicate archive path')
                explicit.add(key)
        yield info, parts


def sensitive_name(name):
    return bool(
        EMAIL.search(name) or TOKEN.search(name) or AMBIGUOUS.search(name) or SECRET_FIELD.search(name)
        or PATIENT_NAME.search(name) or re.search(r'\d{10}|[A-Za-z0-9_+=-]{40,}', name)
    )


def report_path(parts):
    return '/'.join('[withheld-filename]' if sensitive_name(p) else p for p in parts)


def patient_content(text, context):
    if context == 'plain':
        return bool(PATIENT.search(text))
    for match in PATIENT_FIELD.finditer(text):
        value = match['literal'].strip('"\x27`').strip()
        if value and not PATIENT_SLOT.fullmatch(value):
            return True
    return any(not PATIENT_SLOT.fullmatch(match['value']) for match in PATIENT_PROSE.finditer(text))


def credential_shape(tail):
    """Describe syntax using a fixed vocabulary without returning source text."""
    if tail.startswith('`'):
        return 'credential template literal'
    if tail.startswith(('{', '[')):
        return 'credential mapping or list'
    if tail.startswith(('|', '>', '*', '&')):
        return 'credential block or alias'
    if re.match(r'(?:[\w.$?]+)?\(', tail):
        return 'credential function expression'
    if tail.startswith(('"', "'")):
        return 'incomplete credential literal'
    return 'ambiguous credential expression'


def symbolic_expression(tail, *, numeric=False):
    """Accept bounded source expressions with references and no credential literals."""
    depth = []
    offset = 0
    identifiers = 0
    limit = min(len(tail), SOURCE_EXPRESSION_LIMIT)
    while offset < limit:
        char = tail[offset]
        if not depth and char in ',;\r\n)]}':
            return identifiers > 0
        if char == '(' or char == '[' and not SYMBOLIC_ATOM.match(tail, offset):
            depth.append(char)
            offset += 1
        elif char in ')]':
            if not depth or depth.pop() != {')': '(', ']': '['}[char]:
                return False
            offset += 1
        elif char == ',' and depth:
            offset += 1
        else:
            if tail.startswith(('//', '/*'), offset):
                return False
            token = SYMBOLIC_ATOM.match(tail, offset) or (numeric and SYMBOLIC_NUMBER.match(tail, offset))
            if not token:
                return False
            if token[0][0].isalpha() or token[0][0] in '_$':
                identifiers += 1
            offset = token.end()
    return offset == len(tail) and not depth and identifiers > 0


def safe_template_reference(tail):
    expression = re.match(r'`(?:Bearer[ \t]+)?\$\{([^{}`\r\n]+)\}`', tail, re.I)
    return expression is not None and symbolic_expression(expression[1])


def scan_text(text, *, structured_json=False, dotenv=False, context='plain', source_code=False):
    """Return transformed text or None and category codes, never matched values."""
    if KEY_BLOCK.search(text):
        return None, [('private-key material', 'withheld')]
    if patient_content(text, context):
        return None, [('potential patient data', 'withheld for review')]
    actions = set()
    edits = []
    covered_until = 0
    for field in SECRET_FIELD.finditer(text):
        if field.start() < covered_until:
            continue
        key = field['key']
        tail = text[field.end():]
        if context in {'source', 'json'} and PUBLIC_FIELD.fullmatch(key):
            metadata = ASSIGNMENT.match(text, field.start())
            if metadata and re.fullmatch(
                r'\d{1,9}|true|false|["\x27](?:bearer|basic|password|api key|access token|'
                r'refresh token|token|password reset|https?://[^"\x27@?#]+)["\x27]',
                metadata['value'], re.I,
            ):
                continue
        if context in {'source', 'json'} and SCHEMA_PROPERTY.match(tail):
            continue
        if context == 'source':
            # References terminate at a delimiter. A literal fallback is inspected below.
            ref = SOURCE_REFERENCE.match(tail) or TEMPLATE_REFERENCE.match(tail)
            if ref:
                fallback = re.match(r'\s*(?:\?\?|\|\||&&)\s*', tail[ref.end():])
                if not fallback:
                    continue
                if symbolic_expression(tail):
                    continue
                start = ref.end() + fallback.end()
                literal = FALLBACK_LITERAL.match(tail, start)
                if literal and tail.startswith(('process.env.', 'import.meta.env.', 'process.env[')):
                    lo, hi = literal.span()
                    covered_until = field.end() + hi
                    quote = literal[0][0]
                    edits.append((field.end() + lo, field.end() + hi, f'{quote}DENTOMIC_REPLACE_SECRET{quote}'))
                    actions.add(('credential fallback literal', 'replaced with placeholder'))
                    continue
                return None, [('credential expression with fallback', 'withheld for review')]
            if symbolic_expression(tail, numeric=bool(PUBLIC_FIELD.fullmatch(key))) or safe_template_reference(tail):
                continue
            if OBJECT_PROPERTY.match(tail) or re.match(r'(?:\{\s*\}|\[\s*\])', tail):
                # Inner fields are visited by the same scan.
                continue
        match = ASSIGNMENT.match(text, field.start())
        if not match:
            if re.match(r'\r?\n[ \t]*(?:["\x27`|>]|[^\s]+$)', tail):
                return None, [('multiline credential assignment', 'withheld for review')]
            if text[field.end():field.end() + 1] in {'', '\n', '\r'}:
                continue
            shape = credential_shape(tail) if context == 'source' else 'ambiguous secret field'
            return None, [(shape, 'withheld for review')]
        raw = match['value']
        covered_until = match.end()
        quoted = raw.startswith(('"', "'"))
        inner = raw[1:-1] if quoted else raw
        if not inner or (REFERENCE.fullmatch(inner) and (
                not quoted or inner.startswith(('$', 'DENTOMIC_REPLACE_')))):
            continue
        if source_code and not quoted and raw in {'string', 'number', 'boolean', 'str', 'bytes'}:
            continue
        if (not quoted and raw[0] in ('"', "'", '`', '|', '>', '{', '[', '&', '*', '<')
                or not quoted and ('\\' in raw or '(' in raw)):
            shape = credential_shape(tail) if context == 'source' else 'complex secret field'
            return None, [(shape, 'withheld for review')]
        if not quoted:
            remainder = text[match.end():].partition('\n')[0]
            suffix = remainder.lstrip(' \t\r')
            if (suffix and suffix[0] not in '#,;]}'
                    or remainder.startswith('#')
                    or suffix.startswith(';') and suffix[1:].strip()):
                shape = credential_shape(tail) if context == 'source' else 'ambiguous secret field'
                return None, [(shape, 'withheld for review')]
        key = key.casefold()
        label = (
            'PASSWORD' if re.search(r'pass(?:word|phrase|wd)', key)
            else 'API_KEY' if re.search(r'(?:api|access)[_-]?key', key)
            else 'TOKEN' if re.search(r'token|authorization', key)
            else 'CONNECTION_URL' if re.search(r'url|connection', key)
            else 'SECRET'
        )
        placeholder = f'DENTOMIC_REPLACE_{label}'
        if quoted:
            placeholder = f'{raw[0]}{placeholder}{raw[0]}'
        elif structured_json:
            placeholder = json.dumps(placeholder)
        edits.append((*match.span('value'), placeholder))
        actions.add(('credential assignment', 'replaced with placeholder'))
    for start, end, replacement in reversed(edits):
        text = text[:start] + replacement + text[end:]
    if dotenv:
        for line in text.splitlines():
            if line.strip() and not line.lstrip().startswith('#') and not ENV_ENTRY.fullmatch(line):
                return None, [('complex dotenv syntax', 'withheld for review')]
        for match in reversed(list(ENV_ENTRY.finditer(text))):
            name, value = match.groups()
            if not value or REFERENCE.fullmatch(value.strip('"\x27')):
                continue
            if re.fullmatch(SAFE_ENV.get(name, r'(?!)'), value):
                continue
            text = text[:match.start(2)] + 'DENTOMIC_REPLACE_ENV_VALUE' + text[match.end(2):]
            actions.add(('unclassified environment value', 'replaced with placeholder; review required'))
    if URL_AUTH.search(text):
        text = URL_AUTH.sub(lambda match: match[0].partition('://')[0] + '://DENTOMIC_REPLACE_USER:DENTOMIC_REPLACE_PASSWORD@', text)
        actions.add(('credential-bearing URL', 'replaced with placeholders'))
    if AUTH.search(text):
        text = AUTH.sub('Bearer DENTOMIC_REPLACE_TOKEN', text)
        actions.add(('authentication header', 'replaced with placeholder'))
    if TOKEN.search(text):
        text = TOKEN.sub('DENTOMIC_REPLACE_TOKEN', text)
        actions.add(('recognisable credential token', 'replaced with placeholder'))
    if context in {'source', 'json'}:
        if NHS_LIKE.search(text):
            return None, [('ambiguous patient-number format', 'withheld for review')]
        text, count = redact_contacts(text)
        if count:
            actions.add(('possible personal identifier', 'replaced with placeholder'))
    elif any(not PUBLIC_EMAIL.fullmatch(match[0]) for match in EMAIL.finditer(text)) or AMBIGUOUS.search(text):
        return None, [('possible personal identifier', 'withheld for review')]
    if any(opaque_literal(match[0][1:-1]) for match in LONG_LITERAL.finditer(text)):
        return None, [('opaque literal', 'withheld for review')]
    return text, sorted(actions)


def redact_contacts(text):
    count = 0

    def email(match):
        nonlocal count
        if PUBLIC_EMAIL.fullmatch(match[0]):
            return match[0]
        count += 1
        return 'redacted-contact@example.invalid'

    text = EMAIL.sub(email, text)
    # Preserve ordinary dates. DOB and patient fields were assessed earlier.
    phones = re.compile(r'(?<![\w.])(?:\+44[ -]?\d{3,4}[ -]?\d{3}[ -]?\d{3,4}|0[1-9]\d{2}[ -]\d{3}[ -]\d{3,4})(?![\w.])')
    for match in reversed(list(phones.finditer(text))):
        # Keep JSON and source numeric syntax intact when replacing an unquoted number.
        text = text[:match.start()] + '00000000000' + text[match.end():]
        count += 1
    return text, count


def opaque_literal(value):
    if value.startswith('DENTOMIC_REPLACE_'):
        return False
    # Long descriptive identifiers have word separators and lack mixed numeric entropy.
    return not re.fullmatch(r'(?:[a-z]{3,}[-_]){2,}[a-z]{3,}|[a-z]{3,}(?:[A-Z][a-z]{2,}){3,}', value)


def dependency_findings(text, name):
    """Detect risky dependency metadata without ever rewriting its bytes."""
    if KEY_BLOCK.search(text) or URL_AUTH.search(text) or TOKEN.search(text) or AUTH.search(text):
        return [('credential in dependency metadata', 'withheld unchanged for review')]
    if not name.endswith('.json'):
        updated, findings = scan_text(text)
        return [('sensitive or ambiguous dependency metadata', 'withheld unchanged for review')] if (
            updated != text or findings
        ) else []
    try:
        document = json.loads(text)
    except ValueError:
        return [('invalid dependency JSON', 'withheld unchanged for review')]
    pending = [('', '', document)]
    while pending:
        parent, key, item = pending.pop()
        if isinstance(item, dict):
            pending.extend((key, child, value) for child, value in item.items())
        elif isinstance(item, list):
            pending.extend((parent, key, value) for value in item)
        elif isinstance(item, str):
            if ((key == 'integrity' and INTEGRITY.fullmatch(item))
                    or key == 'version' and SEMVER.fullmatch(item)):
                continue
            field = f'{json.dumps(key)}: {json.dumps(item)}'
            if patient_content(field, 'json'):
                return [('potential patient data in dependency metadata', 'withheld unchanged for review')]
            if parent in DEPENDENCY_MAPS and PACKAGE_NAME.fullmatch(key) and re.fullmatch(
                r'[v~^<>=*\d.xX| +,-]+', item
            ):
                continue
            if (
                re.fullmatch(KEY, key, re.I) and not PUBLIC_FIELD.fullmatch(key)
                and item and not REFERENCE.fullmatch(item)
                or SECRET_FIELD.search(item) or DEPENDENCY_SECRET_OPTION.search(item)
                or any(not PUBLIC_EMAIL.fullmatch(match[0]) for match in EMAIL.finditer(item))
                or key not in {'name', 'resolved'} and any(
                    opaque_literal(match[0][1:-1]) for match in LONG_LITERAL.finditer(json.dumps(item))
                )
            ):
                return [('sensitive or ambiguous dependency metadata', 'withheld unchanged for review')]
        elif type(item) is int and re.fullmatch(KEY, key, re.I) and not PUBLIC_FIELD.fullmatch(key):
            return [('sensitive or ambiguous dependency metadata', 'withheld unchanged for review')]
    return []


def sanitise_file(raw, name, *, branding=False):
    path = Path(name)
    suffix = path.suffix.lower()
    if suffix in PRIVATE_SUFFIXES or name.casefold() in PRIVATE_NAMES:
        return None, [('private-key or key-store format', 'withheld; content not scanned')]
    if branding and suffix in BRANDING_SUFFIXES:
        return None, [('binary branding asset', 'excluded from technical audit; content not scanned')]
    if (suffix not in TEXT_SUFFIXES and name.casefold() not in TEXT_NAMES
            and name.casefold() not in DEPENDENCY_FILES and not name.lower().startswith('.env.')):
        return None, [('unsupported file format', 'withheld; content not scanned')]
    try:
        encoding = 'utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8'
        original = raw.decode(encoding)
    except UnicodeError:
        return None, [('unsupported text encoding', 'withheld; content not scanned')]
    if '\x00' in original:
        return None, [('binary data in text file', 'withheld; content not scanned')]
    bom = original.startswith('\ufeff')
    content = original.removeprefix('\ufeff')
    if name.casefold() in DEPENDENCY_FILES:
        findings = dependency_findings(content, name.casefold())
        return (None, findings) if findings else (raw, [])
    updated, findings = scan_text(
        content, structured_json=suffix == '.json',
        dotenv=name.lower() == '.env' or name.lower().startswith('.env.') or suffix == '.env',
        source_code=suffix in SOURCE_SUFFIXES,
        context='source' if suffix in SOURCE_SUFFIXES else 'json' if suffix == '.json' else 'plain',
    )
    if updated is None:
        return None, findings
    if suffix in {'.csv', '.tsv', '.sql'}:
        return None, [('data-bearing file', 'withheld for review')]
    if suffix == '.json' and updated != content:
        try:
            json.loads(updated)
        except ValueError:
            return None, [('JSON redaction needs syntax review', 'withheld for review')]
    if updated == content:
        return raw, findings
    if encoding == 'utf-16':
        codec = 'utf-16-le' if raw.startswith(b'\xff\xfe') else 'utf-16-be'
        return raw[:2] + updated.encode(codec), findings
    return ('\ufeff' * bom + updated).encode(encoding), findings


def add_findings(report, parts, findings):
    for category, action in findings:
        report['findings'].append({
            'filename': report_path(parts), 'category': category, 'action': action,
        })


def write_new(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('xb') as stream:
        stream.write(data)


def extract(source, quarantine, working, label, budget, report, depth=0):
    with zipfile.ZipFile(source) as archive:
        members = list(entries(archive, budget))
        for info, parts in members:
            display = (*label, *parts)
            raw_path = quarantine.joinpath(*parts)
            # Reserve a generated namespace disjoint from source files.
            if any(part.casefold() == '__dentomic_nested__' for part in parts):
                raise ImportRejected('reserved nested archive directory')
            excluded = any(part.casefold() in VCS_DIRECTORIES for part in parts)
            if info.is_dir():
                raw_path.mkdir(parents=True, exist_ok=True)
                if not excluded and not any(sensitive_name(part) for part in parts):
                    working.joinpath(*parts).mkdir(parents=True, exist_ok=True)
                continue
            with archive.open(info) as stream:
                raw = stream.read(info.file_size + 1)
            if len(raw) != info.file_size:
                raise ImportRejected('invalid member length')
            write_new(raw_path, raw)
            if excluded:
                add_findings(report, display, [('version-control metadata', 'withheld; content not scanned')])
                continue
            if any(sensitive_name(part) for part in parts):
                add_findings(report, display, [('potential identifier in path', 'withheld for review; content not scanned')])
                continue
            if raw_path.suffix.lower() == '.zip':
                if depth >= MAX_DEPTH:
                    add_findings(report, display, [('nested archive depth limit', 'withheld; content not scanned')])
                    continue
                nested = ('__dentomic_nested__', *parts)
                try:
                    extract(raw_path, quarantine.joinpath(*nested), working.joinpath(*nested),
                            (*display, '[nested]'), budget, report, depth + 1)
                except (zipfile.BadZipFile, NotImplementedError):
                    raise ImportRejected('unreadable nested ZIP') from None
                add_findings(report, display, [('nested ZIP', 'expanded under __dentomic_nested__; original container withheld')])
                continue
            cleaned, findings = sanitise_file(
                raw, raw_path.name, branding=parts[0].lower() in {'img', 'images', 'branding'},
            )
            add_findings(report, display, findings)
            if cleaned is not None:
                write_new(working.joinpath(*parts), cleaned)
                report['files_copied'] += 1


def validate_local(path):
    """Reject common redirectors before touching their targets."""
    path = Path(os.path.abspath(path))
    if os.name == 'nt' and str(path).startswith('\\\\'):
        raise ImportRejected('network or device path')
    if os.name == 'nt' and ctypes.windll.kernel32.GetDriveTypeW(ctypes.c_wchar_p(path.anchor)) == 4:
        raise ImportRejected('mapped network drive')
    for item in (*reversed(path.parents), path):
        try:
            info = item.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & 0x400:
            raise ImportRejected('linked or redirected path')
    return path


def run_import(frontend, backend, destination):
    destination = validate_local(destination)
    if not destination.parent.is_dir():
        raise ImportRejected('output parent must exist')
    quarantine = destination / 'quarantine'
    staging = quarantine / 'incomplete-working'
    report = {'version': 2, 'status': 'incomplete', 'files_copied': 0, 'findings': []}
    budget = Budget()
    sources = [validate_local(path) for path in (frontend, backend)]
    for source in sources:
        if not source.is_file() or source.suffix.lower() != '.zip' or source.stat().st_size > MAX_ARCHIVE:
            raise ImportRejected('expected a local ZIP within the archive size limit')
    destination.mkdir(mode=0o700, exist_ok=False)
    quarantine.mkdir(mode=0o700)
    try:
        for label, source in zip(('frontend', 'backend'), sources):
            component = staging / label
            component.mkdir(parents=True)
            extract(source, quarantine / label, component, (label,), budget, report)
    except ImportRejected as error:
        add_findings(report, ('[archive]',), [(str(error), 'import stopped; no working copy published')])
    except (OSError, RuntimeError, zipfile.BadZipFile, ValueError, NotImplementedError):
        add_findings(report, ('[archive]',), [('unreadable archive or local I/O failure', 'import stopped; no working copy published')])
    else:
        report['status'] = 'review required' if report['findings'] else 'scan completed'
    write_new(destination / 'report.json', (json.dumps(report, indent=2) + '\n').encode('utf-8'))
    if report['status'] != 'incomplete':
        staging.rename(destination / 'working')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--frontend', type=Path, required=True)
    parser.add_argument('--backend', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True, help='New directory in a private local parent')
    args = parser.parse_args()
    try:
        report = run_import(args.frontend, args.backend, args.output)
    except (ImportRejected, OSError, ValueError):
        print('Import could not complete. Check local ZIP paths, limits and the new output directory.')
        return 2
    print('Import status:', report['status'])
    print('See report.json in the requested output directory.')
    return {'incomplete': 2, 'review required': 1, 'scan completed': 0}[report['status']]


if __name__ == '__main__':
    raise SystemExit(main())
