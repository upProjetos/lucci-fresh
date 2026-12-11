<?php

/**
 * Cart guard: evita o erro "Existem alguns problemas com os itens em seu
 * carrinho" no checkout.
 *
 * Causa: o carrinho lateral e os cards usam WC()->cart->set_quantity() /
 * add_to_cart(), que NÃO validam estoque do mesmo jeito que o checkout.
 * Quantidade acima do estoque (ou produto que esgotou/despublicado depois de
 * ir para o carrinho) faz o WooCommerce bloquear /checkout/ com uma mensagem
 * genérica e sem saída.
 *
 * Aqui: (1) limitamos a quantidade ao estoque disponível nos endpoints AJAX,
 * (2) corrigimos o carrinho automaticamente antes da validação do WooCommerce
 * (ajusta quantidade / remove indisponíveis e avisa o cliente).
 */
defined('ABSPATH') || exit;

if (!class_exists('WooCommerce')) return;

/**
 * Quantidade máxima que o cliente pode ter deste item (-1 = sem limite).
 */
function lucci_cart_max_qty(WC_Product $product): int
{
  $max = $product->get_max_purchase_quantity();

  if ($product->managing_stock() && !$product->backorders_allowed()) {
    $held      = function_exists('wc_get_held_stock_quantity') ? (int) wc_get_held_stock_quantity($product) : 0;
    $available = max(0, (int) $product->get_stock_quantity() - $held);
    $max       = $max === -1 ? $available : min($max, $available);
  }

  return (int) $max;
}

/**
 * Ajusta o carrinho: remove itens indisponíveis e reduz quantidades acima
 * do estoque. Roda antes (prioridade 0) da validação padrão do Woo (1).
 */
function lucci_cart_autofix_messages(?string $add = null): array
{
  static $messages = [];
  if ($add !== null) $messages[] = $add;
  return $messages;
}

function lucci_cart_autofix(): void
{
  if (!WC()->cart || WC()->cart->is_empty()) return;

  $changed = false;

  foreach (WC()->cart->get_cart() as $key => $item) {
    $product = $item['data'] ?? null;
    $name    = $product instanceof WC_Product ? $product->get_name() : __('Produto', 'lucci-fresh');

    if (!$product instanceof WC_Product || !$product->exists() || 'trash' === $product->get_status()
        || (!$product->is_purchasable()) || !$product->is_in_stock()) {
      WC()->cart->remove_cart_item($key);
      lucci_cart_autofix_messages(sprintf(__('"%s" ficou indisponível e foi removido do seu carrinho.', 'lucci-fresh'), $name));
      $changed = true;
      continue;
    }

    $max = lucci_cart_max_qty($product);
    if ($max !== -1 && (int) $item['quantity'] > $max) {
      if ($max <= 0) {
        WC()->cart->remove_cart_item($key);
        lucci_cart_autofix_messages(sprintf(__('"%s" esgotou e foi removido do seu carrinho.', 'lucci-fresh'), $name));
      } else {
        WC()->cart->set_quantity($key, $max, false);
        lucci_cart_autofix_messages(sprintf(__('Só temos %2$d unidade(s) de "%1$s" em estoque. A quantidade foi ajustada.', 'lucci-fresh'), $name, $max));
      }
      $changed = true;
    }
  }

  if ($changed) WC()->cart->calculate_totals();
}
add_action('woocommerce_check_cart_items', 'lucci_cart_autofix', 0);

// O wizard esconde o NoticeGroup do Woo: mostra os ajustes do carrinho num aviso visível.
add_action('woocommerce_before_checkout_form', function () {
  $messages = lucci_cart_autofix_messages();
  if (!$messages) return;
  echo '<div class="c-checkout-errors" role="status" aria-live="polite" style="border-color:#da864d"><p class="c-checkout-errors__title">'
    . esc_html__('Ajustamos seu carrinho', 'lucci-fresh') . '</p><ul class="c-checkout-errors__list">';
  foreach ($messages as $m) echo '<li>' . esc_html($m) . '</li>';
  echo '</ul></div>';
}, 5);

/**
 * Valida/limita quantidade nos endpoints do carrinho lateral e dos cards.
 * Retorna a quantidade permitida e preenche $message se precisou reduzir.
 */
function lucci_cart_clamp_qty(int $product_id, int $qty, string &$message = ''): int
{
  $product = wc_get_product($product_id);
  if (!$product) return $qty;

  $max = lucci_cart_max_qty($product);
  if ($max !== -1 && $qty > $max) {
    $message = $max > 0
      ? sprintf(__('Só temos %2$d unidade(s) de "%1$s" em estoque.', 'lucci-fresh'), $product->get_name(), $max)
      : sprintf(__('"%s" está esgotado.', 'lucci-fresh'), $product->get_name());
    return max(0, $max);
  }
  return $qty;
}


/**
 * Avisos de erro "velhos" na sessão (ex.: add-to-cart/AJAX que falhou e nunca
 * foi exibido) fazem o WooCommerce trocar o checkout pela tela de erro do
 * carrinho. Antes da validação, no carregamento (GET) do checkout, descarta
 * esses erros; os problemas reais são recriados pela validação logo em seguida.
 */
add_action('woocommerce_before_checkout_form_cart_notices', function () {
  if (empty($_POST) && function_exists('wc_get_notices') && wc_notice_count('error') > 0) {
    $notices = wc_get_notices();
    unset($notices['error']);
    wc_set_notices($notices);
  }
}, 1);

// Endpoints AJAX nunca exibem notices: não deixa erro de add_to_cart ficar na sessão.
add_action('wp_ajax_lucci_card_qty', function () { add_action('shutdown', 'wc_clear_notices', 0); }, 0);
add_action('wp_ajax_nopriv_lucci_card_qty', function () { add_action('shutdown', 'wc_clear_notices', 0); }, 0);
