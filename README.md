# Salão de Festa — app instalável (PWA)

App de aluguel de salão de festa para mostrar/vender a donos de salão:
calendário de reservas, sinal, restante, alertas de cobrança, textos prontos
para WhatsApp e **visão do cliente com as datas livres/ocupadas**.

É um PWA (app web instalável): instala com ícone na tela inicial do Android e
do iPhone, abre como app e funciona offline. **Não é aplicativo de loja**
(Play Store/App Store) — a instalação é pelo navegador, pelo link.

## Dois modos na abertura

- **📅 Ver datas disponíveis (cliente):** calendário somente leitura, só
  Livre/Ocupado por dia. Sem nome de cliente, sem valores, sem sinal.
  Dia livre tem botão para pedir a data no WhatsApp do salão.
- **🔐 Área do dono:** gestão completa (reservas, pagamentos, alertas),
  protegida por PIN opcional de 4 dígitos.

## Link de datas para o cliente

Na área do dono, em **Compartilhar datas disponíveis**:

1. Preencha nome e WhatsApp do salão e salve.
2. Toque em **Gerar link atualizado** e envie por WhatsApp (ou copie o link).

O link carrega **só as datas ocupadas** (e nome/WhatsApp do salão) codificadas
no endereço — nenhum nome de cliente, valor ou observação. Quem abre o link
cai direto na visão do cliente.

> ⚠️ O link é uma foto do momento em que foi gerado. Fechou reserva nova?
> Gere e compartilhe um link atualizado. Não há sincronização automática,
> porque os dados ficam só no aparelho do dono (sem servidor).

## Como instalar

Pré-requisito: o app precisa estar publicado num endereço **HTTPS**
(ver "Como publicar"). Com o link aberto no celular:

- **Android (Chrome):** menu ⋮ → **Instalar app** (ou "Adicionar à tela
  inicial"). Também há o botão "Instalar app" dentro da área do dono.
- **iPhone (Safari):** **Compartilhar** → **Adicionar à Tela de Início**.

Depois de instalado, abre pelo ícone e funciona sem internet.

## Privacidade e segurança (sem promessa falsa)

- Os dados ficam **só no aparelho do dono** (`localStorage` do navegador).
  Sem servidor, sem conta, sem terceiros.
- O link do cliente leva só datas ocupadas + nome/WhatsApp do salão.
- O PIN é uma **barreira no aparelho, não criptografia**: os dados não são
  criptografados e quem tiver o celular desbloqueado e conhecimento técnico
  pode acessá-los. Guardamos só o hash SHA-256 do PIN, nunca o PIN em si.
- **Backup:** em Privacidade → Exportar backup (arquivo JSON). Sem backup,
  trocar/perder o celular perde os dados. Importar restaura no aparelho novo.

## Demonstração

Abre com 5 reservas fictícias marcadas como **EXEMPLO** (datas relativas ao
mês atual). Botão "Apagar exemplos e começar do zero" limpa tudo; dá para
restaurar os exemplos depois, na seção Privacidade.

## Como publicar (quando o João aprovar)

Ainda **não publicado** — publicação pública precisa de aprovação separada.
Opções gratuitas com HTTPS, basta subir esta pasta inteira:

- **GitHub Pages:** repositório público com estes arquivos na raiz →
  Settings → Pages → Deploy from branch. Link final:
  `https://<usuario>.github.io/<repositorio>/`
- **Netlify / Cloudflare Pages:** arrastar a pasta no painel de deploy.

O código é público nesses serviços, mas **não contém nenhum dado de cliente
nem segredo** — os dados nascem e moram no aparelho de cada dono que instala.
Cada dono usa o mesmo link para instalar; as reservas de cada um ficam
separadas, no celular de cada um.

## Arquivos

- `index.html` — telas (cliente, dono, formulário, privacidade)
- `styles.css` — visual mobile-first
- `app.js` — lógica (reservas, pagamentos, link do cliente, PIN, backup)
- `manifest.webmanifest` — dados de instalação do PWA
- `sw.js` — cache offline do app
- `icons/` — ícones 192, 512, maskable e Apple touch
