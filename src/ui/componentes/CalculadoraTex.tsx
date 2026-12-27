import { useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { CATEGORIAS } from '../../core/catalogo.ts';
import { resultadoTex, texPorPeso, texPorVoltas, texSemUmidade, type ResultadoTex } from '../../core/tex.ts';
import { CampoNumero } from './CampoNumero.tsx';
import { Escolha } from './Escolha.tsx';

type Metodo = 'pesar' | 'enrolar' | 'rotulo';

/** Calculadora de TEX para fios sem rótulo. Nada é salvo: as anotações somem ao sair da página. */
export function CalculadoraTex({ onUsar, onFechar }: { onUsar?: (tex: number) => void; onFechar?: () => void } = {}) {
  const [metodo, setMetodo] = useState<Metodo>('pesar');
  const [metros, setMetros] = useState<number>();
  const [gramas, setGramas] = useState<number>();
  const [voltas, setVoltas] = useState<number>();
  const [nome, setNome] = useState('');
  const [umidade, setUmidade] = useState<number | undefined>(12);
  const [anotadas, setAnotadas] = useState<{ nome: string; r: ResultadoTex; seco?: ResultadoTex }[]>([]);

  const tex = metodo === 'enrolar' ? texPorVoltas(voltas ?? 0) : texPorPeso(metros ?? 0, gramas ?? 0);
  const r = tex ? resultadoTex(tex, metodo !== 'enrolar') : undefined;
  // Só o peso medido de lã guardada tem umidade; rótulo e enrolar ficam de fora.
  const pct = umidade ?? 0;
  const seco = metodo === 'pesar' && tex && pct > 0 ? resultadoTex(texSemUmidade(tex, pct), true) : undefined;
  const faixa = (f: [number, number]) => `${fmt(f[0], 2)}–${fmt(f[1], 2)} mm`;
  const texto = (x: ResultadoTex) => (x.exato ? fmt(x.tex, 0) : `≈ ${fmt(Math.round(x.tex / 10) * 10, 0)}`);

  return (
    <section className="cartao calc-tex" aria-labelledby="titulo-tex">
      <div className="calc-tex__topo">
        <div><h2 id="titulo-tex">Calculadora de TEX</h2></div>
        {onFechar && <button type="button" className="link" onClick={onFechar} aria-label="Fechar a calculadora">✕</button>}
      </div>
      <Escolha rotulo="Como medir" estilo="segmentado" valor={metodo} onChange={setMetodo} opcoes={[
        { valor: 'pesar', texto: 'Pesar um pedaço' },
        { valor: 'enrolar', texto: 'Enrolar o fio' },
        { valor: 'rotulo', texto: 'Rótulo' },
      ]} />

      {metodo === 'pesar' && (
        <>
          <p className="campo__dica">Meça um pedaço (10 m ou mais), sem esticar, e pese.</p>
          <div className="grade-2">
            <CampoNumero rotulo="Comprimento do pedaço" unidade="m" min={0.1} valor={metros} onChange={setMetros} />
            <CampoNumero rotulo="Peso do pedaço" unidade="g" min={0.01} valor={gramas} onChange={setGramas} />
          </div>
          <CampoNumero rotulo="Umidade a descontar do peso" unidade="%" min={0} valor={umidade} onChange={setUmidade} />
        </>
      )}
      {metodo === 'enrolar' && (
        <>
          <p className="campo__dica">Enrole o fio num lápis, volta encostada na volta, e conte as voltas em 2,5 cm. É uma estimativa.</p>
          <CampoNumero rotulo="Voltas em 2,5 cm" min={1} valor={voltas} onChange={setVoltas} />
        </>
      )}
      {metodo === 'rotulo' && (
        <>
          <div className="grade-2">
            <CampoNumero rotulo="Metros no novelo" unidade="m" min={1} valor={metros} onChange={setMetros} />
            <CampoNumero rotulo="Peso do novelo" unidade="g" min={1} valor={gramas} onChange={setGramas} />
          </div>
        </>
      )}

      {r ? (
        <div className="calc-tex__resultado" aria-live="polite">
          {seco ? (
            <div className="calc-tex__dois">
              <div><span className="calc-tex__rotulo">TEX medido (com umidade)</span><p className="calc-tex__tex calc-tex__tex--medido"><strong>{texto(r)} tex</strong></p><span>{fmt(Math.round(r.metros100g), 0)} m em 100 g</span></div>
              <div><span className="calc-tex__rotulo">TEX sem umidade (−{fmt(pct, 1)}%)</span><p className="calc-tex__tex"><strong>{texto(seco)} tex</strong></p><span>{fmt(Math.round(seco.metros100g), 0)} m em 100 g</span></div>
            </div>
          ) : (
            <p className="calc-tex__tex"><strong>{texto(r)} tex</strong>{!r.exato && <span> (estimativa)</span>}</p>
          )}
          {seco && (
            <p className="calc-tex__nota">
              Para calcular novelos, use o <strong>sem umidade</strong>.
            </p>
          )}
          <ul>
            {!seco && <li><strong>{fmt(Math.round(r.metros100g / (r.exato ? 1 : 10)) * (r.exato ? 1 : 10), 0)} m</strong> em 100 g</li>}
            <li>Espessura{seco ? ' (sem umidade)' : ''}: <strong>{CATEGORIAS[(seco ?? r).categoria].nome}</strong> (fio de cerca de {fmt((seco ?? r).diametroMm, 1)} mm)</li>
            <li>Agulha de tricô: {faixa((seco ?? r).agulhaTrico)} · de crochê: {faixa((seco ?? r).agulhaCroche)}</li>
          </ul>
          {onUsar && (
            <button type="button" className="botao botao--primario" onClick={() => onUsar(Math.round((seco ?? r).tex))}>
              Usar {fmt(Math.round((seco ?? r).tex), 0)} tex neste projeto{seco ? ' (sem umidade)' : ''}
            </button>
          )}
          {!onUsar && <div className="linha-botoes calc-tex__anotar">
            <label className="campo">
              <span className="campo__rotulo">Anotar para comparar</span>
              <input type="text" value={nome} placeholder="Ex.: lã azul da caixa" onChange={(e) => setNome(e.target.value)} />
            </label>
            <button type="button" className="botao" onClick={() => {
              setAnotadas((a) => [...a, { nome: nome.trim() || `Lã ${a.length + 1}`, r, seco }]);
              setNome(''); setMetros(undefined); setGramas(undefined); setVoltas(undefined);
            }}>Anotar e medir outra</button>
          </div>}
        </div>
      ) : (
        null
      )}

      {anotadas.length > 0 && (
        <>
          <div className="calc-tex__rolagem"><table className="calc-tex__tabela">
            <thead><tr><th>Lã</th><th>TEX medido</th><th>TEX sem umidade</th><th>m em 100 g (sem umidade)</th><th>Espessura</th><th>Agulha (tricô)</th><th /></tr></thead>
            <tbody>
              {anotadas.map((a, i) => (
                <tr key={i}>
                  <th>{a.nome}</th>
                  <td>{texto(a.r)}</td>
                  <td>{a.seco ? texto(a.seco) : '—'}</td>
                  <td>{fmt(Math.round((a.seco ?? a.r).metros100g), 0)}</td>
                  <td>{CATEGORIAS[(a.seco ?? a.r).categoria].nome}</td>
                  <td>{faixa((a.seco ?? a.r).agulhaTrico)}</td>
                  <td><button type="button" className="link" aria-label={`Tirar ${a.nome}`} onClick={() => setAnotadas((x) => x.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="campo__dica">Não fica salvo.</p>
        </>
      )}
    </section>
  );
}
