"""Pure staging resource and request guards for the reviewed change set."""
from datetime import datetime, timedelta
from decimal import Decimal
import re
import json
from pathlib import Path
import sqlite3
from contextlib import closing


STAGING_ACCOUNT = '718376253441'
LIMITS = {'requests': 2000, 'lambda_gb_seconds': 5000,
          'storage_bytes': 1073741824, 'records': 200, 'log_bytes': 104857600}


def validate_controls(config, now):
    account = config['account']
    if account != STAGING_ACCOUNT:
        raise ValueError('Verified dentomic-staging account required')
    start = datetime.fromisoformat(config['start'])
    end = datetime.fromisoformat(config['expires'])
    if not start <= now < end or end - start > timedelta(hours=24):
        raise ValueError('Staging outside the approved window')
    capacity = {'lambda_concurrency': 1, 'api_rate': 1, 'api_burst': 2}
    if (any(type(config[k]) is not int or config[k] != v for k, v in capacity.items())
            or config['provider_mode'] != 'fixture' or config['teardown_verified'] is not True
            or config['linked_budget_verified'] is not True
            or not re.fullmatch(r'[A-Za-z0-9_.-]{1,120}', config['reservation_id'] or '')):
        raise ValueError('Staging financial or preventive gates incomplete')
    return end


def request_limits(config, now, usage, workload):
    """Return the next counters to reserve atomically before accepting fixture work."""
    validate_controls(config, now)
    if any(type(workload.get(k, 0)) is not int or workload.get(k, 0) < 0 for k in
           ('input_tokens', 'output_tokens', 'audio_seconds', 'storage_bytes', 'records', 'log_bytes')):
        raise ValueError('Valid measured synthetic use required')
    for key, limit in (('input_tokens', 4000), ('output_tokens', 1000), ('audio_seconds', 120)):
        if workload.get(key, 0) > limit:
            raise ValueError(f'{key} exceeds the fixture limit')
    gb_seconds = Decimal(str(workload['lambda_gb_seconds']))
    if not gb_seconds.is_finite() or gb_seconds <= 0:
        raise ValueError('Reserve the maximum Lambda duration and memory for this request')
    delta = {'requests': 1, 'lambda_gb_seconds': gb_seconds, **{
        k: workload.get(k, 0) for k in ('storage_bytes', 'records', 'log_bytes')}}
    next_usage = {k: Decimal(str(usage[k])) + delta[k] for k in LIMITS}
    if any(not value.is_finite() or value < delta[k] or value > LIMITS[k]
           for k, value in next_usage.items()):
        raise ValueError('Cumulative staging limit or counter integrity failure')
    return next_usage


def initialise_usage(path):
    """Create a fresh ledger once, before the approved window opens."""
    path = Path(path).resolve()
    with path.open('xb'):
        pass
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE usage (id INTEGER PRIMARY KEY CHECK (id = 1), '
                   'binding TEXT NOT NULL, counters TEXT NOT NULL)')
        db.execute('INSERT INTO usage VALUES (1, ?, ?)',
                   ('', json.dumps(dict.fromkeys(LIMITS, '0'))))


def reserve_usage(path, config, workload, *, clock):
    """Charge one attempted invocation before dispatch, including failed attempts."""
    path = Path(path).resolve()
    with closing(sqlite3.connect(path.as_uri() + '?mode=rw', uri=True)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        now = clock()
        validate_controls(config, now)
        binding = json.dumps([config[k] for k in ('account', 'reservation_id', 'start', 'expires')])
        existing, counters = db.execute('SELECT binding, counters FROM usage WHERE id = 1').fetchone()
        if existing and binding != existing:
            raise ValueError('Usage ledger belongs to a different staging window')
        totals = request_limits(config, now, json.loads(counters), workload)
        db.execute('UPDATE usage SET binding = ?, counters = ? WHERE id = 1',
                   (binding, json.dumps({key: str(value) for key, value in totals.items()})))
    return totals
