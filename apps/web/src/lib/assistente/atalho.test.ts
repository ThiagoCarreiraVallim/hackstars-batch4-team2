import { describe, expect, it } from 'vitest';
import { ehAtalhoAssistente, rotuloAtalho } from './atalho';

const tecla = (
  key: string,
  mod: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {},
) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mod,
});

describe('ehAtalhoAssistente', () => {
  it('⌘K e Ctrl+K abrem; K sozinho ou com Alt/Shift, não', () => {
    expect(ehAtalhoAssistente(tecla('k', { metaKey: true }))).toBe(true);
    expect(ehAtalhoAssistente(tecla('K', { ctrlKey: true }))).toBe(true);
    expect(ehAtalhoAssistente(tecla('k'))).toBe(false);
    expect(ehAtalhoAssistente(tecla('k', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(ehAtalhoAssistente(tecla('k', { metaKey: true, altKey: true }))).toBe(false);
    expect(ehAtalhoAssistente(tecla('j', { ctrlKey: true }))).toBe(false);
  });
});

describe('rotuloAtalho', () => {
  it('⌘K no Mac, Ctrl+K no resto', () => {
    expect(rotuloAtalho('MacIntel')).toBe('⌘K');
    expect(rotuloAtalho('iPhone')).toBe('⌘K');
    expect(rotuloAtalho('Win32')).toBe('Ctrl+K');
    expect(rotuloAtalho(undefined)).toBe('Ctrl+K');
  });
});
