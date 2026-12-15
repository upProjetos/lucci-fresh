"use strict";

/**
 * Controla a navegação entre os 4 steps do checkout novo
 * (data-checkout-wizard / data-checkout-step). O form é um único
 * <form name="checkout"> do WooCommerce - os steps são só visibilidade;
 * nenhum dado é perdido ao trocar de step e a validação final continua
 * sendo a do WooCommerce no submit real.
 *
 * Só roda quando o checkout novo está ativo (a marcação
 * data-checkout-wizard só existe nesse layout - ver wizard.html.php).
 */
export default function checkoutSteps() {
  const form = document.querySelector("[data-checkout-wizard]");
  if (!form) return;

  // Sem JS, todos os steps ficam visíveis por padrão (ver _checkout-v2.scss)
  // para não travar o checkout - só escondemos por step quando o JS roda.
  form.classList.add("js-stepped");

  const TOTAL_STEPS = 4;

  function getStepSection(step) {
    return form.querySelector(`[data-checkout-step="${step}"]`);
  }

  function getCurrentStep() {
    const active = form.querySelector('[data-checkout-step].is-active');
    return active ? Number(active.dataset.checkoutStep) : 1;
  }

  // O WooCommerce NUNCA imprime o atributo HTML `required` nos campos -
  // só `aria-required="true"` (ver woocommerce_form_field() em
  // wc-template-functions.php: só seta aria-required, a obrigatoriedade
  // de verdade é validada no PHP, no submit). Sem isso, checkValidity()
  // considera QUALQUER campo vazio como válido, porque pro navegador ele
  // nunca foi marcado como obrigatório - o botão nunca ficaria desabilitado
  // de verdade. Sincroniza o `required` de verdade a partir do
  // aria-required já existente, assim a validação nativa (checkValidity/
  // reportValidity) passa a refletir a obrigatoriedade real do WooCommerce.
  // Chamado de novo a cada updateAllButtonsState() porque os fragmentos de
  // frete/pagamento são substituídos via AJAX com campos novos.
  function syncRequiredAttributes() {
    form.querySelectorAll('[aria-required="true"]:not([required])').forEach((field) => {
      field.required = true;
    });

    // Campos do cartão (e.Rede) vêm do plugin sem `required` nem aria-required
    // (a gateway só valida no PHP, no submit) - sem isso dava pra ir pra
    // Revisão com o cartão em branco. Só entram os campos de dado digitado
    // (os hidden do plugin ficam de fora).
    form
      .querySelectorAll(
        '.payment_box [name^="erede_api"]:not([type="hidden"]):not([required])'
      )
      .forEach((field) => {
        field.required = true;
      });
  }

  // Cada step só bloqueia o avanço com os campos que ele mesmo contém -
  // usa a validação nativa do HTML5 (o atributo `required` já vem do
  // WooCommerce/woocommerce_checkout_fields, não duplicamos regra nenhuma).
  //
  // getFirstInvalidField() é a versão "silenciosa" (sem reportValidity/
  // focus) - usada tanto pelo clique no botão (isStepValid, que aí sim
  // avisa o usuário) quanto pelo botão ficar desabilitado em tempo real
  // enquanto o cliente ainda está preenchendo (updateNextButtonState) -
  // chamar reportValidity() a cada tecla digitada seria bem irritante.
  function getFirstInvalidField(step) {
    const section = getStepSection(step);
    if (!section) return null;

    const fields = section.querySelectorAll("input, select, textarea");
    for (const field of fields) {
      if (field.offsetParent === null) continue; // campo escondido (ex: billing_state fixo)
      if (!field.checkValidity()) return field;
    }

    // O radio de método de entrega (step 2) e o de forma de pagamento
    // (step 3) não têm o atributo `required` no HTML (o WooCommerce só
    // valida isso no PHP, no submit) - sem essa checagem extra, dava pra
    // clicar em "Continuar para pagamento"/"Revisar pedido" sem escolher
    // nenhum método visível, com o pedido seguindo com o que estava
    // marcado por padrão. Loja não pode ter frete pré-selecionado (ver
    // extension/woocommerce.php - filtro woocommerce_shipping_chosen_method
    // já força nenhum método escolhido até o cliente clicar), então aqui
    // o step 2 só libera depois que o cliente realmente marcar um.
    if (step === 2) {
      const shippingRadios = section.querySelectorAll('input[name^="shipping_method"]');
      if (shippingRadios.length && !section.querySelector('input[name^="shipping_method"]:checked')) {
        return shippingRadios[0];
      }
    }

    if (step === 3) {
      const paymentRadios = section.querySelectorAll('input[name="payment_method"]');
      if (paymentRadios.length && !section.querySelector('input[name="payment_method"]:checked')) {
        return paymentRadios[0];
      }
    }

    return null;
  }

  function isStepValid(step) {
    const firstInvalid = getFirstInvalidField(step);

    if (firstInvalid) {
      firstInvalid.reportValidity();
      firstInvalid.focus();
      return false;
    }

    return true;
  }

  // Deixa o botão "Continuar"/"Revisar pedido" de cada step desabilitado
  // até todos os campos daquele step estarem preenchidos corretamente -
  // atualizado a cada input/change no form e a cada recálculo AJAX do
  // WooCommerce (evento "updated_checkout", disparado depois que o
  // fragmento de frete/pagamento termina de re-renderizar).
  function describeMissing(field) {
    if (!field) return "";
    if (field.type === "radio") {
      return field.name.startsWith("shipping_method")
        ? "Escolha um método de entrega para continuar."
        : "Escolha uma forma de pagamento para continuar.";
    }
    const label = field.id ? form.querySelector(`label[for="${CSS.escape(field.id)}"]`) : null;
    const name = (label?.textContent || field.getAttribute("aria-label") || field.placeholder || "")
      .replace(/\*|\(opcional\)/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return name ? `Falta preencher: ${name}.` : "Preencha os campos obrigatórios para continuar.";
  }

  // O botão desabilitado sozinho não diz ao cliente (principalmente no
  // celular, onde não há hover/tooltip) o que falta - o texto abaixo dele é
  // anunciado por leitores de tela (aria-live) e aponta o próximo campo.
  function updateNextButtonState(step) {
    const section = getStepSection(step);
    if (!section) return;

    const button = section.querySelector("[data-checkout-next], [data-checkout-place-order]");
    if (!button) return;

    const firstInvalid = getFirstInvalidField(step);
    button.disabled = Boolean(firstInvalid);

    if (!button.matches("[data-checkout-next]")) return;

    let hint = section.querySelector("[data-checkout-hint]");
    if (!hint) {
      hint = document.createElement("p");
      hint.className = "c-checkout-step__hint";
      hint.dataset.checkoutHint = "";
      hint.setAttribute("role", "status");
      hint.setAttribute("aria-live", "polite");
      hint.id = `checkout-hint-${step}`;
      button.insertAdjacentElement("afterend", hint);
      button.setAttribute("aria-describedby", hint.id);
    }
    hint.textContent = firstInvalid ? describeMissing(firstInvalid) : "";
  }

  function updateAllButtonsState() {
    syncRequiredAttributes();
    for (let step = 1; step <= TOTAL_STEPS; step += 1) {
      updateNextButtonState(step);
    }
  }

  // Crédito e débito do e.Rede (loja5_woo_novo_erede/_debito) são dois
  // gateways reais, mas aparecem como um único card com um <select> por
  // dentro (ver payment-method.php) - o <li> do débito continua no DOM,
  // só escondido via CSS, pra seu radio/payment_box seguirem funcionando
  // normalmente. O <select> em si vive DENTRO de cada .payment_box (abaixo
  // da grade de métodos, não dentro do <li>/card estreito) - e existe uma
  // cópia em CADA um dos dois payment_box (crédito e débito), porque o
  // WooCommerce troca qual .payment_box fica visível conforme o radio
  // marcado, e o cliente precisa continuar vendo o <select> pra poder
  // voltar de débito pra crédito - por isso as duas cópias são mantidas
  // sincronizadas aqui, agrupadas pelo par credit/debit.
  //
  // Escolher uma opção só simula um clique no radio real correspondente
  // (.click(), não .checked = true direto), porque o WooCommerce liga a
  // troca de forma de pagamento a um listener de CLICK (ver
  // paymentMethodCards.js) - só marcar o atributo sem disparar esse
  // evento deixa o WooCommerce "sem saber" da troca, e ele reverte
  // sozinho no próximo update_checkout.
  const cardTypeGroupSyncs = [];

  // O <li> do débito fica escondido (CSS), então quando ele é o radio
  // realmente marcado, o card "visível" (o de crédito) não tem mais
  // `> input:checked` nenhum - sem essa classe, nenhum card aparecia
  // destacado/com o radio preenchido na tela. Reavaliado toda vez que
  // QUALQUER método de pagamento muda (Pix, na entrega etc. também
  // desmarcam os dois radios do e.Rede, não só o select).
  function syncCardTypeActiveStates() {
    cardTypeGroupSyncs.forEach((sync) => sync());
  }

  // Dados do cartão digitados em Crédito ficam também em Débito (e vice-versa):
  // os dois gateways têm campos próprios (erede_api[...] / erede_api_debito[...]),
  // então espelhamos titular, número, validade e CVV entre eles. Os valores
  // ficam guardados em cardValues para sobreviver ao re-render do bloco de
  // pagamento (updated_checkout recria os campos vazios).
  const CARD_MIRROR_FIELDS = ["titular", "numero", "validade_mes", "validade_ano", "cvv"];
  const cardValues = {};

  function cardFieldsOf(field) {
    return [...form.querySelectorAll(`[name="erede_api[${field}]"], [name="erede_api_debito[${field}]"]`)];
  }

  function applyCardValues({ detectBrand = false } = {}) {
    CARD_MIRROR_FIELDS.forEach((field) => {
      const value = cardValues[field];
      if (value === undefined || value === "") return;
      cardFieldsOf(field).forEach((el) => {
        const next = el.maxLength > 0 ? value.slice(0, el.maxLength) : value;
        if (el.value !== next) el.value = next;
      });
    });

    if (detectBrand && cardValues.numero) {
      // Recarrega bandeira/parcelas do gateway que acabou de ficar ativo.
      window.detectar_bandeira_credito_erede?.(cardValues.numero);
      window.detectar_bandeira_debito_erede?.(cardValues.numero);
    }
  }

  function initCardFieldMirror() {
    const onEdit = (event) => {
      const el = event.target;
      const match = el.name && el.name.match(/^erede_api(?:_debito)?\[(\w+)\]$/);
      if (!match || !CARD_MIRROR_FIELDS.includes(match[1])) return;
      cardValues[match[1]] = el.value;
      cardFieldsOf(match[1]).forEach((other) => {
        if (other === el) return;
        other.value = other.maxLength > 0 ? el.value.slice(0, other.maxLength) : el.value;
      });
    };
    form.addEventListener("input", onEdit);
    form.addEventListener("change", (event) => {
      onEdit(event);
      // Guarda a parcela escolhida (texto): o updated_checkout recria o select.
      const el = event.target;
      if (el.name && /^erede_api(?:_debito)?\[parcela\]$/.test(el.name)) {
        const opt = el.options[el.selectedIndex];
        cardValues.parcelaText = opt && el.value ? opt.text : "";
      }
    });

    // Depois do re-render (ex.: recálculo ao ir para a revisão) o gateway
    // volta com o select de parcelas vazio e o pedido falhava com
    // "Selecione a parcela desejada!". Recarrega bandeira/parcelas e
    // reaplica a parcela escolhida.
    const restoreInstallment = () => {
      const wanted = cardValues.parcelaText;
      if (!wanted) return;
      let tries = 0;
      const timer = setInterval(() => {
        tries += 1;
        form.querySelectorAll('[name="erede_api[parcela]"], [name="erede_api_debito[parcela]"]').forEach((sel) => {
          if (!sel.options || sel.value) return;
          const match = [...sel.options].find((o) => o.value && o.text === wanted);
          if (match) {
            sel.value = match.value;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
        if (tries > 20) clearInterval(timer);
        else if (
          [...form.querySelectorAll('[name="erede_api[parcela]"], [name="erede_api_debito[parcela]"]')].some(
            (s) => s.offsetParent !== null && s.value
          )
        ) clearInterval(timer);
      }, 250);
    };

    if (window.jQuery) {
      window.jQuery(document.body).on("updated_checkout", () => {
        applyCardValues({ detectBrand: true });
        restoreInstallment();
      });
    }
  }

  function initCardTypeSelects() {
    const groups = new Map();
    form.querySelectorAll(".c-payment-method__card-type").forEach((select) => {
      const key = `${select.dataset.cardTypeCredit}|${select.dataset.cardTypeDebit}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(select);
    });

    cardTypeGroupSyncs.length = 0;

    groups.forEach((selects) => {
      const creditId = selects[0].dataset.cardTypeCredit;
      const debitId = selects[0].dataset.cardTypeDebit;
      const creditRadio = form.querySelector(`#payment_method_${creditId}`);
      const debitRadio = form.querySelector(`#payment_method_${debitId}`);
      const creditLi = creditRadio?.closest("li.wc_payment_method");
      if (!creditRadio || !debitRadio || !creditLi) return;

      // Card de crédito fica destacado sempre que QUALQUER um dos dois
      // radios reais (crédito OU débito) estiver marcado (ver
      // _checkout-v2.scss).
      function syncCardState() {
        creditLi.classList.toggle("c-payment-method--card-type-active", creditRadio.checked || debitRadio.checked);
      }
      cardTypeGroupSyncs.push(syncCardState);

      // O título do card (payment-method.php) fica fixo em "Crédito /
      // Débito" - não troca com a opção marcada no select.
      function syncGroup(value) {
        selects.forEach((select) => {
          select.value = value;
        });
        syncCardState();
      }

      syncGroup(debitRadio.checked ? debitId : creditId);

      selects.forEach((select) => {
        if (select.dataset.cardTypeBound) return;
        select.dataset.cardTypeBound = "true";

        select.addEventListener("change", () => {
          const radio = select.value === debitId ? debitRadio : creditRadio;
          if (!radio.checked) {
            radio.click();
          }
          syncGroup(select.value);
          applyCardValues({ detectBrand: true });
        });
      });
    });
  }

  // A barra de progresso (data-checkout-progress) fica FORA do <form> (ver
  // wizard.html.php - o partial é incluído antes do <form> abrir, pra não
  // interferir no POST). Por isso a busca é a partir de `document`, não de
  // `form`: um `form.querySelectorAll` aqui sempre retorna vazio, e é
  // exatamente por isso que a barra nunca atualizava o estágio atual.
  function goToStep(step, { scroll = true } = {}) {
    step = Math.min(Math.max(step, 1), TOTAL_STEPS);

    form.querySelectorAll("[data-checkout-step]").forEach((section) => {
      section.classList.toggle("is-active", Number(section.dataset.checkoutStep) === step);
    });

    document.querySelectorAll("[data-checkout-progress-item]").forEach((item) => {
      const itemStep = Number(item.dataset.checkoutProgressItem);
      const isDone = itemStep < step;
      item.classList.toggle("is-active", itemStep === step);
      item.classList.toggle("is-done", isDone);

      // Igual ao Figma: etapas concluídas mostram "✓" no lugar do número e
      // viram um link de volta pra elas (clicável); a atual e as futuras
      // mostram o número normal e não são clicáveis (dado ainda incompleto).
      const numberEl = item.querySelector("[data-checkout-progress-number]");
      if (numberEl) {
        numberEl.textContent = isDone ? "✓" : String(itemStep);
      }
      // <li> dentro de <ol> precisa manter o papel de listitem (role="presentation"
      // quebrava a lista para leitores de tela); só ficam focáveis as concluídas.
      item.removeAttribute("role");
      if (isDone) {
        item.tabIndex = 0;
        item.setAttribute("aria-label", `Voltar para a etapa ${itemStep}`);
      } else {
        item.removeAttribute("tabindex");
        item.removeAttribute("aria-label");
      }
    });

    document.querySelectorAll("[data-checkout-progress-item]").forEach((item) => {
      if (Number(item.dataset.checkoutProgressItem) === step) {
        item.setAttribute("aria-current", "step");
      } else {
        item.removeAttribute("aria-current");
      }
    });

    if (step === TOTAL_STEPS) {
      populateReview();
    }

    if (scroll) {
      const section = getStepSection(step);
      section?.scrollIntoView({ behavior: "smooth", block: "start" });

      // Leva o foco (e o leitor de tela) pro título da nova etapa, senão o
      // foco continua no botão que acabou de sumir da tela.
      const heading = section?.querySelector("h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    }
  }

  // ── Avisos de erro acessíveis ────────────────────────────────────────────
  // O WooCommerce imprime os erros de validação/pagamento em
  // .woocommerce-NoticeGroup-checkout, que o CSS do wizard esconde (o layout do
  // Figma não prevê esse bloco) - sem isso o cliente clicava em "Confirmar
  // pedido", nada aparecia na tela e ele tentava de novo, sem saber o motivo
  // (ex.: "CPF é inválido", cartão recusado, turno de entrega não escolhido).
  // Aqui os erros viram um painel próprio dentro do step de Revisão, com
  // role="alert" (leitores de tela anunciam na hora), foco nele e um botão
  // "Corrigir" que leva direto ao campo/etapa com problema.
  const errorPanel = form.querySelector("[data-checkout-errors]");
  const WHATSAPP_HELP = "https://wa.me/5511960752237";

  function extractErrorMessages(html) {
    const wrap = document.createElement("div");
    wrap.innerHTML = html || "";
    let items = [...wrap.querySelectorAll("li")];
    if (!items.length) {
      items = [...document.querySelectorAll(".woocommerce-NoticeGroup-checkout .woocommerce-error li")];
    }
    const messages = items.map((li) => ({
      text: li.textContent.replace(/\s+/g, " ").trim(),
      label: li.querySelector("strong")?.textContent?.trim() || "",
      fieldId: li.dataset.id || "",
    }));
    if (messages.length) return messages;
    const fallback = wrap.textContent.replace(/\s+/g, " ").trim();
    return [{ text: fallback || "Não foi possível finalizar o pedido. Tente novamente.", label: "", fieldId: "" }];
  }

  function findFieldForError(message) {
    if (message.fieldId) {
      const byId = form.querySelector(`[name="${message.fieldId}"], #${CSS.escape(message.fieldId)}`);
      if (byId) return byId;
    }
    if (!message.label) return null;
    const wanted = message.label.toLowerCase();
    for (const label of form.querySelectorAll("label[for]")) {
      const text = label.textContent.replace(/\*|\(opcional\)/gi, "").trim().toLowerCase();
      if (text && (text === wanted || wanted.includes(text) || text.includes(wanted))) {
        const field = form.querySelector(`#${CSS.escape(label.getAttribute("for"))}`);
        if (field) return field;
      }
    }
    return null;
  }

  function clearErrors() {
    if (!errorPanel) return;
    errorPanel.hidden = true;
    errorPanel.replaceChildren();
    form.querySelectorAll("[aria-invalid='true']").forEach((el) => el.removeAttribute("aria-invalid"));
  }

  function showErrors(messages) {
    if (!errorPanel) return;
    const list = (messages || []).map((m) => (typeof m === "string" ? { text: m, label: "", fieldId: "" } : m));

    const title = document.createElement("p");
    title.className = "c-checkout-errors__title";
    title.textContent = "Não foi possível finalizar o pedido";

    const ul = document.createElement("ul");
    ul.className = "c-checkout-errors__list";

    list.forEach((message) => {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = message.text;
      li.appendChild(span);

      let field = findFieldForError(message);
      // Erros do plugin Agendar Entregas não trazem label/id: leva o cliente
      // ao campo de data/horário (o input real do Flatpickr fica escondido).
      if (!field && /entrega|turno|hor[aá]rio/i.test(message.text) && /data|turno|vaga|hor[aá]rio/i.test(message.text)) {
        const dateInput = form.querySelector("#ae_data_entrega");
        field = dateInput ? dateInput._flatpickr?.altInput || dateInput : null;
      }
      if (field) {
        field.setAttribute("aria-invalid", "true");
        const fix = document.createElement("button");
        fix.type = "button";
        fix.className = "c-checkout-errors__fix";
        fix.textContent = "Corrigir";
        fix.addEventListener("click", () => {
          const section = field.closest("[data-checkout-step]");
          if (section) goToStep(Number(section.dataset.checkoutStep), { scroll: false });
          updateAllButtonsState();
          field.scrollIntoView({ block: "center" });
          field.focus({ preventScroll: true });
        });
        li.appendChild(fix);
      }
      ul.appendChild(li);
    });

    const help = document.createElement("p");
    help.className = "c-checkout-errors__help";
    help.append("Precisa de ajuda? Fale conosco no ");
    const link = document.createElement("a");
    link.href = WHATSAPP_HELP;
    link.textContent = "WhatsApp";
    help.append(link, ".");

    errorPanel.replaceChildren(title, ul, help);
    errorPanel.hidden = false;

    // Garante que o painel está no step ativo (erro só nasce no submit, que
    // sai do step 4) e leva o foco/leitor de tela até ele.
    if (getCurrentStep() !== TOTAL_STEPS) goToStep(TOTAL_STEPS, { scroll: false });
    errorPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    errorPanel.focus({ preventScroll: true });
  }

  // Clique em qualquer etapa já concluída da barra de progresso volta pra
  // ela - não precisa passar pelo botão "Alterar/Editar" de cada step. Sem
  // validação: voltar não perde nenhum dado (os campos continuam no DOM).
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const item = event.target.closest?.("[data-checkout-progress-item].is-done");
    if (item) {
      event.preventDefault();
      goToStep(Number(item.dataset.checkoutProgressItem));
    }
  });

  document.addEventListener("click", (event) => {
    const progressItem = event.target.closest("[data-checkout-progress-item].is-done");
    if (progressItem) {
      goToStep(Number(progressItem.dataset.checkoutProgressItem));
    }
  });

  // Pagamento → Revisão: força o WooCommerce a recalcular (update_checkout)
  // e ESPERA terminar antes de mostrar a Revisão - trocar de método de
  // pagamento (Pix → Cartão, por exemplo) não recalcula o carrinho sozinho
  // no WooCommerce core (só frete/endereço disparam isso nativamente - ver
  // trigger_update_checkout em assets/js/frontend/checkout.js do
  // WooCommerce). paymentMethodCards.js já dispara esse recálculo no
  // momento da troca, mas se o cliente clicar em "Revisar pedido" rápido
  // demais (ou numa conexão lenta), a resposta pode não ter voltado ainda -
  // sem essa segunda checagem aqui, a Revisão mostra o total/desconto do
  // método ANTERIOR, e o pedido pode ser enviado com o campo oculto de
  // total de cada gateway de cartão (ex.: erede_api[total_rede])
  // desatualizado, fazendo a gateway rejeitar a cobrança.
  //
  // Importante: esse recálculo extra SÓ acontece aqui (na transição pra
  // Revisão), não no clique de "Confirmar pedido" (place_order) - fizemos
  // isso lá antes e causou uma regressão: o plugin "Agendar Entregas"
  // reage a QUALQUER update_checkout limpando o <select> de turno (volta
  // pro placeholder vazio) enquanto busca os horários de novo via AJAX
  // separado: se o clique em "Confirmar pedido" caísse bem nessa janela,
  // o pedido saía com ae_turno vazio e o WooCommerce rejeitava TODOS os
  // métodos de pagamento com "Selecione uma data e turno de entrega".
  // Disparando aqui, bem antes, o cliente ainda vai ler a tela de Revisão
  // antes de confirmar - tempo de sobra pra esse recálculo encadeado do
  // Agendar Entregas terminar antes do clique real em "Confirmar pedido".
  function forceRecalculateThenGoToStep(step, button) {
    if (!window.jQuery) {
      goToStep(step);
      return;
    }

    const $ = window.jQuery;
    let settled = false;
    button.disabled = true;

    function finish() {
      if (settled) return;
      settled = true;
      $(document.body).off("updated_checkout", finish);
      button.disabled = false;
      goToStep(step);
    }

    // Timeout de segurança: se a resposta nunca chegar (erro de rede,
    // AJAX travado), o cliente não fica preso pra sempre no botão - segue
    // pra Revisão com o que já está no formulário.
    setTimeout(finish, 4000);

    $(document.body).one("updated_checkout", finish);
    $(document.body).trigger("update_checkout");
  }

  form.addEventListener("click", (event) => {
    const nextBtn = event.target.closest("[data-checkout-next]");
    if (nextBtn) {
      const current = getCurrentStep();
      if (!isStepValid(current)) return;

      const targetStep = Number(nextBtn.dataset.checkoutNext);

      if (current === 3 && targetStep === 4) {
        forceRecalculateThenGoToStep(targetStep, nextBtn);
        return;
      }

      goToStep(targetStep);
      return;
    }

    const editBtn = event.target.closest("[data-checkout-edit]");
    if (editBtn) {
      goToStep(Number(editBtn.dataset.checkoutEdit));
      return;
    }

    const placeOrderBtn = event.target.closest("[data-checkout-place-order]");
    if (placeOrderBtn) {
      // O botão real (#place_order) é renderizado pelo WooCommerce dentro
      // do step de Pagamento (checkout/payment.php); aqui só disparamos o
      // clique nele para reaproveitar o fluxo padrão de submit/validação
      // do WooCommerce sem duplicar lógica nenhuma.
      //
      // Chegamos a forçar mais um update_checkout aqui (pra garantir que
      // o total exibido refletisse o método de pagamento atual - ver
      // paymentMethodCards.js), mas isso CAUSAVA uma regressão pior:
      // o plugin "Agendar Entregas" (ver webpack/js/scripts ou
      // docs/woocommerce-customizations.md) reage a QUALQUER
      // update_checkout limpando o <select> de turno (volta pro
      // placeholder vazio) enquanto busca os turnos de novo via AJAX
      // separado - se o clique em "Confirmar pedido" disparasse esse
      // update_checkout extra bem na janela entre o reset e a resposta
      // dessa segunda busca, o pedido era enviado com ae_turno="" e o
      // WooCommerce rejeitava com "Selecione uma data e turno de
      // entrega", em QUALQUER método de pagamento (bug reproduzido e
      // confirmado via o payload real do wc-ajax=checkout). O recálculo
      // de total ao trocar o método já é feito uma vez, no momento da
      // troca (paymentMethodCards.js) - não precisa (e não deve) se
      // repetir aqui.
      //
      // Trava contra duplo clique/duplo toque: o WooCommerce só aplica a
      // classe "processing" + overlay no form de forma assíncrona, então
      // existe uma janela (mais visível em rede lenta/mobile) em que um
      // segundo toque neste botão visível dispara outro #place_order.click()
      // -> outro submit -> outro POST wc-ajax=checkout, duplicando pedido e
      // cobrança. Desabilitamos o botão no primeiro clique e só reabilitamos
      // se o checkout for rejeitado (checkout_error), já que em caso de
      // sucesso a página é redirecionada.
      if (placeOrderBtn.disabled || form.classList.contains("processing")) return;

      clearErrors();

      const realPlaceOrder = form.querySelector("#place_order");
      if (!realPlaceOrder) {
        showErrors([
          "Não foi possível iniciar o pagamento. Atualize a página e tente novamente.",
        ]);
        return;
      }

      const originalLabel = placeOrderBtn.textContent;
      placeOrderBtn.disabled = true;
      placeOrderBtn.setAttribute("aria-busy", "true");
      placeOrderBtn.textContent = "Processando…";

      let released = false;
      function release() {
        if (released) return;
        released = true;
        clearTimeout(slowTimer);
        placeOrderBtn.disabled = false;
        placeOrderBtn.removeAttribute("aria-busy");
        placeOrderBtn.textContent = originalLabel;
        if (window.jQuery) window.jQuery(document.body).off("checkout_error", onCheckoutError);
      }

      // Sem resposta do servidor depois de um tempo (rede móvel ruim, cache/
      // proxy devolvendo HTML em vez do JSON do WooCommerce, gateway travado):
      // libera o botão e avisa, em vez de deixar o cliente sem nenhum retorno.
      const slowTimer = setTimeout(() => {
        release();
        showErrors([
          "O pagamento está demorando mais que o normal. Verifique sua conexão e o seu e-mail antes de tentar de novo, para não gerar uma cobrança em duplicidade.",
        ]);
      }, 30000);

      function onCheckoutError(_event, errorMessage) {
        release();
        showErrors(extractErrorMessages(errorMessage));
      }

      if (window.jQuery) {
        window.jQuery(document.body).on("checkout_error", onCheckoutError);
      }

      // O plugin Agendar Entregas zera o <select> de horário a cada
      // update_checkout e o recarrega por AJAX; se o clique cair nessa janela
      // (mais comum em hospedagem/rede lentas), o pedido sai sem data/horário
      // e o WooCommerce pede "Selecione uma data e turno" mesmo com tudo
      // escolhido na tela. Espera os campos voltarem antes de enviar.
      const schedulingReady = () => {
        const turno = form.querySelector("#ae_turno");
        const date = form.querySelector("#ae_data_entrega");
        if (!turno || !date) return true;
        return Boolean(turno.value && date.value);
      };

      if (schedulingReady()) {
        realPlaceOrder.click();
      } else {
        const startedAt = Date.now();
        const poll = setInterval(() => {
          if (released) {
            clearInterval(poll);
          } else if (schedulingReady()) {
            clearInterval(poll);
            realPlaceOrder.click();
          } else if (Date.now() - startedAt > 12000) {
            clearInterval(poll);
            release();
            showErrors(["Selecione a data e o horário de entrega para continuar."]);
          }
        }, 200);
      }
    }
  });

  // "input" cobre digitação em tempo real; "change" cobre radio/select/
  // checkbox e o disparo manual de change que paymentMethodCards.js/
  // shippingMethodCards.js fazem ao clicar num card inteiro.
  form.addEventListener("input", updateAllButtonsState);
  form.addEventListener("change", updateAllButtonsState);
  form.addEventListener("change", (event) => {
    if (event.target.matches('input[name="payment_method"]')) {
      syncCardTypeActiveStates();
    }
  });

  // Troca de step (ex.: state fixo SP ficando visível/invisível conforme
  // o campo de bairro) também pode mudar quais campos contam como
  // "visíveis" pra validação - reavalia tudo de novo.
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-checkout-progress-item].is-done, [data-checkout-edit]")) {
      updateAllButtonsState();
    }
  });

  // O fragmento de frete (.c-checkout-step__shipping-methods) e o de
  // pagamento (.woocommerce-checkout-payment) são substituídos via AJAX
  // pelo próprio WooCommerce - isso não dispara "input"/"change" nenhum
  // nos elementos novos, só o evento "updated_checkout" depois que a
  // troca termina.
  if (window.jQuery) {
    window.jQuery(document.body).on("updated_checkout", () => {
      initCardTypeSelects();
      updateAllButtonsState();
    });
  }

  function fieldValue(name) {
    const field = form.querySelector(`[name="${name}"]`);
    if (!field) return "";
    if (field.type === "checkbox") return field.checked ? field.value : "";
    return field.value?.trim() || "";
  }

  // Preenche um <div data-checkout-review-content> com uma linha <p> por
  // item da lista (não junta tudo num textContent só) - o Figma mostra
  // endereço/prazo e pagamento/parcelas como linhas separadas, não um texto
  // corrido com "•".
  function setReviewLines(section, lines) {
    const content = form.querySelector(`[data-checkout-review-section="${section}"] [data-checkout-review-content]`);
    if (!content) return;

    content.replaceChildren(
      ...lines.filter(Boolean).map((line) => {
        const p = document.createElement("p");
        p.textContent = line;
        return p;
      })
    );
  }

  function getSelectedShippingDescription() {
    const checked = form.querySelector('#customer_details input[name^="shipping_method"]:checked');
    return checked?.closest("li")?.querySelector(".shipping-method-description")?.textContent?.trim() || "";
  }

  function getPaymentReviewLines() {
    const checked = form.querySelector('input[name="payment_method"]:checked');
    if (!checked) return [];

    const total = document.querySelector("[data-checkout-review-total]")?.textContent?.trim() || "";
    const gatewayId = checked.value;

    if (gatewayId === "asaas-pix" || gatewayId === "lkn_pix_for_woocommerce") {
      return [
        `Pix${total ? " • " + total : ""}`,
        "O código será gerado ao confirmar o pedido.",
      ];
    }

    if (gatewayId === "cod") {
      const receiverName = form.querySelector("#cod_receiver_name")?.value?.trim();
      return [
        "Pagamento na entrega",
        receiverName ? `Recebe: ${receiverName}` : "",
        total ? `1× de ${total} • sem juros` : "",
      ].filter(Boolean);
    }

    // Cartão (Rede/Maxipago): mostra os últimos 4 dígitos só se o cliente já
    // digitou um número de cartão válido o suficiente - não inventamos dado
    // nenhum antes disso.
    const cardTypeLabel = form.querySelector('select[name$="_card_type"]')?.selectedOptions?.[0]?.textContent?.trim();
    const cardNumberDigits = (form.querySelector('input[name$="_number"]')?.value || "").replace(/\D/g, "");
    const last4 = cardNumberDigits.length >= 12 ? cardNumberDigits.slice(-4) : "";

    return [
      [cardTypeLabel, last4 && `final ${last4}`].filter(Boolean).join(" • ") || "Cartão de crédito/débito",
      total ? `1× de ${total}, sem juros` : "",
    ];
  }

  function populateReview() {
    setReviewLines(1, [
      [`${fieldValue("billing_first_name")} ${fieldValue("billing_last_name")}`.trim(), fieldValue("billing_email")]
        .filter(Boolean)
        .join(" • "),
    ]);

    const checkedShipping = form.querySelector('#customer_details input[name^="shipping_method"]:checked');
    const isPickup = Boolean(checkedShipping && /^(local_pickup|pickup_location)/.test(checkedShipping.value));

    if (isPickup) {
      // Retirada na loja: só o endereço da loja, nunca o do cliente.
      const shippingLi = checkedShipping.closest("li");
      setReviewLines(2, [
        shippingLi?.querySelector(".shipping-method-title")?.textContent?.trim() || "Retirar na loja",
        getSelectedShippingDescription(),
      ]);
    } else {
      setReviewLines(2, [
        [fieldValue("billing_address_1"), fieldValue("billing_number")].filter(Boolean).join(", "),
        [fieldValue("billing_neighborhood"), fieldValue("billing_city") && `${fieldValue("billing_city")} / SP`]
          .filter(Boolean)
          .join(", ") + (fieldValue("billing_postcode") ? ` • ${fieldValue("billing_postcode")}` : ""),
        getSelectedShippingDescription(),
      ]);
    }

    // O total já é calculado pelo próprio WooCommerce (não recalculamos
    // nada aqui) - só lemos o valor que já está certo no resumo do pedido.
    const summaryTotal = document
      .querySelector(".p-checkout-v2__summary .luccifresh-summary-table tfoot .order-total td")
      ?.textContent?.trim();
    const totalEl = form.querySelector("[data-checkout-review-total]");
    if (totalEl && summaryTotal) {
      totalEl.textContent = summaryTotal;
    }

    setReviewLines(3, getPaymentReviewLines());

    // O texto do botão de confirmar varia por gateway (data-order_button_text
    // é o mesmo texto que o WooCommerce usa no #place_order real - ver
    // checkout/payment-method.php) - "Confirmar pedido e gerar Pix",
    // "Finalizar pedido" etc., conforme configurado em cada gateway.
    const placeOrderBtn = form.querySelector("[data-checkout-place-order]");
    const selectedGateway = form.querySelector('input[name="payment_method"]:checked');
    const buttonText = selectedGateway?.dataset.orderButtonText;
    if (placeOrderBtn && buttonText) {
      placeOrderBtn.textContent = buttonText;
    }
  }

  // scroll: false aqui - isto só sincroniza classes/barra de progresso com o
  // step já ativo no HTML, não é uma navegação de verdade. Sem essa opção, a
  // página podia pular sozinha logo no carregamento (ex.: se o navegador já
  // tinha restaurado uma posição de scroll diferente do topo do step 1).
  // Teclado numérico no celular para campos só de dígitos.
  function enhanceMobileInputs() {
    const numeric = ["billing_cpf", "billing_postcode", "billing_number", "shipping_postcode", "shipping_number"];
    numeric.forEach((name) => {
      form.querySelectorAll(`[name="${name}"]`).forEach((el) => {
        if (!el.inputMode) el.inputMode = "numeric";
      });
    });
    form.querySelectorAll('[name$="[cvv]"], [name$="[numero]"]').forEach((el) => {
      if (!el.inputMode) el.inputMode = "numeric";
    });
  }
  enhanceMobileInputs();
  if (window.jQuery) window.jQuery(document.body).on("updated_checkout", enhanceMobileInputs);

  goToStep(getCurrentStep(), { scroll: false });
  initCardTypeSelects();
  initCardFieldMirror();

  // Guarda a data/horário de entrega escolhidos (memória + sessionStorage).
  // O plugin Agendar Entregas recria e esvazia o <select> de horário a cada
  // update_checkout; aqui reaplicamos a escolha do cliente assim que as
  // opções voltam, em vez de ele cair em "Selecione uma data e turno".
  function initSchedulingMemory() {
    const KEY = "lucci:agendamento";
    let saved = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY) || "{}") || {};
    } catch (_e) {
      saved = {};
    }
    const persist = () => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify(saved));
      } catch (_e) {
        /* storage indisponível (modo privado): segue só em memória */
      }
    };

    form.addEventListener("change", (event) => {
      const el = event.target;
      if (!el || !el.id) return;
      if (el.id === "ae_data_entrega" && el.value) {
        if (saved.date !== el.value) saved.turno = ""; // outra data: horário antigo não vale
        saved.date = el.value;
        persist();
      } else if (el.id === "ae_turno" && el.value && event.isTrusted) {
        // isTrusted: só escolha real do cliente; o plugin dispara 'change'
        // por código ao recarregar (selecionando o 1º horário) e não pode
        // sobrescrever o que o cliente tinha escolhido.
        saved.turno = el.value;
        persist();
      }
    });

    const restore = () => {
      if (!saved.turno) return;
      let tries = 0;
      const timer = setInterval(() => {
        tries += 1;
        const dateEl = form.querySelector("#ae_data_entrega");
        const turnoEl = form.querySelector("#ae_turno");
        // só reaplica se a data atual ainda é a que o horário salvo pertence
        if (turnoEl && dateEl && (!saved.date || dateEl.value === saved.date)) {
          const hasOption = [...turnoEl.options].some((o) => o.value === saved.turno);
          if (hasOption && turnoEl.value !== saved.turno) {
            turnoEl.value = saved.turno;
            turnoEl.dispatchEvent(new Event("change", { bubbles: true }));
          }
          if (hasOption && turnoEl.value === saved.turno) {
            clearInterval(timer);
            return;
          }
        }
        if (tries > 40) clearInterval(timer);
      }, 250);
    };

    if (window.jQuery) window.jQuery(document.body).on("updated_checkout", restore);
  }
  initSchedulingMemory();

  // "Ver mais" dos itens do resumo do pedido (máx. 5 visíveis). O WooCommerce
  // recria a tabela a cada update_checkout, então o estado fica aqui.
  let summaryExpanded = false;
  const applySummaryExpanded = () => {
    document.querySelectorAll(".luccifresh-summary-table").forEach((table) => {
      table.classList.toggle("is-expanded", summaryExpanded);
      const btn = table.querySelector(".luccifresh-summary-toggle");
      if (btn) {
        btn.setAttribute("aria-expanded", String(summaryExpanded));
        btn.textContent = summaryExpanded ? btn.dataset.less : btn.dataset.more;
      }
    });
  };
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".luccifresh-summary-toggle")) return;
    summaryExpanded = !summaryExpanded;
    applySummaryExpanded();
  });
  if (window.jQuery) window.jQuery(document.body).on("updated_checkout", applySummaryExpanded);
  updateAllButtonsState();

  // O WooCommerce sempre chama scroll_to_notices() depois de um
  // update_checkout (recálculo de frete, etc.), mesmo sem nenhum erro real -
  // quando não há aviso de verdade (.woocommerce-NoticeGroup-*), ele cai no
  // fallback de rolar até o <form> inteiro, o que aqui equivale ao topo do
  // step 1, mesmo com o cliente parado no step 2/3. Sobrescreve para só
  // rolar quando existir mesmo um aviso a mostrar.
  if (window.jQuery && typeof window.jQuery.scroll_to_notices === "function") {
    const originalScrollToNotices = window.jQuery.scroll_to_notices;

    window.jQuery.scroll_to_notices = function (scrollElement) {
      const temAvisoReal =
        scrollElement && scrollElement.is(".woocommerce-NoticeGroup-updateOrderReview, .woocommerce-NoticeGroup-checkout");

      if (!temAvisoReal) {
        return;
      }

      originalScrollToNotices.apply(this, arguments);
    };
  }
}
