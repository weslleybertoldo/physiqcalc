import { FRASE_BACKUPS, FRASE_SUPORTE, servicosDaVersao } from "@/publico/privacidade/textos";
import { slug } from "./markdown";
import { TITULO_ANEXO } from "./termos";
import { ROTA_ASSINATURA, ROTA_TERMOS, VENDEDOR } from "./versao";

/**
 * hml-11 (H-28, D6) — a Política de Privacidade, publicada na virada (29/10/2026, como estava; em todo build — src/publico/legal/versao.ts).
 * Base: o rascunho para o advogado (physiqcalc-scratch/hml/hml11/rascunhos/politica-de-privacidade.md, conferido no código do
 * 82064d3) com as decisões padrão da spec (P2: as séries saem também do banco; P4: o encarregado é o dono, pelo nome; P7: o e-mail
 * do suporte; P8: versão nova com aviso de 30 dias) e sem os marcadores do rascunho. A volta do advogado é copiada para cá.
 *
 * Um lugar só para o que a página de hoje e a /excluir-conta também dizem (src/publico/privacidade/textos.ts): a tabela de serviços
 * sai de `servicosDaVersao` (na versão da Google Play, sem o GitHub), os backups de `FRASE_BACKUPS` e o suporte de `FRASE_SUPORTE`.
 * O teste (textos.test.ts) confere o texto com o app.
 *
 * hml-12 (H-30, §1.3): o registro do aceite guarda também o responsável (nome, vínculo, como consentiu) e a origem (site, app ou
 * Google Play); a prova do aceite fica até 5 anos depois da exclusão (P3); o aviso de versão nova é por e-mail, e no app ela aparece
 * para o aceite no próximo acesso (P2).
 */

/** Onde fica cada serviço da seção 7 (o que ele recebe é o texto de SERVICOS_TERCEIROS). Serviço novo lá → o teste pede o lugar aqui. */
export const ONDE_FICA_O_SERVICO: Readonly<Record<string, string>> = {
  supabase: "o banco principal em São Paulo, Brasil; o banco do treino nos Estados Unidos",
  powersync: "Estados Unidos",
  cloudflare: "rede mundial",
  vercel: "Estados Unidos",
  google: "Estados Unidos",
  "google-play": "Estados Unidos",
  resend: "Estados Unidos",
  "mercado-pago": "Brasil",
  whatsapp: "o WhatsApp é de empresa estrangeira; a conexão do profissional fica num aparelho de quem opera o Physiq, no Brasil, e nunca no banco",
  telegram: "exterior",
  github: "Estados Unidos",
};

/** "- a;\n- b;\n- c." — a lista do Markdown com o ";" entre os itens e o "." no último. */
function listaMd(itens: string[], recuo = ""): string {
  return itens.map((item, i) => `${recuo}- ${item}${i === itens.length - 1 ? "." : ";"}`).join("\n");
}

