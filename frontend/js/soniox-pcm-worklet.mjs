const FRAME_SAMPLES=2048;

class DentomicSonioxPcm extends AudioWorkletProcessor {
  constructor(){
    super();
    this.reset();
    this.paused=false;
    this.finished=false;
    this.port.onmessage=({data})=>{
      if (data==='flush') {
        this.finished=true;
        this.flush();
        this.port.postMessage('flushed');
      } else if (data==='pause' && !this.finished) {
        this.paused=true;
        this.flush();
        this.port.postMessage('paused');
      } else if (data==='resume' && !this.finished) {
        this.paused=false;
      }
    };
  }

  reset(){
    this.bytes=new DataView(new ArrayBuffer(FRAME_SAMPLES*2));
    this.samples=0;
  }

  flush(){
    if (!this.samples) return;
    const frame=this.samples===FRAME_SAMPLES ? this.bytes.buffer : this.bytes.buffer.slice(0,this.samples*2);
    this.port.postMessage(frame,[frame]);
    this.reset();
  }

  process(inputs){
    // The graph's output stays silent. Only the selected mono input goes to the capture port.
    const mono=inputs[0]?.[0];
    if (!mono || this.paused || this.finished) return true;
    for (const sample of mono) {
      const limited=Number.isFinite(sample) ? Math.max(-1,Math.min(1,sample)) : 0;
      this.bytes.setInt16(this.samples*2, Math.round(limited*(limited<0 ? 32768 : 32767)), true);
      if (++this.samples===FRAME_SAMPLES) this.flush();
    }
    return true;
  }
}

registerProcessor('dentomic-soniox-pcm',DentomicSonioxPcm);
