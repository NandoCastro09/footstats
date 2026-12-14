import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/** Atalhos do menu nativo (Ctrl+1..4) chegam do processo principal e trocam a tela. */
export default function MenuNavigation() {
  const navigate = useNavigate();
  useEffect(
    () => window.footstats?.onNavigate((route) => navigate(route)),
    [navigate]
  );
  return null;
}
