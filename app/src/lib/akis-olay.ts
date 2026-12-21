import { useEffect } from 'react';

/** Ekranlar arası küçük olay: arama sayfasındaki "Akışı filtrele" akıştaki filtre panelini açar. */
const dinleyiciler = new Set<() => void>();

export function filtrePaneliniAc(): void {
  dinleyiciler.forEach((f) => f());
}

export function useFiltreAcDinle(f: () => void): void {
  useEffect(() => {
    dinleyiciler.add(f);
    return () => {
      dinleyiciler.delete(f);
    };
  }, [f]);
}
