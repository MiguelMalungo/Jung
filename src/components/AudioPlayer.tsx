// Plays the morning ritual. When the server made a voice recording it plays that;
// otherwise it reads the same text with the device's own Portuguese voice.
import { useEffect, useRef, useState } from 'react';

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function PlayGlyph({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
      {playing ? (
        <>
          <rect x="7" y="6" width="3.2" height="12" />
          <rect x="13.8" y="6" width="3.2" height="12" />
        </>
      ) : (
        <path d="M8 5.5v13l11-6.5z" />
      )}
    </svg>
  );
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang.replace('_', '-').toLowerCase() === 'pt-pt') ?? voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ?? null;
}

export function AudioPlayer({ src, text }: { src: string | null; text: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const useFile = !!src && !failed;

  // Stop everything when leaving the screen.
  useEffect(
    () => () => {
      audioRef.current?.pause();
      if (canSpeak) window.speechSynthesis.cancel();
    },
    [canSpeak],
  );

  if (!useFile && !canSpeak) return null;

  const toggleFile = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setFailed(true));
    else el.pause();
  };

  const toggleSpeech = () => {
    const synth = window.speechSynthesis;
    if (playing) {
      synth.cancel();
      setPlaying(false);
      return;
    }
    synth.cancel();
    // Long texts are cut short by some browsers, so each paragraph is spoken on its own.
    const parts = text
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const voice = pickVoice();
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang ?? 'pt-PT';
      if (voice) u.voice = voice;
      u.rate = 0.94;
      if (i === parts.length - 1) u.onend = () => setPlaying(false);
      u.onerror = () => setPlaying(false);
      synth.speak(u);
    });
    setPlaying(true);
  };

  return (
    <div className={playing ? 'leitor leitor--a-tocar' : 'leitor'}>
      <button type="button" className="leitor-botao" onClick={useFile ? toggleFile : toggleSpeech} aria-label={playing ? 'Pausar a leitura' : 'Ouvir o ritual de hoje'}>
        <PlayGlyph playing={playing} />
      </button>
      <div className="leitor-corpo">
        <span className="leitor-titulo">{playing ? 'A ler o teu ritual' : 'Ouvir o ritual'}</span>
        {useFile ? (
          <>
            <span className="leitor-barra" aria-hidden="true">
              <span style={{ width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }} />
            </span>
            <span className="quieto pequeno">
              {clock(time)} de {clock(duration)}
            </span>
          </>
        ) : (
          <span className="quieto pequeno">Lido pela voz deste dispositivo</span>
        )}
      </div>
      {useFile ? (
        <audio
          ref={audioRef}
          src={src ?? undefined}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setTime(0);
          }}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  );
}
