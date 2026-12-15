<?php

/**
 * Performance (mobile / redes lentas)
 *
 * Auditoria de Core Web Vitals: remove carga desnecessária das páginas
 * públicas e prioriza o que importa para o LCP.
 */
defined('ABSPATH') || exit;

/**
 * 1) WooCommerce Blocks faz <link rel="prefetch"> de ~50 arquivos (React,
 * components, checkout-frontend...: ~1 MB) em TODAS as páginas quando o
 * carrinho tem itens. O checkout do tema é o clássico (shortcode), então esses
 * arquivos nunca são usados e disputam banda com a imagem do hero (LCP) e o JS
 * do tema em 4G lento.
 */
add_filter('wp_resource_hints', function ($urls, $relation) {
  if ($relation !== 'prefetch' && $relation !== 'prerender') return $urls;

  return array_values(array_filter($urls, function ($url) {
    $href = is_array($url) ? ($url['href'] ?? '') : (string) $url;
    return strpos($href, '/woocommerce/assets/client/blocks/') === false
      && strpos($href, '/wp-includes/js/dist/') === false;
  }));
}, 99, 2);

/**
 * 2) preconnect para as origens externas críticas (fonts/ícones/swiper),
 * economizando DNS+TLS (centenas de ms em 3G/4G).
 */
add_filter('wp_resource_hints', function ($urls, $relation) {
  if ($relation === 'preconnect') {
    $urls[] = ['href' => 'https://fonts.gstatic.com', 'crossorigin' => 'anonymous'];
    $urls[] = ['href' => 'https://cdn.jsdelivr.net', 'crossorigin' => 'anonymous'];
    $urls[] = ['href' => 'https://cdn.hugeicons.com', 'crossorigin' => 'anonymous'];
  }
  return $urls;
}, 10, 2);

/**
 * 3) CSS/JS de plugins só onde são usados.
 * - Gateways (e.Rede / Asaas) e estilos de blocos: só checkout, pagar pedido,
 *   conta e confirmação.
 * - Contact Form 7: fora das páginas de loja/checkout (não há formulário lá).
 */
add_action('wp_enqueue_scripts', function () {
  if (is_admin() || !function_exists('is_checkout')) return;

  $needs_payment_assets = is_checkout() || is_wc_endpoint_url() || is_account_page();

  if (!$needs_payment_assets) {
    foreach (['loja5-woo-novo-erede-style-classic', 'woo-asaas-store', 'wc-blocks-style'] as $handle) {
      wp_dequeue_style($handle);
    }
    wp_dequeue_script('woo-asaas-store');
  }

  if (is_checkout() || is_cart() || is_product() || is_product_category() || is_shop()) {
    wp_dequeue_style('contact-form-7');
    wp_dequeue_script('contact-form-7');
    wp_dequeue_script('swv');
  }
}, 100);

/**
 * 4) Emoji do WordPress: script + CSS inline em toda página, sem uso no tema.
 */
add_action('init', function () {
  remove_action('wp_head', 'print_emoji_detection_script', 7);
  remove_action('wp_print_styles', 'print_emoji_styles');
  remove_action('admin_print_scripts', 'print_emoji_detection_script');
  remove_action('admin_print_styles', 'print_emoji_styles');
  remove_filter('the_content_feed', 'wp_staticize_emoji');
  remove_filter('comment_text_rss', 'wp_staticize_emoji');
  remove_filter('wp_mail', 'wp_staticize_emoji_for_email');
  add_filter('emoji_svg_url', '__return_false');
});
