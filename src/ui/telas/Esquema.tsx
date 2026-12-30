import { useMemo } from 'react';
import { fmt } from '../../core/calculos.ts';
import { compilarTodas, larguraDesenhoCm, medidasContorno, vistaParte, type PecaCompilada } from '../../core/livre.ts';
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
const TOPO = 36;
const BASE = 22;

/** Esquema 2D em escala: as peças de cada vista lado a lado, como ficam vestidas. */
export function Esquema({ modelo: m }: { modelo: ModeloReceita }) {
  // Peças em redondo aparecem em duas partes, frente e costas, lado a lado.
  const comp = useMemo(() => compilarTodas(m).filter((c) => c.gauge && c.linhas.length)
    .flatMap((c) => (c.partesMontagem ? [vistaParte(c, 0), vistaParte(c, 1)] : [c])), [m]);
  const nome = (c: PecaCompilada) => c.peca.nome + (c.partesMontagem ? (c.parteDesenho === 1 ? ' · costas' : ' · frente') : '');
  const chave = (c: PecaCompilada) => `${c.peca.id}-${c.parteDesenho ?? 0}`;
  if (!comp.length) {
    return (
      <section className="cartao">
        <h2>Esquema</h2>
        <p className="descricao">Crie uma peça com montagem e pelo menos um trecho para ver o desenho.</p>
        <a className="botao" href={hrefRota({ tela: 'modelo', id: m.id, passo: 'pecas' })}>Ir para Peças</a>
      </section>
    );
  }
  const deitada = (c: PecaCompilada) => larguraDesenhoCm(c);
  const medidas = new Map(comp.map((c) => [chave(c), medidasContorno(c)]));
  const margem = (c: PecaCompilada) => margensCotas(medidas.get(chave(c)));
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
          Medidas calculadas pela amostra. As áreas coloridas são os pontos fantasia. Peças em redondo aparecem em duas partes: frente e costas. Escala: 10 cm = {fmt(10 * escala, 0)} px.
        </p>
      </section>
      {grupos.map((g) => {
        let x = 4;
        const posicoes = g.pecas.map((c) => {
          const mg = margem(c);
          const px = x + mg.esq;
          x = px + deitada(c) * escala + mg.dir + (FOLGA_CM * escala) / 2;
          return px;
        });
        const h = Math.max(...g.pecas.map((c) => c.alturaCm)) * escala;
        return (
          <section key={g.vista} className="cartao vista-esquema">
            <h2>{g.titulo}</h2>
            <div className="vista-esquema__rolagem">
              <svg width={x} height={h + TOPO + BASE} role="img"
                aria-label={`${g.titulo}: ${g.pecas.map((c) => `${nome(c)}, ${fmt(larguraDesenhoCm(c))} por ${fmt(c.alturaCm)} cm`).join('; ')}`}>
                {g.pecas.map((c, i) => (
                  <g key={chave(c)}>
                    <text className="vista-esquema__nome" x={posicoes[i] - margem(c).esq} y={12}>{nome(c)}{c.peca.direcao === 'cima_para_baixo' ? ' ↓' : ' ↑'}</text>
                    <Contorno modelo={m} c={c} escala={escala} x={posicoes[i]} y={TOPO + h - c.alturaCm * escala} />
                  </g>
                ))}
              </svg>
            </div>
          </section>
        );
      })}
      <p className="descricao">↑ peça feita de baixo para cima · ↓ de cima para baixo.</p>
    </div>
  );
}
