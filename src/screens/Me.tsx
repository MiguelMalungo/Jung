// "Eu": identity and photograph, the morning ritual settings, notifications,
// Couple Mode and the subscription, privacy, and what Jung is and is not.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CRISIS_LINES } from '../../shared/content/crisis';
import type { AttractedTo, BillingState, Gender, MeResponse, UsageSummary } from '../../shared/types';
import { api, download, errorText, upload } from '../api';
import { Erro, PageHead, dayLabel } from '../components/bits';
import { useSession, useSetMe } from '../session';
import { ATTRACTIONS, Choice, GENDERS } from './Identity';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="bloco" aria-labelledby={id}>
      <h2 id={id} className="subtitulo">
        {title}
      </h2>
      {children}
    </section>
  );
}

function useSave() {
  const setMe = useSetMe();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api<MeResponse>('/me', { method: 'PATCH', body }),
    onSuccess: (me, body) => {
      setMe(me);
      // The image of the day is made again when the photograph goes in or comes out of it.
      if ('photoInImage' in body) void qc.invalidateQueries({ queryKey: ['ritual'] });
    },
  });
}

function ProfileSection() {
  const { user, capabilities } = useSession();
  const setMe = useSetMe();
  const qc = useQueryClient();
  const save = useSave();
  const photoChanged = (me: MeResponse) => {
    setMe(me);
    void qc.invalidateQueries({ queryKey: ['ritual'] });
  };
  const [name, setName] = useState(user.name);
  const [gender, setGender] = useState<Gender | null>(user.gender);
  const [attractedTo, setAttractedTo] = useState<AttractedTo | null>(user.attractedTo);
  const file = useRef<HTMLInputElement | null>(null);
  const changed = name.trim() !== user.name || gender !== user.gender || attractedTo !== user.attractedTo;

  const photo = useMutation({
    mutationFn: (f: File) => {
      const form = new FormData();
      form.append('file', f);
      return upload<MeResponse>('/me/photo', form);
    },
    onSuccess: photoChanged,
  });
  const removePhoto = useMutation({ mutationFn: () => api<MeResponse>('/me/photo', { method: 'DELETE' }), onSuccess: photoChanged });

  return (
    <Section id="perfil" title="Perfil">
      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ name, gender, attractedTo });
        }}
      >
        <label className="campo">
          <span>Nome</span>
          <input type="text" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <Choice legend="Como te identificas?" options={GENDERS} value={gender} onChange={setGender} />
        <Choice legend="Por quem sentes atração?" options={ATTRACTIONS} value={attractedTo} onChange={setAttractedTo} />
        {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}
        {changed ? (
          <button type="submit" className="botao botao--pequeno" disabled={save.isPending || !name.trim()}>
            Guardar alterações
          </button>
        ) : null}
      </form>

      <div className="foto">
        <div className="foto-moldura">{user.photoUrl ? <img src={user.photoUrl} alt="A tua fotografia" /> : <span aria-hidden="true" />}</div>
        <div className="pilha-curta">
          <p className="rotulo">Fotografia do rosto</p>
          <p className="quieto pequeno">Opcional. Serve para a imagem do dia ser feita a partir de ti.</p>
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) photo.mutate(f);
            }}
          />
          <div className="linha-acoes">
            <button type="button" className="botao botao--linha botao--pequeno" disabled={photo.isPending} onClick={() => file.current?.click()}>
              {photo.isPending ? 'A enviar' : user.photoUrl ? 'Trocar a fotografia' : 'Escolher uma fotografia'}
            </button>
            {user.photoUrl ? (
              <button type="button" className="botao botao--texto botao--pequeno" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate()}>
                Apagar
              </button>
            ) : null}
          </div>
          {photo.isError ? <Erro>{errorText(photo.error)}</Erro> : null}
        </div>
      </div>
      {user.photoUrl ? (
        <label className="marcar">
          <input type="checkbox" checked={user.photoInImage} disabled={save.isPending} onChange={(e) => save.mutate({ photoInImage: e.target.checked })} />
          <span>
            Usar a minha fotografia na imagem do dia.{' '}
            {capabilities.aiImages
              ? 'Para isso, a fotografia é enviada todas as manhãs ao serviço de imagens (OpenAI), que cria a imagem a partir dela.'
              : `A fotografia aparece ao centro da imagem simbólica e não sai ${capabilities.inBrowser ? 'deste dispositivo' : 'deste servidor'}.`}
          </span>
        </label>
      ) : null}
    </Section>
  );
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Where the app has no server, nothing can prepare the ritual ahead or send a notice: it is made when the app is opened. */
function RitualOnOpeningSection() {
  const { user } = useSession();
  const save = useSave();
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Section id="ritual" title="Ritual da manhã">
      <div className="pilha-curta">
        <p className="quieto">
          O ritual de cada dia é preparado quando abres a app. Esta versão corre toda no teu navegador: não há servidor que o prepare de madrugada, nem avisos
          à hora marcada.
        </p>
        <p className="quieto pequeno">
          O dia conta no fuso {user.tz.replace(/_/g, ' ')}.{' '}
          {deviceTz !== user.tz ? (
            <button type="button" className="botao botao--texto botao--pequeno" disabled={save.isPending} onClick={() => save.mutate({ tz: deviceTz })}>
              Usar o fuso deste dispositivo ({deviceTz.replace(/_/g, ' ')})
            </button>
          ) : null}
        </p>
        {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}
      </div>
    </Section>
  );
}

