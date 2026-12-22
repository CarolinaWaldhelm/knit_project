/**
 * Acesso ao Supabase: login por e-mail e senha e leitura/gravação dos modelos.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { nuvemConfigurada, SUPABASE_KEY, SUPABASE_URL } from '../config.ts';
import type { Pendencia, Remota } from './mesclagem.ts';
import type { RegistroProgresso } from './progresso.ts';
import { migrar } from './repositorio.ts';

export const supabase: SupabaseClient | undefined = nuvemConfigurada
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'trico-croche-auth' } })
  : undefined;

function cliente(): SupabaseClient {
  if (!supabase) throw new Error('Supabase não configurado');
  return supabase;
}

/** Mensagens do Supabase em português. */
export function traduzirErro(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(msg)) return 'E-mail ainda não confirmado. Peça para confirmar a conta no painel do Supabase.';
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Sem conexão com o servidor. Tente de novo quando estiver online.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos.';
  if (/jwt|not authenticated|faça login/i.test(msg)) return 'Sua sessão expirou. Entre de novo.';
  return msg;
}

export async function entrar(email: string, senha: string) {
  const { error } = await cliente().auth.signInWithPassword({ email: email.trim(), password: senha });
  if (error) throw new Error(traduzirErro(error));
}

export async function sair() {
  await cliente().auth.signOut();
}

interface Linha { id: string; documento: unknown; atualizado_em: string; excluido_em: string | null }

/**
 * Todos os modelos da conta (inclusive os marcados como excluídos).
 * Um documento que este app não sabe ler (criado por uma versão mais nova)
 * fica de fora e é contado em `ignorados`, em vez de travar a sincronização.
 */
export async function baixar(): Promise<{ remotas: Remota[]; ignorados: string[] }> {
  const { data, error } = await cliente()
    .from('trico_modelos')
    .select('id, documento, atualizado_em, excluido_em');
  if (error) throw error;
  const remotas: Remota[] = [];
  const ignorados: string[] = [];
  for (const l of data as Linha[]) {
    try {
      remotas.push({ id: l.id, documento: l.excluido_em ? (l.documento as Remota['documento']) : migrar(l.documento), atualizadoEm: l.atualizado_em, excluidoEm: l.excluido_em });
    } catch {
      ignorados.push(l.id);
    }
  }
  return { remotas, ignorados };
}

/** Envia uma alteração. O servidor só aplica se for mais nova que a dele. */
export async function enviar(p: Pendencia): Promise<boolean> {
  const { data, error } = await cliente().rpc('trico_salvar', {
    p_id: p.id,
    p_documento: p.documento,
    p_atualizado_em: p.atualizadoEm,
    p_excluido: p.tipo === 'excluir',
  });
  if (error) throw error;
  return data === true;
}

// ---------------------------------------------------------------------------
// Progresso do acompanhamento (tabela trico_progresso)
// ---------------------------------------------------------------------------

interface LinhaProgresso { modelo_id: string; peca_id: string; carreira: number; atualizado_em: string }

export async function baixarProgresso(): Promise<RegistroProgresso[]> {
  const { data, error } = await cliente().from('trico_progresso').select('modelo_id, peca_id, carreira, atualizado_em');
  if (error) throw error;
  return (data as LinhaProgresso[]).map((l) => ({ modeloId: l.modelo_id, pecaId: l.peca_id, carreira: l.carreira, atualizadoEm: l.atualizado_em }));
}

export async function enviarProgresso(r: RegistroProgresso): Promise<boolean> {
  const { data, error } = await cliente().rpc('trico_progresso_salvar', {
    p_modelo_id: r.modeloId, p_peca_id: r.pecaId, p_carreira: r.carreira, p_atualizado_em: r.atualizadoEm,
  });
  if (error) throw error;
  return data === true;
}

/** A tabela ainda não foi criada no projeto (schema.sql antigo). */
export function faltaTabela(e: unknown): boolean {
  const m = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  return code === '42P01' || code === 'PGRST205' || code === 'PGRST202' || /does not exist|could not find/i.test(m);
}
