import { fmt } from '../../core/calculos.ts';
import { MARGEM_FIO, type EstimativaFio } from '../../core/fio.ts';
import type { ModeloReceita } from '../../core/modelo.ts';
import { hrefRota } from '../rotas.ts';

/** Topo da aba Peças: quantos rolos de lã o projeto leva, no total e por peça. */
export function RolosDeLa({ modelo: m, est }: { modelo: ModeloReceita; est: EstimativaFio }) {
  const setup = hrefRota({ tela: 'modelo', id: m.id, passo: 'setup' });
  const rolos = (n: number) => `${fmt(n, 1)} ${n > 0 && n <= 1 ? 'rolo' : 'rolos'}`;
  return (
    <section className="cartao rolos" aria-label="Rolos de lã">
      <div className="rolos__topo">
        <p className="rolos__numero">
          <strong>{est.comprar ?? '—'}</strong>
          <span>{est.comprar === 1 ? 'rolo de lã' : 'rolos de lã'}</span>
        </p>
      </div>
      {est.falta.includes('peso_amostra') ? (
        <p className="descricao">Para calcular, anote o peso da amostra no <a href={setup}>Setup</a>.</p>
      ) : est.falta.includes('rotulo') ? (
        <p className="descricao">Para calcular, preencha no <a href={setup}>Setup</a> o peso do novelo (ou a metragem e o TEX).</p>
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
