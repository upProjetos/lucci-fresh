<?php

/**
 * AJAX: Cart Sidebar – remover item e atualizar quantidade
 */
defined('ABSPATH') || exit;

if (!class_exists('WooCommerce')) return;

// ── Remove item ───────────────────────────────────────────────────────────────
function lucci_ajax_remove_cart_item(): void
{
  check_ajax_referer('lucci-cart-nonce', 'nonce');

  $cart_item_key = sanitize_text_field(wp_unslash($_POST['cart_item_key'] ?? ''));

  if ($cart_item_key && WC()->cart) {
    WC()->cart->remove_cart_item($cart_item_key);
    WC()->cart->calculate_totals();
  }

  wp_send_json_success(_lucci_cart_sidebar_fragments());
}
add_action('wp_ajax_lucci_remove_cart_item',        'lucci_ajax_remove_cart_item');
add_action('wp_ajax_nopriv_lucci_remove_cart_item', 'lucci_ajax_remove_cart_item');

// ── Atualizar quantidade ──────────────────────────────────────────────────────
function lucci_ajax_update_cart_qty(): void
{
  check_ajax_referer('lucci-cart-nonce', 'nonce');

  $cart_item_key = sanitize_text_field(wp_unslash($_POST['cart_item_key'] ?? ''));
  $qty           = max(0, absint($_POST['qty'] ?? 0));
  $message       = '';

  if ($cart_item_key && WC()->cart) {
    $item = WC()->cart->get_cart_item($cart_item_key);
    if ($item && $qty > 0) {
      $qty = lucci_cart_clamp_qty((int) ($item['variation_id'] ?: $item['product_id']), $qty, $message);
    }
    if ($qty === 0) {
      WC()->cart->remove_cart_item($cart_item_key);
    } else {
      WC()->cart->set_quantity($cart_item_key, $qty, true);
    }
    WC()->cart->calculate_totals();
  }

  $fragments = _lucci_cart_sidebar_fragments();
  if (!empty($message)) $fragments['lucci_message'] = $message;
  wp_send_json_success($fragments);
}
add_action('wp_ajax_lucci_update_cart_qty',        'lucci_ajax_update_cart_qty');
add_action('wp_ajax_nopriv_lucci_update_cart_qty', 'lucci_ajax_update_cart_qty');

// ── Helper: gera os fragments ─────────────────────────────────────────────────
function _lucci_cart_sidebar_fragments(): array
{
  return apply_filters('woocommerce_add_to_cart_fragments', []);
}

// ── Cards de produto: quantidade direto no card (sem abrir o carrinho) ────────
function _lucci_card_qty_map(): array
{
  $map = [];
  if (!WC()->cart) return $map;
  foreach (WC()->cart->get_cart() as $item) {
    if (!empty($item['variation_id'])) continue;
    $pid       = (int) $item['product_id'];
    $map[$pid] = ($map[$pid] ?? 0) + (int) $item['quantity'];
  }
  return $map;
}

function lucci_ajax_card_qty(): void
{
  $pid     = absint($_POST['product_id'] ?? 0);
  $message = '';

  if ($pid && isset($_POST['qty']) && WC()->cart) {
    $qty = max(0, absint($_POST['qty']));
    if ($qty > 0) $qty = lucci_cart_clamp_qty($pid, $qty, $message);
    $key = '';
    foreach (WC()->cart->get_cart() as $k => $item) {
      if ((int) $item['product_id'] === $pid && empty($item['variation_id'])) {
        $key = $k;
        break;
      }
    }

    if ($key) {
      $qty > 0 ? WC()->cart->set_quantity($key, $qty, true) : WC()->cart->remove_cart_item($key);
    } elseif ($qty > 0) {
      WC()->cart->add_to_cart($pid, $qty);
    }
    WC()->cart->calculate_totals();
  }

  wp_send_json_success([
    'qty'       => (object) _lucci_card_qty_map(),
    'message'   => $message,
    'fragments' => _lucci_cart_sidebar_fragments(),
  ]);
}
add_action('wp_ajax_lucci_card_qty',        'lucci_ajax_card_qty');
add_action('wp_ajax_nopriv_lucci_card_qty', 'lucci_ajax_card_qty');
