import { useEffect, useRef, useState } from "react";
import { loadGoogle } from "./google";

interface GoogleSignInButtonProps {
  size?: "large" | "medium";
  text?: "signin_with" | "signin" | "continue_with";
  className?: string;
  /** Se o script do Google não carregar: "aviso" explica o motivo; "esconder" some (ex.: no cabeçalho). */
  onFailure?: "aviso" | "esconder";
}

// O botão é desenhado pelo próprio Google (exigência do "Entrar com Google").
// Ao terminar o login, o token vai para o AuthProvider pelo callback registrado em google.ts.
export default function GoogleSignInButton({
  size = "medium",
  text = "signin_with",
  className,
  onFailure = "aviso",
}: GoogleSignInButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadGoogle()
      .then((google) => {
        if (!active || !ref.current) return;
        google.accounts.id.renderButton(ref.current, {
          type: "standard",
          theme: "filled_black",
          size,
          text,
          shape: "pill",
          locale: "pt-BR",
        });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [size, text]);

  if (failed) {
    if (onFailure === "esconder") return null;
    return (
      <p role="status" className="text-sm text-muted">
        Não foi possível carregar o login do Google. Verifique se algum bloqueador está impedindo.
      </p>
    );
  }
  return <div ref={ref} className={className} />;
}
