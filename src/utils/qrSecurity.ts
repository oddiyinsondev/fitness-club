export interface QrTokenPayload {
  v: 1;
  cid: string;
  iat: number;
  exp: number;
  nonce: string;
  sig: string;
}

const SIGNING_SALT = 'FCOS_QR_V1_DYNAMIC_SALT_2026';

function computeSignature(cid: string, iat: number, exp: number, nonce: string): string {
  const input = `${cid}|${iat}|${exp}|${nonce}|${SIGNING_SALT}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).toUpperCase();
}

export function generateRotatingQrToken(customerId: string, ttlSeconds = 60): {
  encoded: string;
  payload: QrTokenPayload;
} {
  const iat = Date.now();
  const exp = iat + ttlSeconds * 1000;
  const nonce = `${Math.random().toString(36).slice(2, 8)}${iat.toString(36).slice(-4)}`.toUpperCase();
  const sig = computeSignature(customerId, iat, exp, nonce);
  const payload: QrTokenPayload = { v: 1, cid: customerId, iat, exp, nonce, sig };
  const encoded = `FCQR1:${btoa(JSON.stringify(payload))}`;
  return { encoded, payload };
}

export type QrValidationResult =
  | { valid: true; payload: QrTokenPayload }
  | { valid: false; reason: string };

export function verifyQrToken(rawInput: string, usedNonces: string[]): QrValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('FCQR1:')) {
    return {
      valid: false,
      reason: 'Noto‘g‘ri QR format. Faqat Fitness Club OS jonli tokeni qabul qilinadi.',
    };
  }
  try {
    const decoded = atob(trimmed.slice(6));
    const parsed = JSON.parse(decoded) as Partial<QrTokenPayload>;
    if (
      parsed.v !== 1 ||
      !parsed.cid ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number' ||
      !parsed.nonce ||
      !parsed.sig
    ) {
      return { valid: false, reason: 'QR token tuzilmasi buzilgan.' };
    }
    const expectedSig = computeSignature(parsed.cid, parsed.iat, parsed.exp, parsed.nonce);
    if (parsed.sig !== expectedSig) {
      return { valid: false, reason: 'Imzo mos kelmadi — token soxtalashtirilgan yoki yaroqsiz.' };
    }
    if (Date.now() > parsed.exp) {
      return {
        valid: false,
        reason: 'QR token muddati tugagan. Mijozdan Mini App orqali kodni yangilashini so‘rang.',
      };
    }
    if (usedNonces.includes(parsed.nonce)) {
      return {
        valid: false,
        reason: 'Qayta ishlatish (replay) bloklandi: bu QR token allaqachon ishlatilgan.',
      };
    }
    return { valid: true, payload: parsed as QrTokenPayload };
  } catch {
    return { valid: false, reason: 'QR tokenni o‘qib bo‘lmadi.' };
  }
}
