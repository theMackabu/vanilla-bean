export function GET() {
  return { ok: true, at: new Date().toISOString() };
}
