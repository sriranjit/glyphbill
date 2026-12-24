export interface GlyphBillDesktopAPI {
  isDesktop: boolean;
  platform: string;
  saveConnection: (rawJson: string) => Promise<{ ok: boolean }>;
  loadConnection: () => Promise<string | null>;
  writeBackup: (filename: string, content: string) => Promise<{ ok: boolean; path?: string }>;
  openBackupFolder: () => Promise<string>;
  printCurrent: () => Promise<{ ok: boolean; error?: string | null }>;
  printPdf: (defaultName: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  openExternal: (url: string) => Promise<boolean>;
}

declare global {
  interface Window {
    glyphbillDesktop?: GlyphBillDesktopAPI;
  }
}
