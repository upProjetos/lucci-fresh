// webpack/js/scripts/productCardQty.js
// "Adicionar" no card de produto vira um seletor de quantidade (− n +) que
// altera o carrinho direto, sem abrir o sidebar. Usa delegação de eventos e
// MutationObserver porque os cards também são (re)renderizados por AJAX
// (filtro/paginação da categoria) e clonados por sliders.

export default function productCardQty() {
    const SELECTOR = ".js-card-add";

    const ajaxUrl = () =>
        window.wc_cart_params?.ajax_url ||
        window.usAjax?.ajaxurl ||
        window.phpVars?.ajaxUrl ||
        "/wp-admin/admin-ajax.php";

    const getPid = (cta) => {
        if (cta.dataset.product_id) return Number(cta.dataset.product_id);
        try {
            return Number(new URL(cta.href, location.href).searchParams.get("add-to-cart")) || 0;
        } catch (e) {
            return 0;
        }
    };

    const state = {}; // product_id -> qty

    function stepperOf(cta) {
        const next = cta.nextElementSibling;
        return next && next.classList.contains("c-product-card__qty") ? next : null;
    }

    function ensureStepper(cta) {
        let stepper = stepperOf(cta);
        if (!stepper) {
            stepper = document.createElement("div");
            stepper.className = "c-product-card__qty";
            stepper.hidden = true;
            stepper.innerHTML =
                '<button type="button" class="c-product-card__qty-btn" data-d="-1" aria-label="Diminuir quantidade">&minus;</button>' +
                '<input type="number" class="c-product-card__qty-num" min="0" step="1" inputmode="numeric" aria-label="Quantidade">' +
                '<button type="button" class="c-product-card__qty-btn" data-d="1" aria-label="Aumentar quantidade">+</button>';
            cta.insertAdjacentElement("afterend", stepper);
        }
        return stepper;
    }

    function renderCard(cta) {
        const pid = getPid(cta);
        if (!pid) return;
        const stepper = ensureStepper(cta);
        const qty = state[pid] || 0;
        cta.hidden = qty > 0;
        stepper.hidden = qty === 0;
        stepper.querySelector("input").value = qty;
    }

    function render() {
        document.querySelectorAll(SELECTOR).forEach(renderCard);
    }

    function applyFragments(fragments) {
        if (!fragments || typeof jQuery === "undefined") return;
        jQuery.each(fragments, (selector, html) => jQuery(selector).replaceWith(html));
    }

    let seq = 0;
    function send(pid, qty) {
        const mine = ++seq;
        const body = new FormData();
        body.append("action", "lucci_card_qty");
        if (pid) body.append("product_id", pid);
        if (qty !== undefined) body.append("qty", qty);

        return fetch(ajaxUrl(), { method: "POST", credentials: "same-origin", body })
            .then((r) => r.json())
            .then((res) => {
                if (mine !== seq) return true;
                if (!res.success) return false;
                Object.keys(state).forEach((k) => delete state[k]);
                Object.assign(state, res.data.qty);
                applyFragments(res.data.fragments);
                render();
                return true;
            })
            .catch((err) => {
                console.error(err);
                return false;
            });
    }

    function setQty(pid, qty) {
        const previous = state[pid] || 0;
        state[pid] = Math.max(0, qty);
        render();
        send(pid, state[pid]).then((ok) => {
            // Falhou (rede/cache/erro): volta ao estado anterior em vez de
            // mostrar uma quantidade que não está no carrinho.
            if (ok === false) {
                state[pid] = previous;
                render();
            }
        });
    }

    // Em fase de captura para rodar antes de qualquer outro handler do tema.
    document.addEventListener(
        "click",
        (e) => {
            const cta = e.target.closest(SELECTOR);
            if (cta) {
                const pid = getPid(cta);
                if (!pid) return;
                e.preventDefault();
                e.stopPropagation();
                setQty(pid, 1);
                return;
            }

            const btn = e.target.closest(".c-product-card__qty [data-d]");
            if (btn) {
                const cta = btn.closest(".c-product-card__qty").previousElementSibling;
                const pid = cta && getPid(cta);
                if (pid) setQty(pid, (state[pid] || 0) + Number(btn.dataset.d));
            }
        },
        true,
    );

    document.addEventListener("change", (e) => {
        const num = e.target.closest(".c-product-card__qty-num");
        if (!num) return;
        const cta = num.closest(".c-product-card__qty").previousElementSibling;
        const pid = cta && getPid(cta);
        if (pid) setQty(pid, parseInt(num.value, 10) || 0);
    });

    // Cards novos (filtro/paginação AJAX, clones de slider) ganham o seletor.
    let pending = false;
    new MutationObserver((mutations) => {
        if (pending) return;
        const relevant = mutations.some((m) =>
            [...m.addedNodes].some(
                (n) =>
                    n.nodeType === 1 &&
                    !n.classList.contains("c-product-card__qty") &&
                    (n.matches?.(SELECTOR) || n.querySelector?.(SELECTOR)),
            ),
        );
        if (!relevant) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            render();
        });
    }).observe(document.body, { childList: true, subtree: true });

    // Reflete itens que já estão no carrinho e mudanças feitas no sidebar.
    send();
    document.addEventListener("lucci:cart-from-sidebar", () => send());
}
