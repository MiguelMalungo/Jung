// Earlier mornings, most recent first.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import type { Ritual } from '../../shared/types';
import { api, errorText } from '../api';
import { Erro, dayLabel } from '../components/bits';
import { RitualView } from './Today';

export function History() {
  const [openId, setOpenId] = useState<string | null>(null);
  const history = useQuery({ queryKey: ['ritual', 'history'], queryFn: () => api<Ritual[]>('/ritual/history') });
  const list = history.data ?? [];
  const open = list.find((r) => r.id === openId) ?? null;

  if (open) {
    return (
      <main className="pagina pagina--ritual">
        <header className="cabeca centro">
          <button type="button" className="voltar" onClick={() => setOpenId(null)}>
            Voltar à lista
          </button>
          <h1 className="titulo">{dayLabel(open.date, true)}</h1>
        </header>
        <RitualView ritual={open} />
      </main>
    );
  }

  return (
    <main className="pagina">
      <header className="cabeca">
        <Link to="/" className="voltar">
          Voltar a hoje
        </Link>
        <h1 className="titulo">Rituais anteriores</h1>
      </header>
      {history.isError ? <Erro>{errorText(history.error)}</Erro> : null}
      {history.isSuccess && !list.length ? <p className="quieto">Ainda só tens o de hoje. Cada manhã fica guardada aqui.</p> : null}
      <ul className="lista-linhas">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" className="linha-botao" onClick={() => setOpenId(r.id)}>
              <span className="linha-data">{dayLabel(r.date)}</span>
              <span className="linha-titulo">{r.focus}</span>
              <span className="quieto pequeno">{r.quote.text.length > 90 ? `${r.quote.text.slice(0, 90).trimEnd()}…` : r.quote.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
