"""Calculate proposed cost scenarios from supplied quantities and unit rates."""

import argparse
from collections import defaultdict
import csv
from decimal import Decimal, InvalidOperation
from pathlib import Path
import re


def model(rows, sessions, clinicians):
    totals = defaultdict(Decimal)
    missing = defaultdict(list)
    for row in rows:
        currency = row['currency']
        if not re.fullmatch('[A-Z]{3}', currency):
            raise ValueError('Provide the ISO currency for each line.')
        group = row['scenario'], currency
        if not row['quantity'] or not row['unit_rate']:
            missing[group].append(row['component'])
            continue
        quantity, rate = Decimal(row['quantity']), Decimal(row['unit_rate'])
        if not quantity.is_finite() or not rate.is_finite() or quantity < 0 or rate < 0:
            raise ValueError('Amounts must be finite and non-negative.')
        totals[group] += quantity * rate
    for scenario, currency in sorted(totals.keys() | missing.keys()):
        total = totals[scenario,currency]
        unknown = missing[scenario,currency]
        yield f'{scenario} | {currency} | ' + (
            f'Incomplete. Known subtotal {total:.2f}; missing {", ".join(unknown)}' if unknown else
            f'{total:.2f} scenario cost | per session {total/sessions:.2f} | per active clinician {total/clinicians:.2f}'
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--sessions', type=int, required=True)
    parser.add_argument('--clinicians', type=int, required=True)
    args = parser.parse_args()
    if min(args.sessions, args.clinicians) < 1:
        parser.error('Scenario session and clinician counts must be positive.')
    try:
        with args.input.open(encoding='utf-8-sig', newline='') as f:
            lines = list(model(csv.DictReader(f), args.sessions, args.clinicians))
    except (InvalidOperation, KeyError, ValueError) as error:
        parser.exit(2, f'Could not calculate the scenario: {type(error).__name__}\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
