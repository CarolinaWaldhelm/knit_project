import { CATEGORIAS, PONTOS } from '../../core/catalogo.ts';
import { fmt, texDoRotulo } from '../../core/calculos.ts';
import type { Amostra, Barra, CategoriaFio, ConfigPonto, ModeloReceita, Multiplo, PontoFantasia } from '../../core/modelo.ts';
import { Avisos } from '../componentes/Avisos.tsx';
import { CampoNumero } from '../componentes/CampoNumero.tsx';
import { Escolha } from '../componentes/Escolha.tsx';
import { Simulador } from '../componentes/Simulador.tsx';
import { amostraPrincipal, type Derivados } from '../derivados.ts';
import { gaugeDoModelo, pecasDaReceita, trocarTecnica } from '../novoModelo.ts';
import { equivalencias, lerReceita } from '../../core/receita.ts';
import { Equivalencias } from './NovoProjeto.tsx';

type Atualizar = (f: (m: ModeloReceita) => ModeloReceita) => void;

const BARRAS_OPCOES: { valor: Barra['codigo'] | 'nenhuma'; texto: string }[] = [
  { valor: 'nenhuma', texto: 'Sem barra' },
  { valor: 'sanfona_1x1', texto: 'Sanfona 1x1' },
  { valor: 'sanfona_2x2', texto: 'Sanfona 2x2' },
  { valor: 'tricot_liga', texto: 'Ponto tricô (liga)' },
];

function CampoMultiplo(props: { rotulo: string; unidade: string; valor?: Multiplo; onChange: (m?: Multiplo) => void; dica: string }) {
  const { valor } = props;
  return (
    <fieldset className="multiplo">
      <legend className="campo__rotulo">{props.rotulo}</legend>
      <div className="multiplo__linha">
        <span>múltiplo de</span>
        <CampoNumero ocultarRotulo rotulo={`${props.rotulo}: múltiplo de`} inteiro min={1} valor={valor?.de} placeholder="—"
          onChange={(de) => props.onChange(de ? { de, mais: valor?.mais ?? 0 } : undefined)} />
        <span>+</span>
        <CampoNumero ocultarRotulo rotulo={`${props.rotulo}: mais`} inteiro min={0} valor={valor ? valor.mais : undefined} placeholder="0"
          onChange={(mais) => valor && props.onChange({ de: valor.de, mais: mais ?? 0 })} />
        <span>{props.unidade}</span>
      </div>
      <span className="campo__dica">{props.dica}</span>
    </fieldset>
  );
}

