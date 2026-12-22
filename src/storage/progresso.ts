/**
 * Progresso do acompanhamento ("estou na carreira 57"), por peça.
 *
 * Fica fora do documento do modelo (tabela `trico_progresso`), para que marcar
 * carreiras no celular não dispute com edições do modelo em outro aparelho.
 * No aparelho, fica no store `meta` do IndexedDB; a mais recente vence.
 */
import { local } from './indexeddb.ts';

export interface RegistroProgresso {
  modeloId: string;
  pecaId: string;
  carreira: number;
  atualizadoEm: string;
  /** Ainda não enviado ao servidor. */
  pendente?: boolean;
}

type Tabela = Record<string, RegistroProgresso>;
const CHAVE = 'progresso';
const chave = (modeloId: string, pecaId: string) => `${modeloId}:${pecaId}`;

const ouvintes = new Set<() => void>();
let aoMarcar: () => void = () => {};

/** A sincronização se registra aqui para enviar logo depois de cada marcação. */
export function quandoMarcar(f: () => void) { aoMarcar = f; }
export function observarProgresso(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; }
const avisar = () => ouvintes.forEach((f) => f());

async function tabela(): Promise<Tabela> {
  return (await local.meta<Tabela>(CHAVE)) ?? {};
}

/** Carreira atual de cada peça do modelo. */
export async function lerProgresso(modeloId: string): Promise<Record<string, number>> {
  const t = await tabela();
  return Object.fromEntries(Object.values(t).filter((r) => r.modeloId === modeloId).map((r) => [r.pecaId, r.carreira]));
}

export async function marcarProgresso(modeloId: string, pecaId: string, carreira: number) {
  const t = await tabela();
  t[chave(modeloId, pecaId)] = { modeloId, pecaId, carreira, atualizadoEm: new Date().toISOString(), pendente: true };
  await local.setMeta(CHAVE, t);
  avisar();
  aoMarcar();
}

export async function pendentesProgresso(): Promise<RegistroProgresso[]> {
  return Object.values(await tabela()).filter((r) => r.pendente);
}

/** Depois de enviar: tira a marca de pendente se nada mudou nesse meio-tempo. */
export async function confirmarProgresso(r: RegistroProgresso) {
  const t = await tabela();
  const k = chave(r.modeloId, r.pecaId);
  if (t[k]?.atualizadoEm === r.atualizadoEm) {
    t[k] = { ...t[k], pendente: false };
    await local.setMeta(CHAVE, t);
  }
}

/** Junta o que veio do servidor: o registro mais recente vence; pendentes locais mais novos ficam. */
export function mesclarProgresso(locais: Tabela, remotos: RegistroProgresso[]): { tabela: Tabela; mudou: boolean } {
  const t = { ...locais };
  let mudou = false;
  for (const r of remotos) {
    const k = chave(r.modeloId, r.pecaId);
    const l = t[k];
    if (!l || Date.parse(r.atualizadoEm) > Date.parse(l.atualizadoEm)) {
      t[k] = { ...r, pendente: false };
      mudou = mudou || !l || l.carreira !== r.carreira;
    }
  }
  return { tabela: t, mudou };
}

export async function aplicarRemotos(remotos: RegistroProgresso[]) {
  const { tabela: t, mudou } = mesclarProgresso(await tabela(), remotos);
  await local.setMeta(CHAVE, t);
  if (mudou) avisar();
}
