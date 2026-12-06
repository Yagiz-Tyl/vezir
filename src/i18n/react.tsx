// React tarafı: seçili dilin mesajlarını bileşenlere ulaştırır.
import { createContext, useContext } from 'react';
import { DEFAULT_LANG, messages, type Lang, type PlayMessages, type UiMessages } from './index.ts';

export const LangContext = createContext<Lang>(DEFAULT_LANG);

export function useLang(): Lang {
  return useContext(LangContext);
}

/** Arayüz metinleri */
export function useT(): UiMessages {
  return messages(useContext(LangContext)).ui;
}

/** Bota karşı oyun ve bulmaca metinleri */
export function usePlayT(): PlayMessages {
  return messages(useContext(LangContext)).play;
}
