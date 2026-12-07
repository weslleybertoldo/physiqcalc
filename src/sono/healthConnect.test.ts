import { beforeEach, describe, expect, it, vi } from "vitest";

const { disponivelMock, temPermissaoMock, isNativeMock, getPlatformMock } = vi.hoisted(() => ({
  disponivelMock: vi.fn(),
  temPermissaoMock: vi.fn(),
  isNativeMock: vi.fn(),
  getPlatformMock: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => isNativeMock(),
    getPlatform: () => getPlatformMock(),
  },
  registerPlugin: () => ({
    disponivel: (...args: unknown[]) => disponivelMock(...args),
    temPermissao: (...args: unknown[]) => temPermissaoMock(...args),
    pedirPermissao: vi.fn(),
    lerUltimosDias: vi.fn(),
    abrirConfiguracoes: vi.fn(),
  }),
}));

import { consultarEstadoHealthConnect, ehAndroidNativo } from "./healthConnect";

describe("healthConnect — detecção Android nativo e timeout de segurança", () => {
  beforeEach(() => {
    disponivelMock.mockReset();
    temPermissaoMock.mockReset();
    isNativeMock.mockReset();
    getPlatformMock.mockReset();
  });

  it("no navegador retorna suportado=false e não chama o plugin nativo", async () => {
    isNativeMock.mockReturnValue(false);
    getPlatformMock.mockReturnValue("web");

    expect(ehAndroidNativo()).toBe(false);
    const est = await consultarEstadoHealthConnect(50);
    expect(est).toEqual({
      suportado: false,
      disponivel: false,
      precisaInstalar: false,
      conectado: false,
      motivo: "somente_android",
    });
    expect(disponivelMock).not.toHaveBeenCalled();
  });

  it("no Android nativo desconectado retorna suportado=true, disponivel=true e conectado=false", async () => {
    isNativeMock.mockReturnValue(true);
    getPlatformMock.mockReturnValue("android");
    disponivelMock.mockResolvedValue({ disponivel: true, precisaInstalar: false });
    temPermissaoMock.mockResolvedValue({ concedida: false, sono: false, passos: false });

    const est = await consultarEstadoHealthConnect(50);
    expect(est).toEqual({
      suportado: true,
      disponivel: true,
      precisaInstalar: false,
      conectado: false,
    });
  });

  it("no Android nativo conectado retorna conectado=true", async () => {
    isNativeMock.mockReturnValue(true);
    getPlatformMock.mockReturnValue("android");
    disponivelMock.mockResolvedValue({ disponivel: true, precisaInstalar: false });
    temPermissaoMock.mockResolvedValue({ concedida: true, sono: true, passos: true });

    const est = await consultarEstadoHealthConnect(50);
    expect(est.suportado).toBe(true);
    expect(est.conectado).toBe(true);
  });

  it("se temPermissao travar no plugin nativo, timeout de segurança mantém suportado=true e disponivel=true (nunca cai pra navegador)", async () => {
    isNativeMock.mockReturnValue(true);
    getPlatformMock.mockReturnValue("android");
    disponivelMock.mockResolvedValue({ disponivel: true, precisaInstalar: false });
    temPermissaoMock.mockReturnValue(new Promise(() => {}));

    const est = await consultarEstadoHealthConnect(30);
    expect(est).toEqual({
      suportado: true,
      disponivel: true,
      precisaInstalar: false,
      conectado: false,
    });
  });
});