function RitualSection() {
  const { capabilities } = useSession();
  return capabilities.inBrowser ? <RitualOnOpeningSection /> : <ScheduledRitualSection />;
}

function ScheduledRitualSection() {
  const { user } = useSession();
  const save = useSave();
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported) return;
    let alive = true;
    void navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (alive) setSubscribed(!!sub);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pushSupported]);

  const enable = async () => {
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setNote('As notificações estão bloqueadas para a Jung. Podes mudar isso nas definições do navegador ou do telemóvel.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const { key } = await api<{ key: string }>('/push/key');
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      await api('/push/subscribe', { body: sub.toJSON() });
      setSubscribed(true);
      setNote('Notificações ativas neste dispositivo.');
    } catch (e) {
      setNote(errorText(e) === 'Algo correu mal. Tenta de novo.' ? 'Não foi possível ativar as notificações neste dispositivo.' : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setNote(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api('/push/unsubscribe', { body: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
      setSubscribed(false);
    } catch (e) {
      setNote(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { delivered } = await api<{ delivered: number }>('/push/test', { method: 'POST' });
      setNote(delivered ? 'Teste enviado. Deve aparecer dentro de segundos.' : 'O teste não chegou a nenhum dispositivo. Desativa e volta a ativar as notificações.');
    } catch (e) {
      setNote(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="ritual" title="Ritual da manhã">
      <div className="pilha">
        <label className="marcar">
          <input type="checkbox" checked={user.ritualEnabled} disabled={save.isPending} onChange={(e) => save.mutate({ ritualEnabled: e.target.checked })} />
          <span>Preparar o meu ritual todas as manhãs.</span>
        </label>
        <label className="campo campo--curto">
          <span>Hora</span>
          <input
            type="time"
            defaultValue={user.ritualTime}
            disabled={save.isPending}
            onBlur={(e) => {
              if (e.target.value && e.target.value !== user.ritualTime) save.mutate({ ritualTime: e.target.value });
            }}
          />
        </label>
        <p className="quieto pequeno">
          A hora conta no fuso {user.tz.replace(/_/g, ' ')}.{' '}
          {deviceTz !== user.tz ? (
            <button type="button" className="botao botao--texto botao--pequeno" disabled={save.isPending} onClick={() => save.mutate({ tz: deviceTz })}>
              Usar o fuso deste dispositivo ({deviceTz.replace(/_/g, ' ')})
            </button>
          ) : null}
        </p>
        {save.isError ? <Erro>{errorText(save.error)}</Erro> : null}

        <div className="pilha-curta">
          <p className="rotulo">Aviso à hora do ritual</p>
          {pushSupported ? (
            <div className="linha-acoes">
              {subscribed ? (
                <>
                  <button type="button" className="botao botao--linha botao--pequeno" disabled={busy} onClick={() => void test()}>
                    Enviar um aviso de teste
                  </button>
                  <button type="button" className="botao botao--texto botao--pequeno" disabled={busy} onClick={() => void disable()}>
                    Desativar neste dispositivo
                  </button>
                </>
              ) : (
                <button type="button" className="botao botao--linha botao--pequeno" disabled={busy} onClick={() => void enable()}>
                  Ativar notificações neste dispositivo
                </button>
              )}
            </div>
          ) : (
            <p className="quieto pequeno">
              Este navegador não recebe notificações assim. No iPhone, adiciona primeiro a Jung ao ecrã principal (Partilhar, Adicionar ao ecrã principal) e abre-a
              a partir daí.
            </p>
          )}
          {note ? (
            <p className="quieto pequeno" role="status">
              {note}
            </p>
          ) : null}
        </div>
      </div>
    </Section>
  );
}

function PlanSection() {
  const qc = useQueryClient();
  const setMe = useSetMe();
  const { capabilities } = useSession();
  // Where the app runs only in a browser there is nobody to link to, so there is nothing to subscribe to.
  const billing = useQuery({ queryKey: ['billing'], queryFn: () => api<BillingState>('/billing'), enabled: !capabilities.inBrowser });
  const change = useMutation({
    mutationFn: (what: 'subscribe' | 'cancel') => api<BillingState>(`/billing/${what}`, { method: 'POST' }),
    onSuccess: async (data) => {
      qc.setQueryData(['billing'], data);
      void qc.invalidateQueries({ queryKey: ['couple'] });
      setMe(await api<MeResponse>('/me'));
    },
  });
  const b = billing.data;

  return (
    <Section id="casal" title="Modo Casal">
      <p className="quieto">
        Duas contas ligadas. Antes de uma conversa difícil, cada pessoa recebe da sua Jung o que pode estar a projetar na outra. Nunca são partilhadas mensagens, só
        tendências gerais.
      </p>
      {capabilities.inBrowser ? (
        <p className="quieto pequeno">
          Precisa de contas e de um servidor que as ligue. Esta versão corre só no teu navegador, para uma pessoa, por isso aqui fica apenas a descrição.
        </p>
      ) : null}
      <Link className="botao botao--linha" to="/eu/casal">
        {capabilities.inBrowser ? 'Ver como funciona o Modo Casal' : 'Abrir o Modo Casal'}
      </Link>
      {b && !capabilities.inBrowser ? (
        <div className="pilha-curta">
          <p className="rotulo">Subscrição</p>
          {b.plan === 'casal' ? (
            <p>Ativa{b.until ? ` até ${dayLabel(b.until, true)}` : ''}. Uma subscrição serve para as duas contas.</p>
          ) : (
            <p>
              O resto da Jung é gratuito. O Modo Casal custa {b.priceLabel}, e uma subscrição serve para as duas contas.
            </p>
          )}
          {b.testMode ? <p className="aviso">Pagamentos em modo de teste: os botões abaixo ativam e cancelam a subscrição sem cobrar nada a ninguém.</p> : null}
          <div className="linha-acoes">
            {b.plan === 'casal' ? (
              <button type="button" className="botao botao--texto botao--pequeno" disabled={change.isPending} onClick={() => change.mutate('cancel')}>
                Cancelar a subscrição
              </button>
            ) : (
              <button type="button" className="botao botao--pequeno" disabled={change.isPending} onClick={() => change.mutate('subscribe')}>
                Subscrever (teste)
              </button>
            )}
          </div>
          {change.isError ? <Erro>{errorText(change.error)}</Erro> : null}
        </div>
      ) : null}
    </Section>
  );
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

function InstallSection() {
  const { capabilities } = useSession();
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (standalone) return null;
  return (
    <Section id="instalar" title="Instalar no telemóvel">
      <p className="quieto">A Jung instala-se a partir do navegador e fica no ecrã principal como qualquer outra app.</p>
      {event ? (
        <button type="button" className="botao botao--linha" onClick={() => void event.prompt()}>
          Instalar a Jung
        </button>
      ) : (
        <ul className="pontos">
          <li>
            <strong>iPhone</strong>
            <span>No Safari, toca em Partilhar e depois em Adicionar ao ecrã principal.</span>
          </li>
          <li>
            <strong>Android</strong>
            <span>No Chrome, abre o menu dos três pontos e escolhe Instalar app ou Adicionar ao ecrã principal.</span>
          </li>
        </ul>
      )}
      {capabilities.inBrowser ? (
        <p className="quieto pequeno">
          No iPhone, a app instalada guarda os seus próprios dados, separados dos do Safari: se começaste no Safari, na app instalada começas de novo. Em
          troca, o que lá escreveres fica guardado por mais tempo.
        </p>
      ) : null}
    </Section>
  );
}

function PrivacySection() {
  const qc = useQueryClient();
  const { capabilities } = useSession();
  const noLogin = capabilities.noLogin;
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const leave = () => {
    qc.clear();
    window.location.assign(`${import.meta.env.BASE_URL}entrar`);
  };
  const exportData = useMutation({ mutationFn: () => download('/me/export', 'jung-os-meus-dados.json') });
  const logout = useMutation({ mutationFn: () => api<{ ok: boolean }>('/auth/logout', { method: 'POST' }), onSuccess: leave });
  const remove = useMutation({
    mutationFn: () => api<{ ok: boolean }>('/me/delete', { body: noLogin ? {} : { password } }),
    onSuccess: () => {
      // Only this app's own notes: other pages served from the same address may keep theirs here too.
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('jung.')) localStorage.removeItem(key);
      }
      qc.clear();
      window.location.assign(`${import.meta.env.BASE_URL}bem-vindo`);
    },
  });

  return (
    <Section id="privacidade" title="Privacidade e conta">
      {capabilities.inBrowser ? (
        <>
          <p className="quieto">
            O que escreves fica guardado só neste navegador, neste dispositivo. Esta versão não tem servidor: nada do que escreves sai daqui, e não há conta
            nem cópia noutro lado.
          </p>
          {capabilities.volatile ? (
            <p className="aviso">
              Este navegador não está a guardar nada (acontece em janelas privadas, ou quando o dispositivo fica sem espaço): o que escreveres perde-se ao
              fechar esta página.
            </p>
          ) : (
            <p className="quieto pequeno">
              Por isso, se limpares os dados de navegação perde-se tudo, e alguns navegadores apagam-nos sozinhos ao fim de umas semanas sem abrires a app.
              Exportar os meus dados dá-te um ficheiro com tudo o que escreveste, para guardares; a app não repõe os dados a partir dele.
            </p>
          )}
          <p className="quieto pequeno">
            Entrada direta: a app abre sem pedir email nem palavra-passe. Quem usar este navegador, neste dispositivo, vê o que aqui escreveste.
          </p>
        </>
      ) : (
        <>
          <p className="quieto">
            O que escreves fica guardado {noLogin ? 'neste computador' : 'nesta conta'}.{' '}
            {capabilities.paidOnHold
              ? 'Com os serviços de inteligência artificial em espera, nada do que escreves sai deste servidor.'
              : 'É enviado aos serviços de inteligência artificial só para te responder.'}{' '}
            Ninguém mais o lê na app. Podes levar tudo contigo ou apagar tudo.
          </p>
          {noLogin ? <p className="quieto pequeno">Entrada direta: neste computador a app abre sem pedir email nem palavra-passe.</p> : null}
        </>
      )}
      {exportData.isError ? <Erro>{errorText(exportData.error)}</Erro> : null}
      <div className="linha-acoes">
        <button type="button" className="botao botao--linha botao--pequeno" disabled={exportData.isPending} onClick={() => exportData.mutate()}>
          Exportar os meus dados
        </button>
        {noLogin ? null : (
          <button type="button" className="botao botao--linha botao--pequeno" disabled={logout.isPending} onClick={() => logout.mutate()}>
            Terminar sessão
          </button>
        )}
      </div>
      {confirm ? (
        <form
          className="pilha-curta"
          onSubmit={(e) => {
            e.preventDefault();
            remove.mutate();
          }}
        >
          <p>
            {noLogin ? 'Apagar tudo' : 'Apagar a conta'} elimina as tuas sombras, conversas, capturas, notas de voz, rituais e registos. Não dá para desfazer.
            {noLogin ? ' A app recomeça do princípio.' : ''}
          </p>
          {noLogin ? null : (
            <label className="campo">
              <span>Escreve a tua palavra-passe para confirmar</span>
              <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {remove.isError ? <Erro>{errorText(remove.error)}</Erro> : null}
          <div className="linha-acoes">
            <button type="submit" className="botao botao--perigo botao--pequeno" disabled={remove.isPending || (!noLogin && !password)}>
              {noLogin ? 'Apagar tudo e recomeçar' : 'Apagar a conta para sempre'}
            </button>
            <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirm(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="botao botao--texto botao--pequeno" onClick={() => setConfirm(true)}>
          {noLogin ? 'Apagar tudo e recomeçar' : 'Apagar a minha conta'}
        </button>
      )}
    </Section>
  );
}

const KIND_LABEL: Record<string, string> = {
  conversa: 'Conversa e diários',
  ritual: 'Texto do ritual da manhã',
  pergunta: 'Perguntas do mapeamento',
  perfil: 'Perfil das cinco sombras',
  memoria: 'Memória e sombras emergentes',
  casal: 'Modo Casal',
  voz: 'Voz do ritual',
  transcricao: 'Transcrição de notas de voz',
  imagem: 'Imagem do dia',
};

function UsageSection() {
  const { user } = useSession();
  const usage = useQuery({ queryKey: ['usage'], queryFn: () => api<UsageSummary>('/usage?days=30') });
  const u = usage.data;
  if (!u) return null;
  return (
    <Section id="utilizacao" title="Utilização">
      <p>
        {u.messagesToday} de {u.dailyMessageLimit} mensagens nas últimas 24 horas.
      </p>
      {user.isAdmin ? (
        <div className="pilha-curta">
          <p className="rotulo">Custos dos serviços de IA nos últimos {u.days} dias (estimativa, em dólares)</p>
          <table className="tabela">
            <tbody>
              {u.byKind.map((k) => (
                <tr key={k.kind}>
                  <th scope="row">{KIND_LABEL[k.kind] ?? k.kind}</th>
                  <td>{k.calls} pedidos</td>
                  <td>{k.usd.toFixed(2)} $</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Total</th>
                <td />
                <td>{u.totalUsd.toFixed(2)} $</td>
              </tr>
            </tbody>
          </table>
          {u.perUser?.length ? (
            <details className="detalhe">
              <summary>Por pessoa</summary>
              <table className="tabela">
                <tbody>
                  {u.perUser.map((p) => (
                    <tr key={p.email}>
                      <th scope="row">{p.email}</th>
                      <td>{p.calls} pedidos</td>
                      <td>{p.usd.toFixed(2)} $</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}

function AboutSection() {
  const { capabilities } = useSession();
  return (
    <Section id="sobre" title="Sobre a Jung">
      <div className="pilha-curta">
        <p>
          A Jung é um instrumento de trabalho pessoal de inspiração junguiana. Não é terapia, não faz diagnósticos e não substitui um profissional de saúde. As
          sombras que te mostra são hipóteses tiradas das tuas palavras.
        </p>
        <p>
          A app tem o nome de Carl Gustav Jung (1875–1961), o psiquiatra suíço em cujas ideias se apoia. Não fala por ele nem o imita: as palavras dele
          aparecem sempre como citação, com a obra de onde vêm.
        </p>
        <p>
          As citações de Carl Jung e dos estoicos vêm de uma biblioteca fixa, cada uma com a obra de onde foi tirada. Nenhuma é escrita pela inteligência artificial.
          Os textos em português são traduções feitas para a Jung, não as das edições publicadas.
        </p>
        <p className="quieto pequeno">
          {capabilities.inBrowser
            ? 'Esta versão corre toda no teu navegador e não contacta o Claude nem a OpenAI. '
            : capabilities.paidOnHold
              ? 'Os serviços pagos estão em espera nesta instalação: a app não contacta o Claude nem a OpenAI. '
              : ''}
          Neste momento: respostas {capabilities.ai === 'claude' ? 'por inteligência artificial (Claude)' : 'de demonstração, sem inteligência artificial'}; voz do
          ritual {capabilities.voice ? 'gravada por IA' : 'lida pelo teu dispositivo'}; notas de voz {capabilities.transcription ? 'transcritas' : 'por ditado do teu dispositivo'};
          imagem do dia {capabilities.aiImages ? 'criada por IA' : 'desenhada pela app'}.
        </p>
        <details className="detalhe">
          <summary>Se estiveres em perigo</summary>
          <ul className="contactos">
            {CRISIS_LINES.map((l) => (
              <li key={l.phone}>
                <a href={`tel:${l.phone.replace(/\s/g, '')}`}>{l.phone}</a>
                <span>
                  <strong>{l.name}</strong>
                  {l.note}
                </span>
              </li>
            ))}
          </ul>
        </details>
        <p className="pequeno">
          <Link to="/bem-vindo">Rever a introdução</Link>
        </p>
      </div>
    </Section>
  );
}

export function Me() {
  const { capabilities } = useSession();
  return (
    <main className="pagina">
      <PageHead title="Eu" />
      {capabilities.ai === 'demo' ? (
        <p className="aviso">
          {capabilities.inBrowser
            ? 'Modo de demonstração. Esta versão corre toda no teu navegador, sem inteligência artificial: tudo funciona, mas as respostas da Jung são exemplos.'
            : `Modo de demonstração. A inteligência artificial ${capabilities.paidOnHold ? 'está em espera' : 'ainda não está ligada'} neste servidor: tudo funciona, mas as respostas da Jung são exemplos.`}
        </p>
      ) : null}
      <ProfileSection />
      <RitualSection />
      <PlanSection />
      <InstallSection />
      <UsageSection />
      <PrivacySection />
      <AboutSection />
    </main>
  );
}
