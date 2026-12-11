// Speechmatics JSON v2 -> the browser's timed token contract.
export function parseTranscript(doc) {
  if (!Array.isArray(doc?.results)) throw new Error('invalid_transcript');
  const words = [];
  for (const r of doc.results) {
    if (!['word','punctuation'].includes(r.type)) continue;
    const w = r.alternatives?.[0]?.content;
    if (typeof w !== 'string' || !w || !Number.isFinite(r.start_time) || !Number.isFinite(r.end_time) || r.end_time < r.start_time) throw new Error('invalid_transcript_token');
    words.push({w,s:r.start_time,e:r.end_time,...(r.type === 'punctuation' && r.attaches_to !== 'next' ? {p:'attach'} : {})});
  }
  let text = '';
  for (let i=0;i<words.length;i++) { const x=words[i]; text += (!text || x.p==='attach' ? '' : ' ') + x.w; }
  return {words,text};
}
