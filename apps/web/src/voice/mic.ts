/** The microphone, as 40 ms pieces of 16 kHz sound. Nothing is recorded: a piece is heard and forgotten. */
import workletUrl from './mic-worklet.js?url&no-inline';

export interface Mic {
  close(): void;
}
/* the model learnt from untouched sound, so the browser's own processing stays off */
const RAW: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

/** Call it in the tap itself: Safari starts sound only from there. `onEnd`: the microphone was taken away (a call). */
export async function openMic(onPiece: (x: Float32Array<ArrayBuffer>) => void, onEnd: () => void): Promise<Mic> {
  const ctx = new AudioContext();
  let stream: MediaStream | null = null,
    closed = false;
  const close = () => {
    closed = true;
    stream?.getTracks().forEach((t) => t.stop());
    if (ctx.state !== 'closed') void ctx.close();
  };
  let heard = 0,
    peak = 0,
    node: AudioWorkletNode | null = null;
  const connect = async (audio: MediaTrackConstraints | true) => {
    const s = await navigator.mediaDevices.getUserMedia({ audio });
    if (closed) return s.getTracks().forEach((t) => t.stop());
    stream?.getTracks().forEach((t) => t.stop());
    stream = s;
    s.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (!closed && stream === s) onEnd();
    });
    ctx.createMediaStreamSource(s).connect(node!);
  };
  try {
    void ctx.resume();
    await ctx.audioWorklet.addModule(workletUrl);
    node = new AudioWorkletNode(ctx, 'daroon-mic');
    node.port.onmessage = (e: MessageEvent<Float32Array<ArrayBuffer>>) => {
      if (closed) return;
      const x = e.data;
      if (heard >= 0) {
        for (const v of x) peak = Math.max(peak, Math.abs(v));
        heard += x.length;
        // some phones give silence without their own processing: after two seconds of it, ask again with it on
        if (peak > 0.001) heard = -1;
        else if (heard > 32000) {
          heard = -1;
          connect(true).catch(() => {});
        }
      }
      onPiece(x);
    };
    await connect(RAW);
    if (ctx.state === 'suspended') await ctx.resume();
  } catch (e) {
    close();
    throw e;
  }
  return { close };
}
