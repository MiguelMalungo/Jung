// Two ways of speaking instead of typing:
//  - useRecorder: records a voice note that the server stores and transcribes;
//  - useDictation: the device's own speech recognition writes into the text box
//    (used when the server has no transcription service).
import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_SECONDS = 180;

export function useRecorder(onDone: (blob: Blob, seconds: number) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  const keep = useRef(true);
  const done = useRef(onDone);
  done.current = onDone;

  const supported = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const cleanup = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
    setRecording(false);
  }, []);

  const stop = useCallback((save = true) => {
    keep.current = save;
    const r = recorder.current;
    if (r && r.state !== 'inactive') r.stop();
    else cleanup();
  }, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        const length = Math.round((Date.now() - startedAt.current) / 1000);
        const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/mp4' });
        cleanup();
        if (keep.current && blob.size > 0) done.current(blob, length);
      };
      recorder.current = r;
      startedAt.current = Date.now();
      keep.current = true;
      setSeconds(0);
      setRecording(true);
      r.start();
      timer.current = setInterval(() => {
        const s = Math.round((Date.now() - startedAt.current) / 1000);
        setSeconds(s);
        if (s >= MAX_SECONDS) stop(true);
      }, 500);
    } catch {
      cleanup();
      setError('Não foi possível usar o microfone. Verifica a permissão nas definições do navegador.');
    }
  }, [cleanup, stop]);

  useEffect(() => () => stop(false), [stop]);

  return { supported, recording, seconds, error, start, stop };
}

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const out = useRef(onText);
  out.current = onText;
  const supported = !!recognitionClass();

  const stop = useCallback(() => {
    rec.current?.stop();
    rec.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Cls = recognitionClass();
    if (!Cls) return;
    const r = new Cls();
    r.lang = 'pt-PT';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) out.current(result[0].transcript.trim());
      }
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
    };
    r.onerror = () => {
      rec.current = null;
      setListening(false);
    };
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      rec.current = null;
      setListening(false);
    }
  }, []);

  useEffect(() => () => rec.current?.stop(), []);

  return { supported, listening, start, stop };
}
