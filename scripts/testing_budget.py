"""Offline one-off testing spend guard and staging-only AWS Budget input."""
import argparse
import csv
from datetime import datetime
from decimal import Decimal, ROUND_DOWN
import json
from pathlib import Path
import re
import sys


LIMIT = Decimal('35.00')
RESERVE = Decimal('15.00')
STAGING_ACCOUNT = '718376253441'
PENNY = Decimal('0.01')
FIELDS = ('charge_id', 'supplier', 'batch', 'status', 'gbp_including_vat', 'evidence')
ACTIVE = {'actual', 'estimated', 'pending', 'committed'}
STOP = {'pending', 'estimated', 'actual'}


def money(raw):
    value = Decimal(raw)
    if not value.is_finite() or value < 0 or value != value.quantize(PENNY):
        raise ValueError('Use a nonnegative amount in GBP including VAT, to penny precision')
    return value


def exposure(path):
    latest = {}
    with path.open(encoding='utf-8-sig', newline='') as handle:
        reader = csv.DictReader(handle)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError('Unexpected testing ledger columns')
        for row in reader:
            if (row['status'] not in ACTIVE | {'cancelled'} or not row['charge_id']
                    or not row['evidence'] or not row['batch'] or not row['supplier']):
                raise ValueError('Incomplete charge record')
            amount = money(row['gbp_including_vat'])
            previous = latest.get(row['charge_id'])
            if previous and ((row['supplier'], row['batch']) != previous[:2]
                             or previous[2] == 'cancelled'
                             or (previous[2] == 'actual' and row['status'] != 'actual')):
                raise ValueError('Invalid updates to an existing charge')
            latest[row['charge_id']] = (row['supplier'], row['batch'], row['status'], amount)
    total = sum((row[3] for row in latest.values() if row[2] in ACTIVE), Decimal('0'))
    incurred = sum((row[3] for row in latest.values() if row[2] in STOP), Decimal('0'))
    return latest, total, incurred


def allowance(path, forecast):
    _, total, incurred = exposure(path)
    if incurred >= LIMIT:
        return 'STOP_AND_TEARDOWN', total
    if total >= LIMIT or total + forecast > LIMIT:
        return 'DENY_NEW_TESTING', total
    return 'WITHIN_LIMIT', total


def reserve(path, charge_id, supplier, batch, amount, evidence):
    """Serialise reservations on the shared ledger. Keep a lock after a crash for review."""
    if not all(re.fullmatch(r'[A-Za-z0-9_. /:-]{1,120}', x) for x in (charge_id, supplier, batch, evidence)):
        raise ValueError('Use screened identifiers and a billing reconciliation reference')
    if amount <= 0:
        raise ValueError('A paid run requires a positive reservation')
    lock = path.with_suffix(path.suffix + '.lock')
    with lock.open('x', encoding='utf-8') as marker:
        marker.write(charge_id + '\n')
    try:
        latest, _, _ = exposure(path)
        state, _ = allowance(path, amount)
        if charge_id in latest or state != 'WITHIN_LIMIT':
            raise ValueError('Duplicate reservation or cost limit reached')
        with path.open('a', encoding='utf-8', newline='') as handle:
            csv.writer(handle).writerow((charge_id, supplier, batch, 'committed', str(amount), evidence))
    finally:
        lock.unlink()


def aws_budget(account, planned_gross, usd_per_gbp, vat, start, end):
    if account != STAGING_ACCOUNT:
        raise ValueError('Verified dentomic-staging account required')
    if (not usd_per_gbp.is_finite() or usd_per_gbp <= 0 or not vat.is_finite() or vat < 0
            or vat > 1 or planned_gross <= 0 or planned_gross > LIMIT):
        raise ValueError('Invalid staging envelope, FX or VAT')
    seconds = (end - start).total_seconds()
    if not 0 < seconds <= 86400:
        raise ValueError('Approved window must be at most 24 hours')
    usd = (planned_gross / (1 + vat) * usd_per_gbp).quantize(PENNY, rounding=ROUND_DOWN)
    if usd <= 0:
        raise ValueError('Budget rounds below billing precision')
    # Budget is a billing monitor. The 24-hour access and teardown clock is enforced separately.
    first = start.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    next_month = (first.replace(year=first.year + 1, month=1) if first.month == 12
                  else first.replace(month=first.month + 1))
    if end > next_month:
        raise ValueError('Choose a test window inside one billing month')
    return {
        'Budget': {'BudgetName': 'Dentomic-Staging-Initial-Test-OneOff', 'BudgetType': 'COST',
                   'TimeUnit': 'MONTHLY', 'TimePeriod': {'Start': first.isoformat(), 'End': next_month.isoformat()},
                   'BudgetLimit': {'Amount': str(usd), 'Unit': 'USD'},
                   'CostFilters': {'LinkedAccount': [account]},
                   'CostTypes': {'IncludeTax': False, 'IncludeCredit': False, 'IncludeRefund': False}},
        'NotificationsWithSubscribers': [
            {'Notification': {'NotificationType': kind, 'ComparisonOperator': 'GREATER_THAN',
                              'Threshold': threshold, 'ThresholdType': 'PERCENTAGE'},
             'Subscribers': [{'SubscriptionType': 'EMAIL', 'Address': 'hello@dentomic.co.uk'}]}
            for kind, threshold in [('ACTUAL', 50), ('ACTUAL', 80), ('ACTUAL', 100), ('FORECASTED', 100)]],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ledger', type=Path)
    parser.add_argument('--forecast-gross', default='0')
    parser.add_argument('--reconciled-evidence', help='Current billing and supplier reconciliation reference')
    parser.add_argument('--reserve', nargs=3, metavar=('CHARGE', 'SUPPLIER', 'BATCH'))
    parser.add_argument('--aws-budget', nargs=5, metavar=('STAGING_ACCOUNT', 'USD_PER_GBP', 'VAT_FRACTION',
                                                        'START_UTC', 'END_UTC'))
    args = parser.parse_args()
    try:
        forecast = money(args.forecast_gross)
        state, total = allowance(args.ledger, forecast)
        if args.reserve and args.aws_budget:
            raise ValueError('Prepare the budget and reserve spending as separate operations')
        if args.aws_budget or args.reserve:
            if state != 'WITHIN_LIMIT' or not args.reconciled_evidence or forecast <= 0:
                raise ValueError('Current reconciliation and available positive allowance required')
            if args.reserve:
                reserve(args.ledger, *args.reserve, forecast, args.reconciled_evidence)
                print('Committed reservation recorded. Apply approved staging gates before incurring cost.')
            else:
                account, fx, vat, start, end = args.aws_budget
                period = [datetime.fromisoformat(x.replace('Z', '+00:00')) for x in (start, end)]
                if any(x.utcoffset() is None or x.utcoffset().total_seconds() for x in period):
                    raise ValueError('UTC period required')
                print(json.dumps(aws_budget(account, forecast, Decimal(fx), Decimal(vat), *period), indent=2))
            return 0
    except (ArithmeticError, OSError, ValueError):
        print('HOLD: ledger is unavailable or invalid')
        return 2
    if state == 'WITHIN_LIMIT' and not args.reconciled_evidence:
        state = 'HOLD: current supplier reconciliation required'
    print(json.dumps({'status': state, 'recorded_gross_gbp': str(total),
                      'maximum_new_gross_gbp': str(max(Decimal(0), LIMIT - total)), 'reserve_gbp': str(RESERVE)}))
    return 0 if state == 'WITHIN_LIMIT' else 1


if __name__ == '__main__':
    sys.exit(main())