export function Setup({ modelo: m, d, atualizar }: { modelo: ModeloReceita; d: Derivados; atualizar: Atualizar }) {
  const a = amostraPrincipal(m);
  const pontos = PONTOS[m.tecnica];
  const infoPonto = pontos.find((p) => p.codigo === m.ponto.codigo);
  const categoria = m.fio.categoria && m.fio.categoria !== 'nao_sei' ? CATEGORIAS[m.fio.categoria] : undefined;
  const faixa = categoria ? (m.tecnica === 'trico' ? categoria.agulhaTrico : categoria.agulhaCroche) : undefined;
  const texCalculado = m.fio.rotulo?.metros && m.fio.rotulo?.gramas ? texDoRotulo(m.fio.rotulo.metros, m.fio.rotulo.gramas) : undefined;

  const setAmostra = (p: Partial<Amostra>) =>
    atualizar((x) => ({ ...x, amostras: x.amostras.map((y) => (y.id === x.amostraPrincipalId ? { ...y, ...p } : y)) }));
  const setPonto = (f: (p: ConfigPonto) => ConfigPonto) => atualizar((x) => ({ ...x, ponto: f(x.ponto) }));
  const setFantasia = (p: Partial<PontoFantasia>) =>
    setPonto((x) => ({ ...x, fantasia: { legenda: '', ...x.fantasia, ...p } }));
  const setRotulo = (p: { metros?: number; gramas?: number }) =>
    atualizar((x) => {
      const r = { metros: x.fio.rotulo?.metros ?? 0, gramas: x.fio.rotulo?.gramas ?? 0, ...p };
      return { ...x, fio: { ...x.fio, rotulo: r.metros || r.gramas ? r : undefined } };
    });

  return (
    <div className="setup">
      {m.derivadoDe && (
        <p className="aviso aviso--info">
          Adaptação de “{m.derivadoDe.nome}”. Troque aqui o fio, a agulha e a amostra: pontos e carreiras são recalculados pelas medidas em cm, e o original não muda.
        </p>
      )}
      {m.receitaOriginal && <AdaptarReceita modelo={m} atualizar={atualizar} />}
      <section className="cartao">
        <h2>Técnica</h2>
        <Escolha rotulo="Técnica" ocultarRotulo estilo="segmentado" valor={m.tecnica}
          opcoes={[{ valor: 'trico', texto: 'Tricô' }, { valor: 'croche', texto: 'Crochê' }]}
          onChange={(t) => atualizar((x) => trocarTecnica(x, t))} />
      </section>

      <section className="cartao">
        <h2>Fio e agulha</h2>
        <CampoNumero rotulo={m.tecnica === 'trico' ? 'Agulha' : 'Agulha de crochê'} unidade="mm" min={0.5}
          valor={m.ferramenta.diametroMm || undefined}
          dica={faixa ? `Faixa usual para fio ${categoria!.nome.toLowerCase()}: ${fmt(faixa[0], 2)}–${fmt(faixa[1], 2)} mm` : undefined}
          onChange={(n) => atualizar((x) => ({ ...x, ferramenta: { ...x.ferramenta, diametroMm: n ?? 0 } }))} />
        <Escolha<CategoriaFio> rotulo="Espessura do fio (opcional)" valor={m.fio.categoria}
          opcoes={[
            ...Object.entries(CATEGORIAS).map(([k, v]) => ({ valor: k as CategoriaFio, texto: v.nome })),
            { valor: 'nao_sei', texto: 'Não sei / Outro' },
          ]}
          onChange={(c) => atualizar((x) => ({ ...x, fio: { ...x.fio, categoria: x.fio.categoria === c ? undefined : c } }))} />
        <details className="detalhes" open={!!(m.fio.tex || m.fio.rotulo)}>
          <summary>Dados do rótulo (TEX ou metragem)</summary>
          <p className="campo__dica">Nem todo novelo informa a espessura. Metragem e peso do rótulo dão uma estimativa melhor que a categoria.</p>
          <div className="grade-2">
            <CampoNumero rotulo="Metros no novelo" unidade="m" min={1} valor={m.fio.rotulo?.metros || undefined}
              onChange={(metros) => setRotulo({ metros: metros ?? 0 })} />
            <CampoNumero rotulo="Peso do novelo" unidade="g" min={1} valor={m.fio.rotulo?.gramas || undefined}
              onChange={(gramas) => setRotulo({ gramas: gramas ?? 0 })} />
          </div>
          <CampoNumero rotulo="TEX (se souber)" unidade="tex" min={1} valor={m.fio.tex}
            dica={texCalculado ? `Pelo rótulo: ${fmt(texCalculado, 0)} tex` : 'TEX = gramas por 1000 m'}
            onChange={(tex) => atualizar((x) => ({ ...x, fio: { ...x.fio, tex } }))} />
        </details>
      </section>

      <section className="cartao">
        <h2>{m.molde.tipo === 'livre' ? 'Ponto da amostra' : 'Ponto'}</h2>
        {m.molde.tipo === 'livre' && <p className="descricao">O ponto em que você fez a amostra. Os pontos de cada trecho e os pontos fantasia ficam na aba Peças.</p>}
        <Escolha rotulo="Tipo de ponto" ocultarRotulo valor={m.ponto.codigo}
          opcoes={pontos.map((p) => ({ valor: p.codigo, texto: p.abreviacao ? `${p.nome} (${p.abreviacao})` : p.nome, dica: p.descricao }))}
          onChange={(codigo) => setPonto((x) => ({ ...x, codigo }))} />
        {infoPonto && <p className="descricao">{infoPonto.descricao}</p>}

        {m.ponto.codigo === 'fantasia' && (
          <div className="painel-fantasia">
            <label className="campo">
              <span className="campo__rotulo">Nome do ponto</span>
              <input type="text" value={m.ponto.fantasia?.nome ?? ''} placeholder="Ex.: ponto canelado"
                onChange={(e) => setFantasia({ nome: e.target.value || undefined })} />
            </label>
            <label className="campo">
              <span className="campo__rotulo">Legenda</span>
              <textarea rows={3} value={m.ponto.fantasia?.legenda ?? ''} placeholder="C1: *2 m, 2 tr* até o fim…"
                onChange={(e) => setFantasia({ legenda: e.target.value })} />
            </label>
            <CampoMultiplo rotulo="Pontos" unidade="pts" valor={m.ponto.fantasia?.multiploPontos}
              dica="Ex.: múltiplo de 4 + 2. Ourelas são somadas à parte."
              onChange={(multiploPontos) => setFantasia({ multiploPontos })} />
            <CampoMultiplo rotulo="Repetição vertical (opcional)" unidade="carr" valor={m.ponto.fantasia?.multiploCarreiras}
              dica="Ex.: o padrão se repete a cada 4 carreiras."
              onChange={(multiploCarreiras) => setFantasia({ multiploCarreiras })} />
            <Escolha rotulo="Textura" valor={String(m.ponto.fantasia?.fatorAbertura ?? 1)}
              opcoes={[{ valor: '0.9', texto: 'Fechado / texturizado' }, { valor: '1', texto: 'Neutro' }, { valor: '1.2', texto: 'Rendado / aberto' }]}
              onChange={(v) => setFantasia({ fatorAbertura: Number(v) === 1 ? undefined : Number(v) })} />
          </div>
        )}

        {m.tecnica === 'trico' && m.molde.tipo !== 'livre' && (
          <div className="painel-barra">
            <Escolha rotulo="Barra (opcional)" valor={m.ponto.barra?.codigo ?? 'nenhuma'} opcoes={BARRAS_OPCOES}
              onChange={(v) => atualizar((x) => {
                const barra = v === 'nenhuma' ? undefined : { alturaCm: 4, ...x.ponto.barra, codigo: v };
                const molde = barra && x.molde.tipo === 'retangulo' && !x.molde.params.barra
                  ? { ...x.molde, params: { ...x.molde.params, barra: { onde: 'inferior_superior' as const } } }
                  : x.molde;
                return { ...x, ponto: { ...x.ponto, barra }, molde };
              })} />
            {m.ponto.barra && (
              <CampoNumero rotulo="Altura da barra" unidade="cm" min={0.1} valor={m.ponto.barra.alturaCm}
                onChange={(alturaCm) => alturaCm && setPonto((x) => ({ ...x, barra: { ...x.barra!, alturaCm } }))} />
            )}
          </div>
        )}
      </section>

      <section className="cartao">
        <h2>Amostra</h2>
        <p className="descricao">Faça um quadrado {m.tecnica === 'trico' ? 'tricotado' : 'de crochê'} no ponto escolhido (de preferência lavado e seco), meça e conte.</p>
        <div className="grade-2">
          <CampoNumero rotulo="Largura medida" unidade="cm" min={0.1} valor={a.larguraCm || undefined} onChange={(n) => setAmostra({ larguraCm: n ?? 0 })} />
          <CampoNumero rotulo="Pontos na largura" unidade="pts" min={0.5} valor={a.pontos || undefined} onChange={(n) => setAmostra({ pontos: n ?? 0 })} />
          <CampoNumero rotulo="Altura medida" unidade="cm" min={0.1} valor={a.alturaCm || undefined} onChange={(n) => setAmostra({ alturaCm: n ?? 0 })} />
          <CampoNumero rotulo="Carreiras na altura" unidade="carr" min={0.5} valor={a.carreiras || undefined} onChange={(n) => setAmostra({ carreiras: n ?? 0 })} />
        </div>
        <div className="grade-2">
          <CampoNumero rotulo="Peso da amostra (opcional)" unidade="g" min={0.1} valor={a.peso?.gramas}
            dica="Para calcular quantos novelos comprar. Uma balança de cozinha serve."
            onChange={(gramas) => setAmostra({ peso: gramas ? { ...a.peso, gramas } : undefined })} />
        </div>
        {a.peso?.gramas ? (
          <details className="detalhes" open={!!(a.peso.larguraCm || a.peso.alturaCm)}>
            <summary>A amostra pesada é maior que a área medida?</summary>
            <p className="campo__dica">Se você contou os pontos só no meio da amostra, informe o tamanho dela inteira. Em branco = {fmt(a.larguraCm || 0)} × {fmt(a.alturaCm || 0)} cm.</p>
            <div className="grade-2">
              <CampoNumero rotulo="Largura da amostra inteira" unidade="cm" min={0.1} valor={a.peso.larguraCm}
                onChange={(larguraCm) => setAmostra({ peso: { ...a.peso!, larguraCm } })} />
              <CampoNumero rotulo="Altura da amostra inteira" unidade="cm" min={0.1} valor={a.peso.alturaCm}
                onChange={(alturaCm) => setAmostra({ peso: { ...a.peso!, alturaCm } })} />
            </div>
          </details>
        ) : null}
        <label className="checkbox">
          <input type="checkbox" checked={!!a.lavadaBloqueada} onChange={(e) => setAmostra({ lavadaBloqueada: e.target.checked })} />
          Amostra lavada / bloqueada
        </label>
        <p className={`gauge${d.gauge ? '' : ' gauge--vazio'}`} aria-live="polite">
          {d.gauge
            ? <><strong>{fmt(d.gauge.ptsPorCm, 2)} pts/cm</strong> · <strong>{fmt(d.gauge.carrPorCm, 2)} carr/cm</strong>
              <span> ({fmt(d.gauge.pts10)} pts × {fmt(d.gauge.carr10)} carr em 10 cm)</span></>
            : 'Preencha os quatro campos para calcular pts/cm e carr/cm.'}
        </p>
      </section>

      <section className="cartao">
        <h2>Simulação de caimento</h2>
        <Simulador caimento={d.caimento} tecnica={m.tecnica} />
        <Avisos avisos={d.caimento.avisos.filter((x) => x.nivel !== 'info')} />
      </section>
    </div>
  );
}

