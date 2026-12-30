import { fmt } from '../../core/calculos.ts';
import { MARGEM_FIO, type EstimativaFio } from '../../core/fio.ts';
import type { ModeloReceita } from '../../core/modelo.ts';
import { hrefRota } from '../rotas.ts';
import { CampoNumero } from './CampoNumero.tsx';

/** Topo da aba Peças: quantos rolos de lã o projeto leva, no total e por peça. */
export function RolosDeLa({ modelo: m, est, atualizar }: {
  modelo: ModeloReceita; est: EstimativaFio; atualizar: (f: (m: ModeloReceita) => ModeloReceita) => void;
}) {
  const setup = hrefRota({ tela: 'modelo', id: m.id, passo: 'setup' });
  const set = (k: 'metros' | 'gramas', v?: number) => atualizar((x) => {
    const r = { metros: x.fio.rotulo?.metros ?? 0, gramas: x.fio.rotulo?.gramas ?? 0, [k]: v ?? 0 };
    return { ...x, fio: { ...x.fio, rotulo: r.metros || r.gramas ? r : undefined } };
  });
  const rolos = (n: number) => `${fmt(n, 1)} ${n > 0 && n <= 1 ? 'rolo' : 'rolos'}`;
  return (
    <section className="cartao rolos" aria-label="Rolos de lã">
      <div className="rolos__topo">
        <p className="rolos__numero">
          <strong>{est.comprar ?? '—'}</strong>
          <span>{est.comprar === 1 ? 'rolo de lã' : 'rolos de lã'}</span>
        </p>
        <div className="grade-2">
          <CampoNumero rotulo="Peso do novelo" unidade="g" min={1} valor={m.fio.rotulo?.gramas || undefined} onChange={(v) => set('gramas', v)} />
          <CampoNumero rotulo="Metragem do novelo" unidade="m" min={1} valor={m.fio.rotulo?.metros || undefined} onChange={(v) => set('metros', v)} />
        </div>
      </div>
      {est.falta.includes('peso_amostra') ? (
        <p className="descricao">Para calcular, anote o peso da amostra no <a href={setup}>Setup</a>.</p>
      ) : est.falta.includes('rotulo') ? (
        <p className="descricao">Preencha o peso ou a metragem do novelo{m.fio.rotulo?.metros && !m.fio.tex ? ' (ou o TEX no Setup)' : ''}.</p>
      ) : (
        <>
          <ul className="rolos__pecas">
            {est.partes.map((p, i) => (
              <li key={i}><span>{p.nome}</span><span>{p.novelos !== undefined ? rolos(p.novelos) : '—'}</span></li>
            ))}
          </ul>
          <p className="campo__dica">
            O projeto usa ≈ {fmt(est.gramas!, 0)} g{est.metros !== undefined && <> ({fmt(est.metros, 0)} m)</>} de fio. Os rolos já têm
            {' '}{fmt(MARGEM_FIO * 100, 0)}% de margem, e o total é arredondado para cima. Compre do mesmo lote.
          </p>
        </>
      )}
    </section>
  );
}
