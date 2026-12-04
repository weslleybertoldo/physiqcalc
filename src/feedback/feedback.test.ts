import { describe, expect, it } from "vitest";
import {
  EMAIL_DESTINO_FEEDBACK,
  assuntoEmailFeedback,
  caminhoFotoFeedback,
  caminhoFotoFeedbackValido,
  destinoEmailFeedback,
  extensaoFotoFeedback,
  htmlEmailFeedback,
  textoEmailFeedback,
  validarEntradaFeedback,
} from "../../supabase-principal/functions/_shared/feedback-regras";

describe("feedback-regras (Bloco 2)", () => {
  it("valida extensão de imagens aceitas e rejeita arquivos não imagem", () => {
    expect(extensaoFotoFeedback("image/png")).toBe("png");
    expect(extensaoFotoFeedback("image/jpeg")).toBe("jpg");
    expect(extensaoFotoFeedback("image/webp; charset=binary")).toBe("webp");
    expect(extensaoFotoFeedback("application/pdf")).toBeNull();
    expect(extensaoFotoFeedback("text/html")).toBeNull();
  });

  it("aceita apenas foto_path no prefixo do próprio usuário e schema", () => {
    const p = caminhoFotoFeedback("public", "u-123", "abc-456", "png");
    expect(p).toBe("public/u-123/abc-456.png");
    expect(caminhoFotoFeedbackValido("public", "u-123", p)).toBe(true);
    expect(caminhoFotoFeedbackValido("public", "u-999", p)).toBe(false);
    expect(caminhoFotoFeedbackValido("staging", "u-123", p)).toBe(false);
    expect(caminhoFotoFeedbackValido("public", "u-123", "public/u-123/../outro.png")).toBe(false);
    expect(caminhoFotoFeedbackValido("public", "u-123", null)).toBe(true);
  });

  it("valida tipo, tamanho de mensagem e caminho de foto", () => {
    expect(validarEntradaFeedback({ tipo: "invalido", mensagem: "teste" }, "public", "u1")).toEqual({
      ok: false,
      erro: "tipo_invalido",
    });
    expect(validarEntradaFeedback({ tipo: "erro", mensagem: "oi" }, "public", "u1")).toEqual({
      ok: false,
      erro: "mensagem_curta",
    });
    expect(
      validarEntradaFeedback(
        { tipo: "erro", mensagem: "Botão travou", foto_path: "public/outro/1.png" },
        "public",
        "u1",
      ),
    ).toEqual({ ok: false, erro: "foto_invalida" });

    const ok = validarEntradaFeedback(
      {
        tipo: "melhoria",
        mensagem: "  Seria ótimo filtrar por músculo  ",
        tela: "/perfil",
        versao_app: "3.155",
        plataforma: "android",
        foto_path: "public/u1/foto-1.jpg",
      },
      "public",
      "u1",
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.dados.mensagem).toBe("Seria ótimo filtrar por músculo");
      expect(ok.dados.foto_path).toBe("public/u1/foto-1.jpg");
    }
  });

  it("direciona staging e contas de teste para caixa de teste e produção real para bertoldo.code@gmail.com", () => {
    expect(destinoEmailFeedback("staging", "aluno@gmail.com")).toEqual({ para: "delivered@resend.dev", teste: true });
    expect(destinoEmailFeedback("public", "aluno.teste.claude@physiqcalc.com.br")).toEqual({
      para: "delivered@resend.dev",
      teste: true,
    });
    expect(destinoEmailFeedback("public", "maria@gmail.com")).toEqual({
      para: EMAIL_DESTINO_FEEDBACK,
      teste: false,
    });
  });

  it("monta assunto, HTML e texto do e-mail com link da foto quando existir", () => {
    const dados = {
      schema: "public" as const,
      siteUrl: "https://physiqcalc.com.br",
      tipo: "erro" as const,
      mensagem: "Cronômetro travou <script>alert(1)</script>",
      nomeUsuario: "Ana Silva",
      emailUsuario: "ana@gmail.com",
      tela: "/treino",
      versaoApp: "3.155",
      plataforma: "android",
      fotoUrl: "https://api-principal.physiqcalc.com.br/storage/v1/object/sign/feedbacks/a.png",
      paraTeste: null,
    };
    expect(assuntoEmailFeedback(dados)).toContain("Erro / Bug");
    expect(assuntoEmailFeedback(dados)).toContain("Ana Silva");
    const html = htmlEmailFeedback(dados);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("/master/feedbacks");
    expect(html).toContain("Ver foto anexada");
    const texto = textoEmailFeedback(dados);
    expect(texto).toContain("Foto anexada");
    expect(texto).toContain("/master/feedbacks");
  });
});
