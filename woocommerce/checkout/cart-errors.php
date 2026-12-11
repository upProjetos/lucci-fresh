<?php

/**
 * Checkout cart errors (override).
 *
 * Mostra o motivo real do bloqueio (estoque, produto indisponível etc.) em vez
 * da mensagem genérica, com ações claras para o cliente seguir.
 *
 * @version 3.5.0
 */
defined('ABSPATH') || exit;
?>
<div class="c-checkout-errors" role="alert" style="max-width:640px;margin:2rem auto;">
  <p class="c-checkout-errors__title"><?php esc_html_e('Precisamos ajustar o seu carrinho antes de finalizar', 'lucci-fresh'); ?></p>

  <?php wc_print_notices(); ?>

  <?php do_action('woocommerce_cart_has_errors'); ?>

  <p>
    <a class="button wc-backward" href="<?= esc_url(wc_get_cart_url()) ?>"><?php esc_html_e('Revisar carrinho', 'lucci-fresh'); ?></a>
    <a class="button" href="<?= esc_url(wc_get_checkout_url()) ?>"><?php esc_html_e('Tentar novamente', 'lucci-fresh'); ?></a>
  </p>
  <p>
    <a href="https://wa.me/5511960752237" target="_blank" rel="noopener">
      <?php esc_html_e('Precisa de ajuda? Fale conosco no WhatsApp.', 'lucci-fresh'); ?>
    </a>
  </p>
</div>
