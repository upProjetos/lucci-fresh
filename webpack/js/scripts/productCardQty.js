// webpack/js/scripts/productCardQty.js
// "Adicionar" no card de produto vira um seletor de quantidade (− n +) que
// altera o carrinho direto, sem abrir o sidebar.

export default function productCardQty() {
    const ctas = document.querySelectorAll(".js-card-add");
    if (!ctas.length) return;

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
    const cards = []; // { cta, stepper, num, pid }

    function render() {
        cards.forEach(({ cta, stepper, num, pid }) => {
            const qty = state[pid] || 0;
            cta.hidden = qty > 0;
            stepper.hidden = qty === 0;
            num.value = qty;
        });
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
                if (!res.success || mine !== seq) return;
                Object.keys(state).forEach((k) => delete state[k]);
                Object.assign(state, res.data.qty);
                applyFragments(res.data.fragments);
                render();
                document.dispatchEvent(new CustomEvent("lucci:cart-updated"));
            })
            .catch(console.error);
    }

    function setQty(pid, qty) {
        state[pid] = Math.max(0, qty);
        render();
        send(pid, state[pid]);
    }

    ctas.forEach((cta) => {
        const pid = getPid(cta);
        if (!pid) return;

        const stepper = document.createElement("div");
        stepper.className = "c-product-card__qty";
        stepper.hidden = true;
        stepper.innerHTML =
            '<button type="button" class="c-product-card__qty-btn" data-d="-1" aria-label="Diminuir quantidade">&minus;</button>' +
            '<input type="number" class="c-product-card__qty-num" min="0" step="1" inputmode="numeric" aria-label="Quantidade">' +
            '<button type="button" class="c-product-card__qty-btn" data-d="1" aria-label="Aumentar quantidade">+</button>';
        cta.insertAdjacentElement("afterend", stepper);

        const num = stepper.querySelector("input");
        cards.push({ cta, stepper, num, pid });

        cta.addEventListener("click", (e) => {
            e.preventDefault();
            setQty(pid, 1);
        });
        stepper.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-d]");
            if (btn) setQty(pid, (state[pid] || 0) + Number(btn.dataset.d));
        });
        num.addEventListener("change", () => setQty(pid, parseInt(num.value, 10) || 0));
    });

    // Reflete itens que já estão no carrinho e mudanças feitas no sidebar.
    send();
    document.addEventListener("lucci:cart-from-sidebar", () => send());
}
