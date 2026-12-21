import { Users } from "lucide-react";
import EmptyState from "../EmptyState";
import GoogleSignInButton from "../../auth/GoogleSignInButton";
import { useAuth } from "../../auth/authContext";

/** Bolões exigem conta: mostra o motivo e o botão do Google (ou avisa se o login não está configurado). */
export default function GroupSignIn({
  message,
  disabledMessage = "O login com Google não está configurado neste site.",
}: {
  message: string;
  disabledMessage?: string;
}) {
  const { status } = useAuth();
  if (status === "loading") return null;

  if (status === "disabled") {
    return (
      <EmptyState
        icon={<Users className="h-10 w-10 text-lime" aria-hidden="true" />}
        title="Login indisponível"
        description={disabledMessage}
      />
    );
  }

  return (
    <EmptyState
      icon={<Users className="h-10 w-10 text-lime" aria-hidden="true" />}
      title="Entre para participar"
      description={message}
      action={<GoogleSignInButton text="continue_with" />}
    />
  );
}
