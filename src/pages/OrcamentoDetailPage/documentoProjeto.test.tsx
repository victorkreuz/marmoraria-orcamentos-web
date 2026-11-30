// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext';
import { OrcamentoDetailPage } from './OrcamentoDetailPage';
import httpClient from '../../api/httpClient';
import type { Orcamento } from '../../types/api.types';

vi.mock('../../api/httpClient', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

function validToken(): string {
  const b64 = (o: object) => btoa(JSON.stringify(o));
  return `${b64({ alg: 'HS256' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
}

function orcamento(): Orcamento {
  return {
    id: 1,
    numero: '2026-0001',
    statusOrcamento: 'RASCUNHO',
    cliente: { id: 1, nome: 'Cliente Ficticio' },
    dataEmissao: '2026-01-10',
    validadeDias: 15,
    prazoExecucaoDias: 30,
    itemOrcamentoList: [],
    financeiro: { totalFinal: 1000 },
  } as unknown as Orcamento;
}

function renderDetalhe() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/orcamentos/1']}>
        <Routes><Route path="/orcamentos/:id" element={<OrcamentoDetailPage />} /></Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

// Marca os checkboxes indicados, clica em "Pré-visualizar" e devolve as opções enviadas à API.
async function previsualizarCom(marcar: string[]) {
  renderDetalhe();
  for (const label of marcar) {
    fireEvent.click(await screen.findByLabelText(label));
  }
  fireEvent.click(await screen.findByText('Pré-visualizar'));
  await waitFor(() => expect(httpClient.post).toHaveBeenCalled());
  const [url, body] = vi.mocked(httpClient.post).mock.calls[0] as [string, { opcoes: Record<string, boolean> }];
  expect(url).toBe('/orcamento/1/html');
  return body.opcoes;
}

describe('geração do documento: ocultar projeto (texto e imagens)', () => {
  beforeEach(() => {
    localStorage.setItem('jwtToken', validToken());
    vi.mocked(httpClient.get).mockImplementation(async (url: string) => ({
      data: url.startsWith('/orcamento/') ? orcamento() : [],
    }));
    vi.mocked(httpClient.post).mockResolvedValue({ data: '<html></html>' });
    window.open = vi.fn(() => null);
  });
  afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

  it('mostra um checkbox para o texto e outro para as imagens do projeto', async () => {
    renderDetalhe();
    expect(await screen.findByLabelText('Ocultar texto do projeto')).toBeTruthy();
    expect(screen.getByLabelText('Ocultar imagens do projeto')).toBeTruthy();
  });

  it('por padrão imprime texto e imagens', async () => {
    const opcoes = await previsualizarCom([]);
    expect(opcoes.imprimirProjeto).toBe(true);
    expect(opcoes.imprimirProjetoImagens).toBe(true);
  });

  it('ocultar só o texto mantém as imagens', async () => {
    const opcoes = await previsualizarCom(['Ocultar texto do projeto']);
    expect(opcoes.imprimirProjeto).toBe(false);
    expect(opcoes.imprimirProjetoImagens).toBe(true);
  });

  it('ocultar só as imagens mantém o texto', async () => {
    const opcoes = await previsualizarCom(['Ocultar imagens do projeto']);
    expect(opcoes.imprimirProjeto).toBe(true);
    expect(opcoes.imprimirProjetoImagens).toBe(false);
  });

  it('ocultar os dois tira texto e imagens', async () => {
    const opcoes = await previsualizarCom(['Ocultar texto do projeto', 'Ocultar imagens do projeto']);
    expect(opcoes.imprimirProjeto).toBe(false);
    expect(opcoes.imprimirProjetoImagens).toBe(false);
  });
});
