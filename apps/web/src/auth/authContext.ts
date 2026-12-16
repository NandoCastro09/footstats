import { createContext, useContext } from "react";
import type { User } from "../types";

export type AuthStatus =
  /** Login não configurado (sem VITE_GOOGLE_CLIENT_ID) ou fora do site, como no app desktop. */
  | "disabled"
  /** Conferindo com a API se o token salvo ainda vale. */
  | "loading"
  | "anonymous"
  | "signed-in";

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  /** Recebe o token que o botão do Google entrega e troca pela sessão da API. */
  signInWithGoogle: (credential: string) => Promise<void>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  status: "disabled",
  user: null,
  signInWithGoogle: async () => {},
  signOut: () => {},
});

export const useAuth = () => useContext(AuthContext);
