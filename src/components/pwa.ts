"use client";

import { useSyncExternalStore } from "react";

interface EventoInstalar extends Event {
  prompt(): Promise<void>;
}

let convite: EventoInstalar | null = null;
let atualizacao: ServiceWorker | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    convite = e as EventoInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    convite = null;
    avisar();
  });
}

/** Função que abre o convite de instalação, ou null se não estiver disponível. */
export function useInstalar() {
  const evento = useSyncExternalStore(assinar, () => convite, () => null);
  if (!evento) return null;
  return async () => {
    // O navegador só deixa usar cada convite uma vez.
    convite = null;
    avisar();
    await evento.prompt();
  };
}

/** Função que aplica a versão nova do app, ou null se já estiver na última. */
export function useAtualizar() {
  const sw = useSyncExternalStore(assinar, () => atualizacao, () => null);
  return sw && (() => sw.postMessage("ATUALIZAR"));
}

const assinarRede = (f: () => void) => {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
};
export const useOnline = () => useSyncExternalStore(assinarRede, () => navigator.onLine, () => true);

let registrado = false;
export async function registrarServiceWorker() {
  if (registrado || process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  registrado = true;

  const haviaControle = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (haviaControle) window.location.reload();
  });

  try {
    const registro = await navigator.serviceWorker.register("/sw.js");
    const conferir = () => {
      if (registro.waiting && navigator.serviceWorker.controller) {
        atualizacao = registro.waiting;
        avisar();
      }
    };
    conferir();
    registro.addEventListener("updatefound", () => {
      registro.installing?.addEventListener("statechange", conferir);
    });
  } catch (erro) {
    console.error("Não foi possível ativar o uso sem internet", erro);
  }
}
