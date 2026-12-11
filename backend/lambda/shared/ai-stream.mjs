const streamErrors = {
  throttlingException: 'rate_limited',
  serviceUnavailableException: 'model_unavailable',
  validationException: 'bad_request',
  modelStreamErrorException: 'incomplete_output',
  internalServerException: 'ai_error',
};

export async function consumeDraftStream(stream, send) {
  let text = '', usage = null, stop = null;
  for await (const event of stream) {
    for (const [key, code] of Object.entries(streamErrors)) {
      if (Object.hasOwn(event, key)) return { t: 'error', code };
    }
    const delta = event.contentBlockDelta?.delta?.text;
    if (typeof delta === 'string' && delta) {
      text += delta;
      send({ t: 'delta', text: delta });
    }
    if (event.messageStop) stop = event.messageStop.stopReason;
    if (event.metadata?.usage) usage = event.metadata.usage;
  }
  if (!text.trim() || (stop !== 'end_turn' && stop !== 'stop_sequence')) {
    return { t: 'error', code: 'incomplete_output' };
  }
  return { t: 'done', text, stop, usage };
}
