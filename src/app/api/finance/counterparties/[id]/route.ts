import { NextRequest } from 'next/server';
import { z } from 'zod';
import { financeCounterpartyDeletionSchema } from '@/features/finance/types';
import { isSameOriginMutation, requestNest } from '@/lib/auth-proxy';
import { badOriginResponse, invalidUpstreamResponse, nestErrorResponse, requireBffSession, successJsonResponse } from '@/lib/finance-bff';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };
const counterpartyIdSchema = z.string().uuid();

async function readCounterpartyId(context: RouteContext): Promise<string | null> {
  const { id } = await context.params;
  return counterpartyIdSchema.safeParse(id).success ? id : null;
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isSameOriginMutation(request)) return badOriginResponse();
  const session = requireBffSession(request);
  if (!session.ok) return session.response;

  const id = await readCounterpartyId(context);
  if (!id) return nestErrorResponse({ message: 'Identificador de cliente ou fornecedor inválido.' }, 400);

  const upstream = await requestNest(`/finance/counterparties/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.accessToken}` }
  });
  if (!upstream.ok) return nestErrorResponse(upstream.payload, upstream.status);

  const result = financeCounterpartyDeletionSchema.safeParse(upstream.payload);
  if (!result.success) return invalidUpstreamResponse();
  return successJsonResponse(result.data, upstream.status);
}
