import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Botão que abre uma lista curta de opções; fecha ao tocar fora ou com Esc. */
export function Menu({ rotulo, botao, className = '', children }: {
  rotulo: string; botao: ReactNode; className?: string; children: (fechar: () => void) => ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    addEventListener('pointerdown', fora);
    addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', fora); removeEventListener('keydown', esc); };
  }, [aberto]);
  return (
    <div className={`menu ${className}`} ref={caixa}>
      <button type="button" className="menu__botao" aria-label={rotulo} aria-expanded={aberto} aria-controls={id} onClick={() => setAberto((a) => !a)}>
        {botao}
      </button>
      {aberto && <div className="menu__lista" id={id} role="menu">{children(() => setAberto(false))}</div>}
    </div>
  );
}
