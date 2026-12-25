import { useState } from 'react';
import { fmt } from '../../core/calculos.ts';
import { CATEGORIAS } from '../../core/catalogo.ts';
import { resultadoTex, texPorPeso, texPorVoltas, type ResultadoTex } from '../../core/tex.ts';
import { CampoNumero } from './CampoNumero.tsx';
import { Escolha } from './Escolha.tsx';

type Metodo = 'pesar' | 'enrolar' | 'rotulo';

/** Calculadora de TEX para fios sem rótulo. Nada é salvo: as anotações somem ao sair da página. */
export function CalculadoraTex() {
  const [metodo, setMetodo] = useState<Metodo>('pesar');
  const [metros, setMetros] = useState<number>();
  const [gramas, setGramas] = useState<number>();
  const [voltas, setVoltas] = useState<number>();
  const [nome, setNome] = useState('');
  const [anotadas, setAnotadas] = useState<{ nome: string; r: ResultadoTex }[]>([]);

  const tex = metodo === 'enrolar' ? texPorVoltas(voltas ?? 0) : texPorPeso(metros ?? 0, gramas ?? 0);
  const r = tex ? resultadoTex(tex, metodo !== 'enrolar') : undefined;
  const faixa = (f: [number, number]) => `${fmt(f[0], 2)}–${fmt(f[1], 2)} mm`;
  const texto = (x: ResultadoTex) => (x.exato ? fmt(x.tex, 0) : `≈ ${fmt(Math.round(x.tex / 10) * 10, 0)}`);

  return (
    <details className="cartao calc-tex">
      <summary><h2>Calculadora de TEX</h2><span className="calc-tex__sub">Descubra a espessura das lãs sem rótulo</span></summary>
      <Escolha rotulo="Como medir" estilo="segmentado" valor={metodo} onChange={setMetodo} opcoes={[
        { valor: 'pesar', texto: 'Pesar um pedaço' },
        { valor: 'enrolar', texto: 'Enrolar o fio' },
        { valor: 'rotulo', texto: 'Rótulo' },
      ]} />

      {metodo === 'pesar' && (
        <>
          <p className="descricao">
            Meça um pedaço do fio, sem esticar, e pese numa balança de cozinha. Quanto maior o pedaço, mais certo:
            com balança de 1 em 1 g, use pelo menos 10 m (fio fino: 20 m ou mais).
          </p>
          <div className="grade-2">
            <CampoNumero rotulo="Comprimento do pedaço" unidade="m" min={0.1} valor={metros} onChange={setMetros} />
            <CampoNumero rotulo="Peso do pedaço" unidade="g" min={0.01} valor={gramas} onChange={setGramas} />
          </div>
        </>
      )}
      {metodo === 'enrolar' && (
        <>
          <p className="descricao">
            Enrole o fio num lápis ou numa régua, volta encostada na volta, sem apertar e sem sobrepor. Conte quantas
            voltas cabem em 2,5 cm. É uma estimativa (fios fofos ou muito torcidos enganam); pesar é mais preciso.
          </p>
          <CampoNumero rotulo="Voltas em 2,5 cm" min={1} valor={voltas} onChange={setVoltas} />
        </>
      )}
      {metodo === 'rotulo' && (
        <>
          <p className="descricao">Se você tem o rótulo (ou sabe de outro novelo igual): metros e peso do novelo.</p>
          <div className="grade-2">
            <CampoNumero rotulo="Metros no novelo" unidade="m" min={1} valor={metros} onChange={setMetros} />
            <CampoNumero rotulo="Peso do novelo" unidade="g" min={1} valor={gramas} onChange={setGramas} />
          </div>
        </>
      )}

      {r ? (
        <div className="calc-tex__resultado" aria-live="polite">
          <p className="calc-tex__tex"><strong>{texto(r)} tex</strong>{!r.exato && <span> (estimativa)</span>}</p>
          <ul>
            <li><strong>{fmt(Math.round(r.metros100g / (r.exato ? 1 : 10)) * (r.exato ? 1 : 10), 0)} m</strong> em 100 g</li>
            <li>Espessura: <strong>{CATEGORIAS[r.categoria].nome}</strong> (fio de cerca de {fmt(r.diametroMm, 1)} mm)</li>
            <li>Agulha de tricô: {faixa(r.agulhaTrico)} · de crochê: {faixa(r.agulhaCroche)}</li>
          </ul>
          <div className="linha-botoes calc-tex__anotar">
            <label className="campo">
              <span className="campo__rotulo">Anotar para comparar</span>
              <input type="text" value={nome} placeholder="Ex.: lã azul da caixa" onChange={(e) => setNome(e.target.value)} />
            </label>
            <button type="button" className="botao" onClick={() => {
              setAnotadas((a) => [...a, { nome: nome.trim() || `Lã ${a.length + 1}`, r }]);
              setNome(''); setMetros(undefined); setGramas(undefined); setVoltas(undefined);
            }}>Anotar e medir outra</button>
          </div>
        </div>
      ) : (
        <p className="campo__dica">Preencha acima para ver o TEX.</p>
      )}

      {anotadas.length > 0 && (
        <>
          <table className="calc-tex__tabela">
            <thead><tr><th>Lã</th><th>TEX</th><th>m em 100 g</th><th>Espessura</th><th>Agulha (tricô)</th><th /></tr></thead>
            <tbody>
              {anotadas.map((a, i) => (
                <tr key={i}>
                  <th>{a.nome}</th>
                  <td>{texto(a.r)}</td>
                  <td>{fmt(Math.round(a.r.metros100g), 0)}</td>
                  <td>{CATEGORIAS[a.r.categoria].nome}</td>
                  <td>{faixa(a.r.agulhaTrico)}</td>
                  <td><button type="button" className="link" aria-label={`Tirar ${a.nome}`} onClick={() => setAnotadas((x) => x.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="campo__dica">As anotações não são salvas: somem ao sair ou recarregar a página. Anote o TEX na etiqueta das suas lãs.</p>
        </>
      )}
    </details>
  );
}
