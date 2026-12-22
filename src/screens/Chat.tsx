// "Conversa": where the person brings what happened (a trigger, a screenshot of a
// chat, a voice note, a dream) and always leaves with one concrete piece of work.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { Attachment, ChatContext, ChatMessage } from '../../shared/types';
import { api, errorText, sendChat, upload } from '../api';
import { CrisisCard, DemoNotice, Erro, WorkCard } from '../components/bits';
import { useDictation, useRecorder } from '../components/voice';
import { useSession } from '../session';

interface Page {
  messages: ChatMessage[];
  hasMore: boolean;
}

const KEY = ['chat'] as const;

const CONTEXTS: { value: ChatContext; label: string; placeholder: string }[] = [
  { value: 'conversa', label: 'Conversa', placeholder: 'O que se passa?' },
  { value: 'gatilho', label: 'Gatilho', placeholder: 'O que aconteceu, quem estava e o que sentiste no corpo?' },
  { value: 'sonho', label: 'Sonho', placeholder: 'Conta o sonho no presente, como se estivesse a acontecer.' },
  { value: 'imaginacao', label: 'Imaginação ativa', placeholder: 'Com que figura falaste? O que te disse?' },
];
const CONTEXT_LABEL: Record<ChatContext, string> = { conversa: '', gatilho: 'Gatilho', sonho: 'Sonho', imaginacao: 'Imaginação ativa' };

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </>
  );
}

function Attachments({ items }: { items: Attachment[] }) {
  if (!items.length) return null;
  return (
    <div className="anexos">
      {items.map((a) =>
        a.kind === 'image' ? (
          <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="anexo-imagem">
            <img src={a.url} alt="Captura enviada" loading="lazy" />
          </a>
        ) : (
          <div key={a.id} className="anexo-audio">
            <audio controls preload="none" src={a.url} />
            {a.transcript ? <p className="quieto pequeno">Transcrição: {a.transcript}</p> : <p className="quieto pequeno">Esta nota de voz não foi transcrita.</p>}
          </div>
        ),
      )}
    </div>
  );
}

function Message({ m }: { m: ChatMessage }) {
  if (m.role === 'user') {
    return (
      <div className="mensagem mensagem--tu">
        {CONTEXT_LABEL[m.context] ? <p className="mensagem-contexto">{CONTEXT_LABEL[m.context]}</p> : null}
        <Attachments items={m.attachments} />
        {m.text ? <p className="palavras-tuas">{m.text}</p> : null}
      </div>
    );
  }
  return (
    <div className="mensagem mensagem--jung">
      <div className="texto-jung">
        <Paragraphs text={m.text} />
      </div>
      {m.crisis ? <CrisisCard /> : null}
      {m.work ? <WorkCard work={m.work} /> : null}
      {m.mode === 'demo' ? <p className="quieto pequeno">Resposta de demonstração.</p> : null}
    </div>
  );
}

