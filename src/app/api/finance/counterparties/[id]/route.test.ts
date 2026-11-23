import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE } from './route';

const id = 'f47ac10b-58cc-11cf-a447-001122334456';
const context = { params: Promise.resolve({ id }) };

function request(options: { cookie?: string; origin?: string } = {}) {
  const headers = new Headers({ host: 'localhost:3000', 'sec-fetch-site': 'same-origin' });
  if (options.cookie) headers.set('cookie', options.cookie);
  if (options.origin) headers.set('origin', options.origin);
  return new NextRequest(`http://localhost:3000/api/finance/counterparties/${id}`, { method: 'DELETE', headers });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('finance counterparty item BFF', () => {
  it('encaminha a exclusão e valida a resposta de sucesso', async () => {
    vi.stubEnv('AUTH_API_BASE_URL', 'https://nest.example/api/v1');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ deleted: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await DELETE(request({ cookie: 'gft_access_token=session-token', origin: 'http://localhost:3000' }), context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ deleted: true });
    expect(fetchMock).toHaveBeenCalledWith(`https://nest.example/api/v1/finance/counterparties/${id}`, expect.objectContaining({ method: 'DELETE' }));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer session-token');
  });

  it('preserva o status 409 e a mensagem de vínculo do backend', async () => {
    vi.stubEnv('AUTH_API_BASE_URL', 'https://nest.example/api/v1');
    const payload = { message: 'Não é possível excluir este cadastro porque há lançamentos ou recorrências vinculados.' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 409 })));

    const response = await DELETE(request({ cookie: 'gft_access_token=session-token', origin: 'http://localhost:3000' }), context);

    expect(response.status).toBe(409);
    const responsePayload = await response.json() as { message: string; correlationId: string };
    expect(responsePayload.message).toContain(payload.message);
    expect(responsePayload.correlationId).toEqual(expect.any(String));
  });

  it('rejeita origem cruzada, sessão ausente e identificador inválido', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const crossOrigin = await DELETE(request({ cookie: 'gft_access_token=session-token', origin: 'https://attacker.example' }), context);
    const withoutSession = await DELETE(request({ origin: 'http://localhost:3000' }), context);
    const invalid = await DELETE(request({ cookie: 'gft_access_token=session-token', origin: 'http://localhost:3000' }), { params: Promise.resolve({ id: 'bad' }) });

    expect(crossOrigin.status).toBe(403);
    expect(withoutSession.status).toBe(401);
    expect(invalid.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
