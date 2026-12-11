// Telegram WebApp SDK & Bot API integration helpers.
// Reads optional token from Vite env (VITE_TELEGRAM_BOT_TOKEN) or runtime localStorage setting.

const BOT_TOKEN_STORAGE_KEY = 'fcos_tg_bot_token_override';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
  };
  colorScheme?: 'light' | 'dark';
  ready?: () => void;
  expand?: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function getTelegramUserFromWebApp(): TelegramWebAppUser | null {
  const tg = getTelegramWebApp();
  return tg?.initDataUnsafe?.user ?? null;
}

export function getConfiguredBotToken(): string {
  const envToken = (import.meta.env.VITE_TELEGRAM_BOT_TOKEN as string | undefined)?.trim() ?? '';
  if (envToken) return envToken;
  if (typeof window !== 'undefined') {
    return (localStorage.getItem(BOT_TOKEN_STORAGE_KEY) ?? '').trim();
  }
  return '';
}

export function saveBotTokenOverride(token: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = token.trim();
  if (trimmed) {
    localStorage.setItem(BOT_TOKEN_STORAGE_KEY, trimmed);
  } else {
    localStorage.removeItem(BOT_TOKEN_STORAGE_KEY);
  }
}

export function maskBotToken(token: string): string {
  if (!token) return 'Not configured';
  const parts = token.split(':');
  if (parts.length !== 2) return '••••••';
  return `${parts[0]}:${parts[1].slice(0, 4)}••••••••${parts[1].slice(-4)}`;
}

export async function verifyTelegramBotConnection(): Promise<
  | { ok: true; username: string; firstName: string; id: number }
  | { ok: false; error: string }
> {
  const token = getConfiguredBotToken();
  if (!token) {
    return {
      ok: false,
      error: 'No Telegram Bot Token found. Set VITE_TELEGRAM_BOT_TOKEN or save it in Settings.',
    };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = (await res.json()) as {
      ok: boolean;
      result?: { id: number; first_name: string; username: string };
      description?: string;
    };
    if (!data.ok || !data.result) {
      return { ok: false, error: data.description ?? 'Telegram API rejected token.' };
    }
    return {
      ok: true,
      id: data.result.id,
      firstName: data.result.first_name,
      username: data.result.username,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error reaching Telegram Bot API.',
    };
  }
}

export async function sendTelegramBotMessage(
  chatId: string,
  text: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = getConfiguredBotToken();
  if (!token) {
    return { ok: false, error: 'Missing Telegram Bot Token.' };
  }
  if (!chatId || !/^-?\d+$/.test(chatId.trim())) {
    return { ok: false, error: 'Invalid numeric Telegram Chat ID.' };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
        parse_mode: 'HTML',
      }),
    });
    const data = (await res.json()) as { ok: boolean; description?: string };
    if (!data.ok) {
      return { ok: false, error: data.description ?? 'Telegram sendMessage failed.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending Telegram message.',
    };
  }
}
