"""Fixed public availability probe and screened purge outcome signal."""
import http.client
import json
import ssl


HOST = 'app.dentomic.co.uk'
COMMON_FAILURES = ('smQueueWriteFailures', 'smMarkerFailures', 'smJobsFailed',
                   'smPendingJobsFailing', 'smPendingJobsAbandoned', 'smPendingSessionsFailing',
                   'smOutstanding')
NIGHTLY_FAILURES = ('recordsKeptAudioFailed', 'recordsExpiryUnsound', 'orphansFailed', 'tombstonesFailed')


def public_availability(connection_factory=http.client.HTTPSConnection):
    connection = connection_factory(HOST, timeout=5, context=ssl.create_default_context())
    try:
        connection.request('HEAD', '/', headers={'User-Agent': 'Dentomic-Availability/1.0'})
        response = connection.getresponse()
        # Report only a numeric class. Do not follow redirects or read a response body.
        family = response.status // 100
        return {'transport_ok': 1, 'available': int(family in (2, 3)), 'http_status_class': family}
    except (OSError, http.client.HTTPException):
        return {'transport_ok': 0, 'available': 0, 'http_status_class': 0}
    finally:
        connection.close()


def purge_outcome(counts):
    """Derive a signal from the handler's in-memory result, without reading log events."""
    if counts.get('dryRun') is not False or type(counts.get('supplierOnly')) is not bool:
        return None
    supplier = counts['supplierOnly']
    failures = COMMON_FAILURES if supplier else COMMON_FAILURES + NIGHTLY_FAILURES
    success = counts.get('supplierCleanupComplete') is True and all(
        type(counts.get(field)) is int and counts[field] == 0 for field in failures)
    return {'mode': 'supplier' if supplier else 'nightly', 'completed': 1,
            'succeeded': int(success), 'failed': int(not success)}


def reconcile_purge_window(deliveries, completions, failures, *, window_closed):
    """Classify screened counters for one expected nightly run after its grace window."""
    if any(value is not None and (type(value) is not int or value < 0)
           for value in (deliveries, completions, failures)):
        raise ValueError('Use non-negative integer counters or None for unobserved')
    if window_closed is not True:
        return 'pending_window'
    if any(value is None for value in (deliveries, completions, failures)):
        return 'unobserved'
    if failures:
        return 'failed'
    if deliveries == completions == 1:
        return 'completed'
    if deliveries == completions == 0:
        return 'delivery_missing'
    if deliveries == 1 and completions == 0:
        return 'delivered_without_completion'
    return 'unexpected_counts'


if __name__ == '__main__':
    print(json.dumps(public_availability()))
