import { LogOut } from "lucide-react";
import Button from "../components/Button";
import { cn } from "../lib/cn";
import { useAuth } from "./authContext";
import GoogleSignInButton from "./GoogleSignInButton";

/** Canto do cabeçalho: "Entrar com Google" ou a conta logada com o botão Sair. */
export default function AccountMenu({ className }: { className?: string }) {
  const { status, user, signOut } = useAuth();

  if (status === "disabled") return null;
  if (status === "loading") {
    return <span className={cn("h-9 w-9 animate-pulse rounded-full bg-surface-strong", className)} aria-hidden="true" />;
  }
  if (status === "anonymous" || !user) {
    return <GoogleSignInButton className={className} text="signin" onFailure="esconder" />;
  }

  const firstName = user.name.split(" ")[0];
  return (
    <div className={cn("flex items-center gap-2", className)}>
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
      <span className="hidden max-w-[8rem] truncate text-sm font-semibold text-ink xl:inline" title={user.email}>
        {firstName}
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={signOut}
        icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
        aria-label={`Sair da conta de ${user.name}`}
      >
        Sair
      </Button>
    </div>
  );
}