/** A Política de Privacidade da versão do build (`loja` = a da Google Play, sem o GitHub). */
export function politicaDePrivacidade(loja: boolean): string {
  const servicos = servicosDaVersao(loja);
  const tabelaDeServicos = servicos.map((s) => `| ${s.nome} | ${s.texto} | ${ONDE_FICA_O_SERVICO[s.id] ?? ""} |`).join("\n");
  const foraDoBrasil = [
    "o banco do treino, que guarda também as avaliações e as fotos de avaliação",
    "o PowerSync",
    "a Vercel",
    "o Google",
    "o Resend",
    "o Telegram",
    ...(servicos.some((s) => s.id === "github") ? ["o GitHub"] : []),
  ];
  const email = `[${VENDEDOR.email}](mailto:${VENDEDOR.email})`;

  return `
## 1. Quem somos e como falar conosco

O Physiq é um aplicativo de treino e alimentação. O aluno acompanha o treino, a dieta e a evolução pelo app. O profissional
(personal trainer, nutricionista ou uma equipe) prescreve e acompanha pelo site physiqcalc.com.br.

O Physiq é oferecido por **${VENDEDOR.nome}**, pessoa física, CPF ${VENDEDOR.cpf}, com endereço na ${VENDEDOR.endereco}, Brasil.
Neste texto, "Physiq" e "nós" são quem oferece o aplicativo.

- **Contato para qualquer assunto de dados pessoais:** ${email}. É também o canal para a Autoridade Nacional de Proteção de Dados
  (ANPD).
- **Encarregado pelo tratamento de dados pessoais (LGPD, art. 41):** ${VENDEDOR.nome}, pelo mesmo e-mail.

## 2. Quando o Physiq decide e quando quem decide é o seu profissional

- **Se você é atendido por um profissional** (entrou pelo código, pelo convite ou pelo link de cadastro dele), quem decide sobre os
  dados do seu atendimento é **o profissional**. Ele é o **controlador** desses dados e responde por eles. São:
  - avaliações, medidas e fotos de avaliação;
  - anamnese e prontuário;
  - plano alimentar e treino prescrito;
  - agenda, cobranças e recibos;
  - as respostas da pré-consulta;
  - o diário que você manda para ele.

  O Physiq é o **operador**: guarda e processa esses dados só para o app funcionar para ele e para você, seguindo o que o
  profissional faz no app (LGPD, art. 39). As regras entre o profissional e o Physiq estão no Anexo dos
  [Termos de Uso](${ROTA_TERMOS}#${slug(TITULO_ANEXO)}).
- **O Physiq é o controlador** de:
  - os dados da sua conta (login, nome, e-mail e foto do perfil);
  - tudo de quem treina **sem profissional** (o plano do app);
  - os pagamentos feitos **ao Physiq** (o plano do profissional e o plano do app);
  - os avisos que o app manda;
  - os dados técnicos de segurança.

## 3. Que dados tratamos e para quê

| Grupo | Dados | Para quê |
|---|---|---|
| Conta | nome, e-mail e foto (do Google, quando você entra com ele) ou e-mail e senha (a senha fica cifrada no serviço de login) | entrar no app e falar com você sobre a conta |
| Cadastro e perfil | telefone, CPF, data de nascimento, sexo, peso, altura, objetivo e o que você ou o seu profissional preencherem | identificar você no atendimento e calcular as metas (gasto de energia, % de gordura, macronutrientes) |
| Treino | exercícios, séries, cargas, repetições, tempos, distâncias, datas, comentários e a academia | montar e registrar o treino e mostrar a evolução |
| Avaliações | dobras, medidas, composição corporal e fotos de avaliação (frente, costas e laterais) | acompanhar a evolução com o profissional |
| Alimentação | plano alimentar, refeições marcadas, metas, as fotos e comentários do diário alimentar e, quando o nutricionista libera a dieta, o que você muda no seu dia: os alimentos que você põe e tira, as refeições extras e os alimentos e receitas que você cria | acompanhar a dieta com o nutricionista |
| Rotinas e lembretes | nome, dose, tipo (suplemento, remédio, hábito ou outro), horário, dias da semana, quem criou, o que você marcou como feito e o histórico de mudanças, inclusive das rotinas apagadas | lembrar você no horário e mostrar as rotinas a você e aos seus profissionais |
| Sono e passos | horas dormidas por noite, qualidade do sono, quantidade de passos do dia e o nome do aplicativo ou relógio de origem (registrados por você ou lidos do Google Health Connect no Android quando você autoriza) | acompanhar a sua recuperação na evolução e nos relatórios do app |
| Prontuário e pré-consulta | anamnese, antropometria, exames, gestação, as anotações clínicas do nutricionista e as respostas da pré-consulta | o atendimento do nutricionista |
| Agenda e pagamentos ao profissional | consultas, mensalidades, cobranças, comprovantes de Pix e recibos | o profissional organizar o atendimento e receber |
| Pagamentos ao Physiq | plano, valor, situação, vencimento e o identificador do pagamento no Mercado Pago ou do pedido na Google Play (o número do cartão não passa pelo Physiq) | cobrar o plano do profissional e o plano do app |
| Profissional | registro no conselho (CRN, CREF), WhatsApp, endereço, carimbo, chave Pix de recebimento e, quando ele liga as mensagens automáticas, a conexão do WhatsApp dele | o perfil profissional, os recibos e os avisos aos alunos |
| Aceite e consentimentos | data, hora e versão aceita dos Termos e desta política; o consentimento do dado de saúde; e, para quem tem 16 ou 17 anos, o consentimento do responsável (nome, vínculo e como consentiu, registrados pelo profissional); e de onde veio cada aceite (site, app ou Google Play) | provar o aceite e o consentimento |
| Técnicos | identificador do usuário, datas, o código do aparelho para as notificações, um código feito a partir do endereço IP (não o IP) para limitar tentativas, e os avisos de erro (seção 13) | segurança, notificações e correção de erros |
| Entrada no celular novo | só no app Android: a parte pública da chave de entrada (seção 12), ligada à sua conta (sozinha, ela não serve para entrar); o código da chave; a marca e o modelo do celular; as versões do Android e do app; se o app veio da Google Play ou do site; se a chave foi criada com o backup do Google ou só no celular; o acesso (a sessão de login) em que ela foi criada; as datas de criação e do último uso e quantas vezes ela entrou; os dados técnicos que o Android devolve com ela; os códigos de uso único de cada criação e de cada entrada; e, se ela for desligada, quando e por quê. A parte privada da chave não vem para o Physiq | entrar sozinho na sua conta no celular novo, com segurança, e saber como cada chave foi criada, usada e desligada, para corrigir erros |

Não usamos os seus dados para publicidade e não vendemos dados. Não há rastreadores de terceiros no site nem no app (como Google
Analytics ou Facebook Pixel).

**Os dados da conta são necessários para usar o Physiq:** sem nome e e-mail não dá para criar a conta. Os outros dados são
preenchidos por você ou pelo seu profissional, conforme o uso. Os técnicos e os da entrada no celular novo, o Physiq registra sozinho.

## 4. Dados de saúde

Estes são **dados pessoais sensíveis** (LGPD, art. 5º, II, e art. 11):
- peso, medidas, dobras e composição corporal;
- fotos de avaliação;
- anamnese, prontuário, exames e gestação;
- a alimentação e o diário, inclusive o que você muda na dieta do seu dia;
- as rotinas, como remédios e suplementos, e o que você marcou como feito;
- o sono e os passos registrados por você ou importados do Google Health Connect no Android;
- as respostas de saúde da pré-consulta.

Quando você autoriza a conexão com o **Google Health Connect** no Android, o Physiq lê apenas as permissões que você conceder (sono e passos) para mostrar seu histórico de recuperação no app. O uso e a transferência de informações recebidas do Health Connect seguem a Política de Permissões do Google Play, incluindo os requisitos de Uso Limitado: esses dados não são vendidos, não são usados para publicidade nem compartilhados com terceiros fora dos operadores técnicos essenciais da seção 7. Você pode revogar a permissão a qualquer momento nas configurações do Google Health Connect ou apagar seus registros dentro do app.

Eles servem só ao seu acompanhamento e às funções do app que você usa. Nunca são usados para publicidade, nem compartilhados para
obter vantagem econômica (art. 11, § 4º).

- **Com profissional:** a base é a tutela da saúde, em procedimento feito por profissional de saúde (art. 11, II, "f"). Quem
  decide é o profissional (seção 2).
- **Sem profissional (o plano do app) e na pré-consulta pelo link:** antes de enviar, a tela pede o seu **consentimento
  específico e em destaque** (art. 11, I). Você pode retirar o consentimento quando quiser, pelo e-mail da seção 1. O que já foi
  feito antes continua válido (art. 8º, § 5º). Sem esse consentimento, o app não guarda os seus dados de saúde no plano sem
  profissional, e a pré-consulta não é enviada.
- **Physiq IA (opcional):** quando você ativa a Physiq IA ou gera a Avaliação Mensal no app, enviamos ao modelo de inteligência artificial apenas um resumo numérico anonimizado (calorias, macros, treinos, cargas, peso e horas de sono), sem seu nome, e-mail, CPF ou telefone. O uso é opcional e exige sua confirmação antes do primeiro envio.

## 5. Base legal de cada uso (LGPD, arts. 7º e 11)

| Uso | Base legal |
|---|---|
| Conta, login, perfil e as funções do app | execução do contrato, que são os Termos de Uso (art. 7º, V) |
| Entrada no celular novo, no app Android | legítimo interesse, num serviço que beneficia você: voltar à sua conta no celular novo sem entrar de novo, com segurança, e corrigir os erros dessa entrada (art. 7º, IX, e art. 10, II) |
| Dado de saúde no atendimento pelo profissional | tutela da saúde, em procedimento feito por profissional de saúde (art. 11, II, "f"). Decide o profissional |
| Dado de saúde de quem treina sem profissional, e as respostas da pré-consulta | consentimento específico e em destaque (art. 11, I) |
| Cadastro pelo link do profissional | procedimentos preliminares do contrato com o profissional (art. 7º, V). Decide o profissional |
| Pagamentos ao Physiq | execução do contrato (art. 7º, V) e cumprimento de obrigação legal, nos registros fiscais e de pagamento (art. 7º, II) |
| Avisos (notificações, e-mails e lembretes) | execução do contrato (art. 7º, V). As mensagens automáticas de WhatsApp são do profissional, que decide e responde por elas |
| Captcha, limite de tentativas, registros de segurança e avisos de erro | legítimo interesse em proteger o app e as contas (art. 7º, IX). Esses registros não levam dado de saúde |
| Cópias de segurança | a mesma base do dado copiado, e o dever de segurança (art. 46) |
| Guardar o que a lei manda depois da exclusão (prontuário) | cumprimento de obrigação legal (art. 7º, II, e art. 11, II, "a") |
| Guardar o necessário para a defesa em processo | exercício regular de direitos (art. 7º, VI, e art. 11, II, "d") |
| Registro do aceite e dos consentimentos | exercício regular de direitos (art. 7º, VI) |

## 6. Quem vê os seus dados

- Você vê os seus dados.
- O seu personal vê o treino e as avaliações. O seu nutricionista vê a alimentação e o prontuário. As anotações clínicas ficam só
  com o nutricionista.
- Os seus profissionais veem as rotinas que você cria e as que foram criadas na conta deles, inclusive as apagadas, o que você
  marcou como feito e o histórico de mudanças. A página das rotinas avisa isso.
- O seu nutricionista vê o que você muda na dieta do seu dia. O seu personal também vê esse dia a dia, só para ler.
- O dono da conta do profissional vê os alunos da conta. O membro da equipe vê os alunos de que é responsável.
- **Suporte do Physiq:** ${FRASE_SUPORTE} Quem tem esse acesso guarda sigilo sobre os dados.

## 7. Com quem compartilhamos

Só com os serviços que fazem o Physiq funcionar (operadores), e só com o necessário. A conexão é sempre criptografada (HTTPS). O
banco principal (conta, alimentação, agenda e pagamentos) fica em São Paulo, Brasil, e o banco do treino (treino e avaliações),
nos Estados Unidos (região us-east-1).

| Serviço | O que recebe | Onde |
|---|---|---|
${tabelaDeServicos}

- **Quem instala pela Google Play:** a instalação e as atualizações seguem a política de privacidade do Google. O login com o
  Google, o WhatsApp e o Mercado Pago também seguem as políticas deles.
- **Backup do Google:** no app Android (do site ou da Google Play), a cópia da chave de entrada no celular novo que fica no backup da
  sua conta Google segue a política de privacidade do Google.
- **Autoridades:** só entregamos dados a uma autoridade quando a lei ou uma ordem judicial obrigar (Marco Civil da Internet,
  art. 10). Se forem dados que um profissional controla, avisamos o profissional antes, quando a lei permitir.
- **Troca de quem oferece o Physiq:** os dados passam para quem assumir o serviço, que segue esta política, se o Physiq:
  - passar a ser oferecido por uma empresa (por exemplo, se quem oferece abrir um CNPJ); ou
  - for vendido.

  Avisamos antes.

## 8. Dados fora do Brasil

Ficam fora do Brasil, principalmente nos Estados Unidos:
${listaMd(foraDoBrasil)}

A transferência segue o art. 33 da LGPD e as garantias de proteção de dados que esses serviços oferecem.

## 9. Por quanto tempo guardamos

| O quê | Por quanto tempo |
|---|---|
| Dados da conta e do app | enquanto a conta existir, inclusive com o plano vencido: o bloqueio por falta de pagamento não apaga nada |
| Séries de treino | as com mais de 12 meses são apagadas automaticamente, do aparelho e do banco |
| O que o profissional exclui (respostas da pré-consulta, anamneses, antropometrias e planos alimentares) | 30 dias na lixeira; depois, apagado de vez |
| Aluno removido pelo profissional | o cadastro e o histórico ficam guardados com o profissional; a lixeira não apaga |
| Quando você exclui a conta | o login e os seus dados próprios saem na hora, salvo os prazos desta tabela (como o da chave de entrada no celular novo) e o que diz a seção 10; o que o profissional registrou no atendimento fica com ele |
| Prontuário do nutricionista | 20 anos a partir do último registro (Res. CFN nº 594/2017 e Lei nº 13.787/2018) |
| Contagem de tentativas | um código feito a partir do IP (não o IP): 1 dia nas páginas sem login e 2 dias no login com senha. Depois de muitas senhas erradas, o login por senha fica bloqueado, primeiro por um tempo e depois até ser destravado (uma senha nova criada pelo profissional ou pelo suporte, ou entrar com o Google); entrar com o Google ou com a chave de entrada no celular novo continua funcionando |
| Chave de entrada no celular novo | vale no máximo 13 meses depois de criada; quando você abre o app depois de 6 meses, ele troca a chave, e a de antes é desligada. Ela é desligada antes disso quando você sai da conta (com internet), quando a senha é trocada ou quando a conta é excluída. Desligada, ela não entra mais, e o registro dela é apagado cerca de 90 dias depois (na exclusão da conta de quem é só aluno, na hora). Os códigos de uso único de cada criação e de cada entrada ficam até cerca de 2 horas, para conferir a chave e limitar as tentativas |
| Avisos de erro | 30 dias |
| Registros dos serviços (login e servidor) | poucos dias, conforme cada serviço |
| Cópias de segurança do banco | ${FRASE_BACKUPS} |
| Pagamentos ao Physiq | 5 anos, pelos registros fiscais e de pagamento |
| Aceite e consentimentos | enquanto a conta existir e até 5 anos depois de excluída, só para provar o aceite, sem uso para outro fim |

No fim de cada prazo, os dados são apagados. Fica só o que a lei mandar guardar ou o que for preciso para a defesa em processo
(LGPD, art. 16).

## 10. Seus direitos (LGPD, art. 18)

Você pode pedir, a qualquer momento e sem custo:

- **confirmação** de que tratamos os seus dados, e **acesso** a eles;
- **correção** de dados incompletos, errados ou desatualizados. Quase tudo dá para corrigir no próprio app, ou pedir ao seu
  profissional;
- **anonimização, bloqueio ou eliminação** de dados desnecessários, excessivos ou tratados em desacordo com a LGPD;
- **portabilidade:** no app, Perfil › Exportar meus dados baixa os seus dados num arquivo;
- **exclusão:** pelo app ou pela página [Excluir conta](/excluir-conta). Antes de confirmar, o app mostra o que vai acontecer;
  - **aluno** (Perfil › Excluir minha conta):
    - saem o seu login e os seus dados de treino, o diário, as refeições e metas marcadas, as rotinas (inclusive as criadas pelos
      seus profissionais, com o que você marcou e o histórico), os alimentos e receitas que você criou, o que você mudou na dieta do
      seu dia, a foto do perfil, os avisos, a cópia do treino guardada no aparelho e os lembretes das rotinas agendados nele;
    - no app Android, a chave de entrada no celular novo deixa de entrar na hora; o app pede ao Android que apague a cópia do celular
      e do backup: no celular em que você exclui, na hora; em cada outro celular com o app, quando ele abrir de novo com internet e
      notar que a conta saiu (até lá, a cópia fica, mas não entra mais);
    - no banco do treino fica só um registro técnico, sem e-mail, sem senha e sem sessão, para o histórico do profissional não
      perder a referência;
    - o que o profissional registrou no seu atendimento fica com ele, desligado do seu login;
  - **profissional** (Configurações › Excluir minha conta):
    - antes, ele baixa os prontuários;
    - o login é desativado e fica sem e-mail;
    - a conta é encerrada, a equipe perde o acesso e a cobrança automática do plano é cancelada;
    - o histórico de cada aluno fica guardado com ele;
    - a chave de entrada no celular novo deixa de entrar na hora, o app pede ao Android que apague a cópia do celular e do backup
      (como no caso do aluno), e o registro dela sai do servidor cerca de 90 dias depois, como o de toda chave desligada;
  - **nos dois casos:** o registro dos seus aceites e consentimentos fica guardado por 5 anos, só para provar o aceite;
- **informação** sobre com quem compartilhamos os seus dados (seção 7);
- **informação** sobre a possibilidade de não dar o consentimento e o que acontece se você não der, e **revogação** do
  consentimento (seção 4);
- **oposição** a um tratamento que não cumpra a LGPD;
- **revisão** de decisão tomada só de forma automática que afete os seus interesses. Os cálculos do app (metas, % de gordura) são
  estimativas para você e o seu profissional, e não decidem nada sozinhos.

**Como pedir:** no próprio app, quando der, ou pelo e-mail da seção 1. Podemos pedir que você confirme que é você. A resposta
completa sai em até **15 dias** (art. 19, II).

Se o dado é do seu atendimento, fale primeiro com o seu profissional (ele é o controlador, seção 2). Se o pedido chegar a nós,
nós o ajudamos a atender. Você também pode reclamar à ANPD (gov.br/anpd).

## 11. Menores de idade

- O Physiq é para quem tem **16 anos ou mais**.
- **De 16 a 17 anos:** só como aluno de um profissional, com o consentimento de um dos pais ou do responsável legal, registrado
  no cadastro pelo profissional. O profissional confere a idade e guarda esse consentimento (Anexo dos Termos de Uso).
- **Treinar sem profissional (o plano do app) e ser profissional:** só para maiores de 18 anos ou emancipados (Código Civil,
  art. 5º).
- O tratamento é sempre feito no melhor interesse do adolescente (LGPD, art. 14, e Enunciado CD/ANPD nº 1/2023).
- Se soubermos de uma conta de menor de 16 anos, ou de 16 ou 17 anos sem o consentimento, ela é suspensa e os dados são
  apagados, salvo o que a lei mandar guardar.

## 12. Cookies e armazenamento no aparelho

Usamos só o necessário:
- a sessão do login, guardada no navegador ou no app, para manter você conectado;
- a cópia do treino no aparelho, para funcionar sem internet;
- os lembretes das suas rotinas, agendados no aparelho pelo app Android; saem quando você sai da conta;
- no app Android, a chave de entrada no celular novo, que o app cria sozinho quando você entra ou abre o app já conectado e que o
  Android guarda (seção 7), e algumas marcas do app (o código da chave e o da sessão, o identificador da conta, datas e se já tentou
  entrar) para controlar essa entrada; quando você sai da conta no app, ele pede ao Android que apague a chave do celular e do
  backup, e cria outra quando você entra de novo; o app não tem opção para desligar essa chave;
- as preferências (como o tema) e os avisos que você já fechou.

Não usamos cookies de publicidade nem de análise. O captcha da Cloudflare e o formulário de pagamento do Mercado Pago podem usar
recursos próprios do navegador.

## 13. Segurança

- Cada pessoa só vê o que pode ver: há regras de acesso no banco, linha por linha.
- A conexão é sempre cifrada (HTTPS).
- As chaves secretas do Physiq nunca vão para o app nem para o site (a chave de entrada no celular novo é outra: seção 12).
- Os comprovantes e as fotos ficam num armazenamento privado e são abertos por links que valem pouco tempo.
- O login tem captcha e limite de tentativas.
- O acesso administrativo existe só pelo site.
- Os registros das funções do servidor servem só para a segurança e para corrigir erros: levam códigos técnicos, como o
  identificador da conta ou o começo do código da chave de entrada, e o texto técnico do erro. Os avisos de erro levam o texto
  técnico do erro sem o e-mail, o telefone, o CPF e o IP que o sistema reconhece pelo formato, e nunca o identificador da
  conta. O Supabase também tem registros próprios de cada entrada e de cada pedido.
- As notificações não mostram nome nem valor. Os lembretes das rotinas mostram o nome da rotina e a dose; o de remédio mostra só
  a hora, e o nome do remédio aparece ao abrir o app.
- Há uma cópia de segurança diária, cifrada.

Nenhum sistema é infalível.

## 14. Incidentes de segurança

Pode acontecer um incidente de segurança que cause risco ou dano relevante. Nesse caso:

- **Nos dados em que o Physiq é o controlador** (seção 2): avisamos a ANPD e as pessoas afetadas em até 3 dias úteis (LGPD,
  art. 48, e Resolução CD/ANPD nº 15/2024).
- **Nos dados do atendimento** (o profissional é o controlador): avisamos o profissional em até **48 horas** depois de saber. Ele
  avisa a ANPD e os alunos dele no prazo, e nós o ajudamos com as informações que tivermos.

O aviso diz:
- o que aconteceu;
- que dados e quantas pessoas podem ter sido afetadas;
- as medidas de segurança que protegiam esses dados;
- os riscos;
- o que já foi feito;
- o contato.

## 15. Mudanças nesta política

Quando esta política mudar de forma relevante, sai uma **versão nova**, com a data no topo desta página. Avisamos por e-mail com
**30 dias** de antecedência. No app, a versão nova aparece para o aceite no próximo acesso depois da data: quem já usa o Physiq
aceita a versão nova nesse acesso.

Quem não concordar pode excluir a conta. O profissional pode cancelar o plano sem multa
([Termos de assinatura](${ROTA_ASSINATURA})).
`;
}
