import { NextRequest } from 'next/server';
import { requestNest } from '@/lib/auth-proxy';
import { nestErrorResponse, requireBffSession, successJsonResponse } from '@/lib/finance-bff';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const session = requireBffSession(request); if (!session.ok) return session.response;
  const upstream = await requestNest('/finance/cnpj-audit', { method: 'GET', headers: { Authorization: `Bearer ${session.accessToken}` } });
  if (!upstream.ok) return nestErrorResponse(upstream.payload, upstream.status);
  return successJsonResponse(upstream.payload);
}