/** Projeto criado de uma receita: compara a amostra da receita com a sua e recalcula as peças. */
function AdaptarReceita({ modelo: m, atualizar }: { modelo: ModeloReceita; atualizar: Atualizar }) {
  const r = m.receitaOriginal!;
  const g = gaugeDoModelo(m);
  const eq = g ? equivalencias(r, { ppc: g.ppc, cpc: g.cpc, agulhaMm: m.ferramenta.diametroMm, metrosNovelo: m.fio.rotulo?.metros }) : undefined;
  return (
    <section className="cartao">
      <h2>Adaptar a receita</h2>
      <p className="descricao">
        Este projeto veio de uma receita{r.amostra ? <> com amostra de <strong>{r.amostra.pontos} pts × {r.amostra.carreiras} carr em {fmt(r.amostra.cm)} cm</strong></> : ''}
        {r.agulhaMm ? <> e agulha {fmt(r.agulhaMm)} mm</> : ''}{r.fio?.nome ? <> (fio {r.fio.nome})</> : ''}.
        Coloque abaixo, em “Amostra”, os pontos e carreiras da sua amostra com o seu fio e a sua agulha, e recalcule as peças.
      </p>
      {!r.amostra && <p className="aviso">A receita não tinha amostra; os pontos foram usados como estão nela.</p>}
      {eq && <Equivalencias eq={eq} />}
      <details className="detalhes">
        <summary>Ver o texto da receita</summary>
        <pre className="receita__original-texto">{r.texto}</pre>
      </details>
      <button type="button" className="botao" disabled={!g} onClick={() => {
        if (!confirm('Recalcular as peças da receita para a amostra atual? As peças feitas pela receita são montadas de novo (o que você mudou nelas à mão se perde; outras peças e padrões ficam).')) return;
        atualizar((x) => {
          const rl = lerReceita(r.texto, r.tamanho);
          const { pecas, fantasias } = pecasDaReceita(x, rl);
          // Troca só as peças que vieram da receita (pelo nome), mantendo as outras.
          const nomes = new Set(pecas.map((p) => p.nome));
          const outras = (x.pecas ?? []).filter((p) => !nomes.has(p.nome));
          return { ...x, fantasias, pecas: [...pecas, ...outras] };
        });
      }}>Recalcular as peças para a minha amostra</button>
    </section>
  );
}
