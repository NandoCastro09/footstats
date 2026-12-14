import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Barra de ferramentas logo abaixo do título (filtros, busca, seletor de rodada...). */
  toolbar?: ReactNode;
}

/** Cabeçalho das telas do desktop: título compacto, ações à direita e barra de ferramentas fixa. */
export default function PageHeader({
  title,
  subtitle,
  actions,
  toolbar,
}: PageHeaderProps) {
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
      <div className="flex items-center gap-4 px-6 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[28px] font-bold uppercase leading-none tracking-wide text-ink">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 truncate text-sm text-muted">{subtitle}</p>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </div>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-3 px-6 pb-3">
          {toolbar}
        </div>
      )}
    </div>
  );
}

/** Botão compacto de barra de ferramentas. */
export function ToolButton({
  children,
  active,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? "border-lime bg-primary-light text-lime"
          : "border-line-strong bg-surface text-ink-soft hover:border-muted hover:text-ink"
      } ${className}`}
    >
      {children}
    </button>
  );
}
