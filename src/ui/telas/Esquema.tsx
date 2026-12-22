import { useMemo } from 'react';
import { fmt } from '../../core/calculos.ts';
import { compilarTodas, fatorDeitada, medidasContorno, type MedidasContorno, type PecaCompilada, type TrechoLateral } from '../../core/livre.ts';
import type { ModeloReceita, VistaPeca } from '../../core/modelo.ts';
import { Contorno, margensCotas } from '../componentes/Contorno.tsx';
import { hrefRota } from '../rotas.ts';

const GRUPOS: { vista: VistaPeca; titulo: string }[] = [
  { vista: 'frente', titulo: 'Frente' },
  { vista: 'costas', titulo: 'Costas' },
  { vista: 'corpo', titulo: 'Corpo em redondo (frente e costas juntas)' },
  { vista: 'manga', titulo: 'Mangas' },
  { vista: 'outra', titulo: 'Outras peças' },
];
const FOLGA_CM = 6;
const TOPO = 22;
const BASE = 22;

/** As medidas do desenho por extenso. */
function listaMedidas(c: PecaCompilada, md: MedidasContorno): string[] {
  const f = fatorDeitada(c);
  const L: string[] = [`Altura total (no centro, da 1ª à última carreira): ${fmt(md.altura)} cm`];
  const trecho = (t: TrechoLateral) =>
    `${fmt(t.altura)} cm ${t.dx > 0.3 ? `diminuindo (a borda entra ${fmt(t.dx)} cm)` : t.dx < -0.3 ? `aumentando (a borda sai ${fmt(-t.dx)} cm)` : 'reta'}`;
  const lateral = (ts: TrechoLateral[]) => ts.map(trecho).join(' + ');
  if (md.simetrica) L.push(`Cada lateral, de baixo para cima: ${lateral(md.trechosEsq)}`);
  else {
    L.push(`Lateral esquerda, de baixo para cima: ${lateral(md.trechosEsq)}`);
    L.push(`Lateral direita, de baixo para cima: ${lateral(md.trechosDir)}`);
  }
  const niveis = md.niveis.filter((n, i, xs) => i === 0 || i === xs.length - 1 || Math.abs(n.largura - xs[i - 1].largura) > 0.5);
  const larg = niveis.map((n, i) => {
    const onde = i === 0 ? 'na base' : i === niveis.length - 1 ? 'no topo' : `a ${fmt(n.y)} cm da base`;
    return `${onde} ${fmt(n.largura)} cm${f < 1 ? ` (volta de ${fmt(n.largura / f)} cm)` : ''}`;
  });
  L.push(`Largura: ${larg.join(' · ')}`);
  L.push(`Largura máxima: ${fmt(c.larguraMaxCm * f)} cm${f < 1 ? ` (volta de ${fmt(c.larguraMaxCm)} cm)` : ''}`);
  return L;
}

/** Esquema 2D em escala: as peças de cada vista lado a lado, como ficam vestidas. */
export function Esquema({ modelo: m }: { modelo: ModeloReceita }) {
  const comp = useMemo(() => compilarTodas(m).filter((c) => c.gauge && c.linhas.length), [m]);
  if (!comp.length) {
    return (
      <section className="cartao">
        <h2>Esquema</h2>
        <p className="descricao">Crie uma peça com montagem e pelo menos um trecho para ver o desenho.</p>
        <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>Ir para Peças</a>
      </section>
    );
  }
  const deitada = (c: PecaCompilada) => (c.colunas / c.gauge!.ptsPorCm) * fatorDeitada(c);
  const medidas = new Map(comp.map((c) => [c.peca.id, medidasContorno(c)]));
  const margem = (c: PecaCompilada) => margensCotas(medidas.get(c.peca.id));
  const largura = (cs: PecaCompilada[]) => cs.reduce((s, c) => s + deitada(c), 0) + FOLGA_CM * Math.max(0, cs.length - 1);
  const margens = (cs: PecaCompilada[]) => cs.reduce((s, c) => s + margem(c).esq + margem(c).dir, 0);
  const grupos = GRUPOS.map((g) => ({ ...g, pecas: comp.filter((c) => c.peca.vista === g.vista) })).filter((g) => g.pecas.length);
  const tela = Math.min(typeof window === 'undefined' ? 640 : window.innerWidth - 72, 1040);
  const maiorAltura = Math.max(...comp.map((c) => c.alturaCm));
  // Mesma escala para todas as vistas, para comparar tamanhos.
  const escala = Math.max(2, Math.min(10, 520 / maiorAltura, ...grupos.map((g) => (tela - margens(g.pecas)) / largura(g.pecas))));

  return (
    <div className="setup">
      <section className="cartao">
        <h2>Esquema em escala</h2>
        <p className="descricao">
          Medidas calculadas pela amostra. As áreas coloridas são os pontos fantasia. Peças em redondo aparecem deitadas (metade da volta). Escala: 10 cm = {fmt(10 * escala, 0)} px.
        </p>
      </section>
      {grupos.map((g) => {
        let x = 4;
        const posicoes = g.pecas.map((c) => {
          const mg = margem(c);
          const px = x + mg.esq;
          x = px + deitada(c) * escala + mg.dir + (fatorDeitada(c) < 1 ? 60 : 0) + (FOLGA_CM * escala) / 2;
          return px;
        });
        const h = Math.max(...g.pecas.map((c) => c.alturaCm)) * escala;
        return (
          <section key={g.vista} className="cartao vista-esquema">
            <h2>{g.titulo}</h2>
            <div className="vista-esquema__rolagem">
              <svg width={x} height={h + TOPO + BASE} role="img"
                aria-label={`${g.titulo}: ${g.pecas.map((c) => `${c.peca.nome}, ${fmt(c.larguraMaxCm)} por ${fmt(c.alturaCm)} cm`).join('; ')}`}>
                {g.pecas.map((c, i) => (
                  <g key={c.peca.id}>
                    <text className="vista-esquema__nome" x={posicoes[i] - margem(c).esq} y={12}>{c.peca.nome}{c.peca.direcao === 'cima_para_baixo' ? ' ↓' : ' ↑'}</text>
                    <Contorno modelo={m} c={c} escala={escala} x={posicoes[i]} y={TOPO + h - c.alturaCm * escala} />
                  </g>
                ))}
              </svg>
            </div>
            {g.pecas.map((c) => {
              const md = medidas.get(c.peca.id);
              if (!md) return null;
              return (
                <div key={c.peca.id}>
                  {g.pecas.length > 1 && <p className="campo__rotulo">{c.peca.nome}</p>}
                  <ul className="medidas-peca">{listaMedidas(c, md).map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              );
            })}
          </section>
        );
      })}
      <p className="descricao">↑ peça feita de baixo para cima · ↓ de cima para baixo.</p>
    </div>
  );
}
