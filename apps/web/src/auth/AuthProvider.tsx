import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../services/api";
import type { User } from "../types";
import { useToast } from "../components/toast/toastContext";
import { queryKeys } from "../hooks/useApi";
import { AuthContext, type AuthStatus } from "./authContext";
import { GOOGLE_CLIENT_ID, loadGoogle, setGoogleCallback } from "./google";
import { getSessionToken, onSessionExpired, setSessionToken } from "./session";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const enabled = Boolean(GOOGLE_CLIENT_ID);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() =>
    !enabled ? "disabled" : getSessionToken() ? "loading" : "anonymous"
  );

  // Palpites ("meus") e bolões mudam com a conta: ao entrar e sair, busca de novo
  // e apaga os bolões da conta anterior do cache.
  const refreshPredictions = useCallback(() => {
    queryClient.removeQueries({ queryKey: queryKeys.groups });
    queryClient.removeQueries({ queryKey: queryKeys.predictions });
    return Promise.resolve();
  }, [queryClient]);

  // Ao abrir o site com um token salvo, confere com a API se ele ainda vale.
  useEffect(() => {
    if (!enabled || !getSessionToken()) return;
    let active = true;
    api.auth
      .me()
      .then((me) => {
        if (!active) return;
        setUser(me);
        setStatus("signed-in");
      })
      .catch(() => {
        // 401 já apaga o token (onSessionExpired abaixo). Falha de rede: segue como visitante por ora.
        if (active) setStatus("anonymous");
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(
    () =>
      onSessionExpired(() => {
        setUser(null);
        setStatus("anonymous");
        toast.error("Sua sessão expirou", "Entre de novo com o Google para continuar.");
        refreshPredictions();
      }),
    [toast, refreshPredictions]
  );

  const signInWithGoogle = useCallback(
    async (credential: string) => {
      try {
        const session = await api.auth.google(credential);
        setSessionToken(session.token);
        setUser(session.user);
        setStatus("signed-in");
        toast.success("Você entrou", `Olá, ${session.user.name.split(" ")[0]}!`);
        refreshPredictions();
      } catch (error) {
        toast.error(
          "Não foi possível entrar",
          error instanceof Error ? error.message : "Tente de novo em instantes."
        );
      }
    },
    [toast, refreshPredictions]
  );

  const signOut = useCallback(() => {
    setSessionToken(null);
    setUser(null);
    setStatus("anonymous");
    // Evita que o Google entre de novo sozinho na próxima visita.
    window.google?.accounts.id.disableAutoSelect();
    refreshPredictions();
  }, [refreshPredictions]);

  useEffect(() => {
    if (!enabled) return;
    setGoogleCallback((credential) => void signInWithGoogle(credential));
    loadGoogle().catch(() => {
      // Sem o script do Google (bloqueador, rede): o botão mostra o aviso; o resto do site segue.
    });
  }, [enabled, signInWithGoogle]);

  const value = useMemo(
    () => ({ status, user, signInWithGoogle, signOut }),
    [status, user, signInWithGoogle, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
