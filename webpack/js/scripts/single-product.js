// webpack/js/scripts/single-product.js
// Galeria de imagens (Swiper) + slider de produtos relacionados
import Swiper from "swiper";
import { Navigation, Scrollbar } from "swiper/modules";

export default function singleProduct() {
    // ── Quantidade (hero) ──────────────────────────────────────────────────────
    const qtyWrap = document.querySelector(".js-sp-qty");
    if (qtyWrap) {
        const input = qtyWrap.querySelector(".js-sp-qty-input");
        const targets = document.querySelectorAll(".js-sp-qty-target");

        const applyQty = () => {
            const qty = Math.max(1, parseInt(input.value, 10) || 1);
            targets.forEach((el) => {
                el.setAttribute("data-quantity", String(qty));
                if (window.jQuery) window.jQuery(el).data("quantity", qty);
                try {
                    const url = new URL(el.href, window.location.href);
                    url.searchParams.set("quantity", String(qty));
                    el.href = url.toString();
                } catch (e) {}
            });
            return qty;
        };

        qtyWrap.querySelector(".js-sp-qty-minus").addEventListener("click", () => {
            input.value = Math.max(1, (parseInt(input.value, 10) || 1) - 1);
            applyQty();
        });
        qtyWrap.querySelector(".js-sp-qty-plus").addEventListener("click", () => {
            input.value = (parseInt(input.value, 10) || 1) + 1;
            applyQty();
        });
        input.addEventListener("input", applyQty);
        input.addEventListener("change", () => {
            input.value = applyQty();
        });
    }


    // ── Gallery slider ─────────────────────────────────────────────────────────
    const galleryEl = document.querySelector(".js-sp-gallery");
    if (galleryEl) {
        new Swiper(galleryEl, {
            modules: [Navigation, Scrollbar],
            slidesPerView: 1,
            spaceBetween: 0,
            grabCursor: true,
            navigation: {
                prevEl: ".js-sp-gallery-prev",
                nextEl: ".js-sp-gallery-next",
            },
            scrollbar: {
                el: ".js-sp-gallery-progress",
                draggable: true,
            },
        });
    }

    // ── Related products slider ────────────────────────────────────────────────
    const relatedEl = document.querySelector(".js-sp-related");
    if (!relatedEl) return;

    new Swiper(relatedEl, {
        modules: [Navigation],
        slidesPerView: 1.2,
        spaceBetween: 16,
        grabCursor: true,
        navigation: {
            prevEl: ".js-sp-related-prev",
            nextEl: ".js-sp-related-next",
        },
        breakpoints: {
            720: {
                slidesPerView: 2.2,
                spaceBetween: 24,
            },
            1024: {
                slidesPerView: 3,
                spaceBetween: 32,
            },
        },
    });
}
