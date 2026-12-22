import { fmt } from '../../core/calculos.ts';
import { MARGEM_FIO, type EstimativaFio } from '../../core/fio.ts';
import { hrefRota } from '../rotas.ts';

/** Quanto fio o projeto leva, pela amostra pesada e o rótulo do novelo. */
export function CartaoFio({ est, modeloId }: { est: EstimativaFio; modeloId: string }) {
  const setup = hrefRota({ tela: 'modelo', id: modeloId, passo: 'setup' });
  return (
    <section className="cartao cartao-fio" aria-label="Quanto fio">
      <h2>Quanto fio</h2>
      {!est.partes.length ? (
        <p className="descricao">Monte as peças para calcular.</p>
      ) : est.gramas === undefined ? (
        <p className="descricao">
          Pese a amostra e anote o peso no <a href={setup}>Setup</a> (cartão Amostra). Com o peso e o rótulo do novelo, o app calcula quantos novelos comprar.
        </p>
      ) : (
        <>
          {est.comprar !== undefined ? (
            <p className="cartao-fio__principal">
              <strong>{est.comprar} {est.comprar === 1 ? 'novelo' : 'novelos'}</strong> de {fmt(est.gramasNovelo!)} g
              {est.fora.length > 0 && <span className="descricao"> só para: {est.partes.map((p) => p.nome).join(', ')}</span>}
            </p>
          ) : null}
          <p>
            ≈ <strong>{fmt(est.gramas, 0)} g</strong>{est.metros !== undefined && <> · ≈ <strong>{fmt(est.metros, 0)} m</strong></>}
            {est.novelos !== undefined && <> · {fmt(est.novelos, 1)} novelos sem sobra</>}
          </p>
          {est.comprar !== undefined && (
            <p className="campo__dica">Já com {fmt(MARGEM_FIO * 100, 0)}% de margem e arredondado para cima. Compre do mesmo lote de tingimento.</p>
          )}
          {est.falta.includes('rotulo') && (
            <p className="descricao">Para saber os novelos, preencha metros e peso do novelo no <a href={setup}>Setup</a> (Dados do rótulo).</p>
          )}
          {est.partes.length > 1 && (
            <ul className="cartao-fio__partes">
              {est.partes.map((p, i) => <li key={i}><span>{p.nome}</span><span>{p.gramas !== undefined ? `${fmt(p.gramas, 0)} g` : '—'}</span></li>)}
            </ul>
          )}
        </>
      )}
      {est.fora.length > 0 && (
        <p className="aviso aviso--atencao">Fora da conta (sem comprimento definido): {est.fora.join(', ')}.</p>
      )}
      <p className="campo__dica">Estimativa pelo peso da amostra. Pontos com mais fio (barra, tranças) podem gastar um pouco mais.</p>
    </section>
  );
}
