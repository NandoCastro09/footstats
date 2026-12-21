import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, LogOut, Target } from "lucide-react";
import { cn } from "../lib/cn";
import { useAuth } from "./authContext";
import GoogleSignInButton from "./GoogleSignInButton";
import type { User } from "../types";

/** Canto do cabeçalho: "Entrar com Google" ou a conta logada (com Meus palpites e Sair). */
export default function AccountMenu({ className }: { className?: string }) {
  const { status, user, signOut } = useAuth();

  if (status === "disabled") return null;
  if (status === "loading") {
    return <span className={cn("h-9 w-9 animate-pulse rounded-full bg-surface-strong", className)} aria-hidden="true" />;
  }
  if (status === "anonymous" || !user) {
    return <GoogleSignInButton className={className} text="signin" onFailure="esconder" />;
  }

  return <SignedInMenu user={user} signOut={signOut} className={className} />;
}

/**
 * A bolinha da conta abre um menu com "Meus palpites" e "Sair" (cabem numa linha só no topo).
 * Fecha com Esc, clique fora ou ao escolher um item.
 */
function SignedInMenu({ user, signOut, className }: { user: User; signOut: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const location = useLocation();

  // Trocar de página fecha o menu.
  const [path, setPath] = useState(location.pathname);
  if (path !== location.pathname) {
    setPath(location.pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstName = user.name.split(" ")[0];
  const itemClass =
    "flex min-h-touch w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-surface-strong hover:text-lime focus-visible:bg-surface-strong";

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Conta de ${user.name}`}
        title={`${user.name} · ${user.email}`}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-touch items-center gap-1 rounded-full pl-1 pr-1.5 text-ink-2 hover:text-lime"
      >
        {user.pictureUrl ? (
          <img
            src={user.pictureUrl}
            alt=""
            width={32}
            height={32}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-lime font-bold text-ink-inverse"
          >
            {firstName.charAt(0).toUpperCase()}
          </span>
        )}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-panel border border-line-strong bg-surface p-2 shadow-xl"
        >
          <div className="border-b border-line px-3 pb-2 pt-1">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <ul className="pt-2">
            <li>
              <Link to="/palpites" className={itemClass} onClick={() => setOpen(false)}>
                <Target className="h-4 w-4" aria-hidden="true" />
                Meus palpites
              </Link>
            </li>
            <li>
              <button
                type="button"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  signOut();
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sair
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
