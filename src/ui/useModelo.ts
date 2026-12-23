import { useCallback, useEffect, useRef, useState } from 'react';
import type { ModeloReceita } from '../core/modelo.ts';
import { repositorio } from '../storage/indexeddb.ts';
import { paraSalvar } from './derivados.ts';

export type EstadoSalvo = 'carregando' | 'salvo' | 'salvando' | 'erro' | 'nao_encontrado';

/**
 * Carrega um modelo e salva automaticamente 400 ms depois de cada alteração.
 * Guarda até 50 passos para desfazer/refazer. Digitar num campo conta como um
 * passo só (enquanto for o mesmo campo, sem pausa de mais de 5 s); cada clique
 * é um passo.
 */
export function useModelo(id: string) {
  const [modelo, setModeloEstado] = useState<ModeloReceita>();
  const [estado, setEstado] = useState<EstadoSalvo>('carregando');
  const atual = useRef<ModeloReceita | undefined>(undefined);
  const pendente = useRef<ModeloReceita | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const passado = useRef<ModeloReceita[]>([]);
  const futuro = useRef<ModeloReceita[]>([]);
  const ultimaEdicao = useRef(0);
  const ultimoCampo = useRef<Element | null>(null);
  const ultimaChave = useRef<string | undefined>(undefined);

  const definir = (m: ModeloReceita | undefined) => { atual.current = m; setModeloEstado(m); };

  const gravar = useCallback(async () => {
    window.clearTimeout(timer.current);
    const m = pendente.current;
    if (!m) return;
    pendente.current = undefined;
    try {
      await repositorio.salvar(paraSalvar(m));
      setEstado((e) => (pendente.current ? e : 'salvo'));
    } catch {
      setEstado('erro');
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    setEstado('carregando');
    passado.current = []; futuro.current = [];
    repositorio.obter(id).then(
      (m) => { if (!vivo) return; definir(m); setEstado(m ? 'salvo' : 'nao_encontrado'); },
      () => vivo && setEstado('erro'),
    );
    return () => { vivo = false; void gravar(); };
  }, [id, gravar]);

  useEffect(() => {
    const f = () => { if (document.visibilityState === 'hidden') void gravar(); };
    document.addEventListener('visibilitychange', f);
    addEventListener('pagehide', f);
    return () => { document.removeEventListener('visibilitychange', f); removeEventListener('pagehide', f); };
  }, [gravar]);

  const aplicar = useCallback((novo: ModeloReceita) => {
    definir(novo);
    pendente.current = novo;
    setEstado('salvando');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void gravar(), 400);
  }, [gravar]);

  /** `juntar`: mudanças com a mesma chave (ex.: um arrasto de pintura) contam como um passo só. */
  const atualizar = useCallback((f: (m: ModeloReceita) => ModeloReceita, juntar?: string) => {
    const velho = atual.current;
    if (!velho) return;
    const novo = f(velho);
    if (novo === velho) return;
    const agora = Date.now();
    const el = typeof document === 'undefined' ? null : document.activeElement;
    const digitando = el instanceof HTMLInputElement && el.type !== 'color' || el instanceof HTMLTextAreaElement;
    const mesmoPasso = (digitando && el === ultimoCampo.current && agora - ultimaEdicao.current < 5000)
      || (!!juntar && juntar === ultimaChave.current);
    if (!mesmoPasso) {
      passado.current = [...passado.current.slice(-49), velho];
      futuro.current = [];
    }
    ultimaEdicao.current = agora;
    ultimoCampo.current = digitando ? el : null;
    ultimaChave.current = juntar;
    aplicar(novo);
  }, [aplicar]);

  const desfazer = useCallback(() => {
    const alvo = passado.current.at(-1);
    if (!alvo || !atual.current) return;
    passado.current = passado.current.slice(0, -1);
    futuro.current = [...futuro.current, atual.current];
    ultimoCampo.current = null;
    aplicar(alvo);
  }, [aplicar]);

  const refazer = useCallback(() => {
    const alvo = futuro.current.at(-1);
    if (!alvo || !atual.current) return;
    futuro.current = futuro.current.slice(0, -1);
    passado.current = [...passado.current, atual.current];
    ultimoCampo.current = null;
    aplicar(alvo);
  }, [aplicar]);

  return {
    modelo, estado, atualizar, desfazer, refazer,
    podeDesfazer: passado.current.length > 0, podeRefazer: futuro.current.length > 0,
  };
}
