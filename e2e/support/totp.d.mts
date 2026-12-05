export function base32Decode(input: string): Buffer;
export function base32Encode(buf: Buffer): string;
export function totp(secret: string, at?: number, step?: number): string;
export function verifyTotp(secret: string, code: string, at?: number): boolean;