export function Chat() {
  const { capabilities } = useSession();
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const draft = (location.state as { draft?: string; context?: ChatContext } | null) ?? null;

  const [text, setText] = useState(draft?.draft ?? '');
  const [context, setContext] = useState<ChatContext>(draft?.context ?? 'conversa');
  const [pending, setPending] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(0);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [optimistic, setOptimistic] = useState<ChatMessage | null>(null);
  const [stream, setStream] = useState('');
  const [error, setError] = useState<string | null>(null);

  const scroller = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const latest = useQuery({ queryKey: KEY, queryFn: () => api<Page>('/chat/messages'), staleTime: 0 });
  const messages = [...older, ...(latest.data?.messages ?? [])];
  const hasMore = olderMore ?? latest.data?.hasMore ?? false;

  // Stay at the newest words unless the person has scrolled up to reread.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, stream, optimistic, pending.length]);

  const addFiles = useCallback(
    async (files: File[], kind: 'image' | 'audio', seconds = 0) => {
      setError(null);
      for (const file of files) {
        setUploading((n) => n + 1);
        try {
          const form = new FormData();
          form.append('file', file);
          form.append('kind', kind);
          if (kind === 'audio') form.append('seconds', String(seconds));
          const attachment = await upload<Attachment>('/uploads', form);
          setPending((list) => (list.length >= 4 ? list : [...list, attachment]));
        } catch (e) {
          setError(errorText(e));
        } finally {
          setUploading((n) => n - 1);
        }
      }
    },
    [],
  );

  const recorder = useRecorder((blob, seconds) => {
    const ext = blob.type.includes('webm') ? 'webm' : 'm4a';
    void addFiles([new File([blob], `nota.${ext}`, { type: blob.type })], 'audio', seconds);
  });
  const dictation = useDictation((spoken) => setText((t) => (t ? `${t.trimEnd()} ${spoken}` : spoken)));
  const useServerVoice = capabilities.transcription && recorder.supported;
  const micAvailable = useServerVoice || dictation.supported;
  const micActive = recorder.recording || dictation.listening;

  const toggleMic = () => {
    if (useServerVoice) {
      if (recorder.recording) recorder.stop(true);
      else void recorder.start();
    } else if (dictation.listening) dictation.stop();
    else dictation.start();
  };

  const loadOlder = async () => {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    stick.current = false;
    try {
      const page = await api<Page>(`/chat/messages?before=${encodeURIComponent(first.createdAt)}`);
      setOlder((o) => [...page.messages, ...o]);
      setOlderMore(page.hasMore);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoadingOlder(false);
    }
  };

  const canSend = !sending && uploading === 0 && !recorder.recording && (text.trim().length > 0 || pending.length > 0);

  const send = async () => {
    if (!canSend) return;
    if (dictation.listening) dictation.stop();
    const body = { text: text.trim(), context, attachmentIds: pending.map((a) => a.id) };
    const mine = pending;
    setSending(true);
    setError(null);
    setStream('');
    stick.current = true;
    setOptimistic({ id: 'a-enviar', role: 'user', text: body.text, context, attachments: mine, work: null, mode: null, crisis: false, createdAt: new Date().toISOString() });
    setText('');
    setPending([]);
    const append = (m: ChatMessage) =>
      qc.setQueryData<Page>(KEY, (old) => ({ hasMore: old?.hasMore ?? false, messages: [...(old?.messages ?? []).filter((x) => x.id !== m.id), m] }));
    let accepted = false;
    try {
      await sendChat(body, (event) => {
        if (event.type === 'user') {
          accepted = true;
          setOptimistic(null);
          append(event.message);
        } else if (event.type === 'delta') {
          setStream((s) => s + event.text);
        } else if (event.type === 'done') {
          setStream('');
          append(event.message);
          void qc.invalidateQueries({ queryKey: ['work'] });
        } else {
          setStream('');
          setError(event.message);
        }
      });
    } catch (e) {
      setError(errorText(e));
      if (!accepted) {
        // Nothing was saved: give the words and attachments back.
        setText(body.text);
        setPending(mine);
      }
    } finally {
      setOptimistic(null);
      setStream('');
      setSending(false);
      if (accepted) void qc.invalidateQueries({ queryKey: KEY });
    }
  };

  // A draft handed over by another screen is used once.
  const hasDraft = !!draft;
  useEffect(() => {
    if (hasDraft) navigate('.', { replace: true, state: null });
  }, [hasDraft, navigate]);

  const placeholder = CONTEXTS.find((c) => c.value === context)?.placeholder ?? '';
  const empty = latest.isSuccess && !messages.length && !optimistic;

  return (
    <main className="conversa">
      <div
        className="conversa-fio"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        <div className="conversa-coluna">
          <h1 className="so-leitor">Conversa</h1>
          <DemoNotice />
          {hasMore ? (
            <button type="button" className="botao botao--texto botao--pequeno" disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? 'A carregar' : 'Ver mensagens anteriores'}
            </button>
          ) : null}
          {latest.isError ? <Erro>{errorText(latest.error)}</Erro> : null}
          {empty ? (
            <div className="conversa-vazia">
              <p className="texto-jung">Traz o que aconteceu.</p>
              <p className="quieto">
                Uma discussão, uma mensagem que te deixou a ferver, uma captura de uma conversa, um sonho. Daqui sais sempre com uma coisa concreta: uma
                perceção, uma pergunta, um exercício ou uma decisão.
              </p>
            </div>
          ) : null}
          {messages.map((m) => (
            <Message key={m.id} m={m} />
          ))}
          {optimistic ? <Message m={optimistic} /> : null}
          {sending ? (
            <div className="mensagem mensagem--jung" aria-live="polite" aria-busy={!stream}>
              {stream ? (
                <div className="texto-jung">
                  <Paragraphs text={stream} />
                </div>
              ) : (
                <p className="a-escrever">
                  <span className="marca-pulso marca-pulso--pequena" aria-hidden="true" />
                  <span className="quieto">A ler o que trouxeste.</span>
                </p>
              )}
            </div>
          ) : null}
          {error ? <Erro>{error}</Erro> : null}
        </div>
      </div>

      <form
        className="compositor"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="conversa-coluna">
          <div className="contextos" role="radiogroup" aria-label="O que trazes">
            {CONTEXTS.map((c) => (
              <button key={c.value} type="button" role="radio" aria-checked={context === c.value} className={context === c.value ? 'contexto contexto--ativo' : 'contexto'} onClick={() => setContext(c.value)}>
                {c.label}
              </button>
            ))}
          </div>

          {pending.length || uploading > 0 ? (
            <div className="pendentes">
              {pending.map((a) => (
                <div key={a.id} className="pendente">
                  {a.kind === 'image' ? <img src={a.url} alt="Captura por enviar" /> : <span className="pendente-audio">{a.transcript ? `Nota de voz: “${a.transcript.slice(0, 80)}${a.transcript.length > 80 ? '…' : ''}”` : 'Nota de voz'}</span>}
                  <button type="button" aria-label="Retirar" onClick={() => setPending((list) => list.filter((x) => x.id !== a.id))}>
                    ×
                  </button>
                </div>
              ))}
              {uploading > 0 ? <span className="quieto pequeno">A enviar o ficheiro.</span> : null}
            </div>
          ) : null}
          {pending.some((a) => a.kind === 'image') ? (
            <p className="quieto pequeno">As capturas são lidas pela IA para te responder. Se mostram palavras de outra pessoa, servem para veres a tua parte, não para a decifrar a ela.</p>
          ) : null}
          {recorder.error ? <Erro>{recorder.error}</Erro> : null}

          <div className="compositor-linha">
            <label className="so-leitor" htmlFor="mensagem">
              A tua mensagem
            </label>
            <textarea
              id="mensagem"
              rows={text.length > 120 || text.includes('\n') ? 4 : 2}
              maxLength={6000}
              placeholder={recorder.recording ? `A gravar ${clock(recorder.seconds)}` : dictation.listening ? 'A ouvir. Fala à vontade.' : placeholder}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <div className="compositor-botoes">
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []).slice(0, 4 - pending.length);
                  e.target.value = '';
                  if (files.length) void addFiles(files, 'image');
                }}
              />
              <button type="button" className="icone-botao" aria-label="Juntar uma captura de ecrã ou fotografia" disabled={sending || pending.length >= 4} onClick={() => fileInput.current?.click()}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="5" width="16" height="14" rx="1.5" />
                  <circle cx="9" cy="10" r="1.6" />
                  <path d="m5 17 4.5-4 3.5 3 2.5-2 3.5 3" />
                </svg>
              </button>
              {micAvailable ? (
                <button type="button" className={micActive ? 'icone-botao icone-botao--ativo' : 'icone-botao'} aria-pressed={micActive} aria-label={micActive ? 'Parar' : useServerVoice ? 'Gravar uma nota de voz' : 'Ditar em vez de escrever'} disabled={sending || (useServerVoice && pending.length >= 4 && !recorder.recording)} onClick={toggleMic}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9.25" y="3.5" width="5.5" height="10.5" rx="2.75" />
                    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
                  </svg>
                </button>
              ) : null}
              <button type="submit" className="botao botao--pequeno" disabled={!canSend}>
                {sending ? 'A responder' : 'Enviar'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </main>
  );
}
