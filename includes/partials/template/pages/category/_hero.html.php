<?php
// includes/partials/template/pages/category/_hero.html.php
defined('ABSPATH') || exit;
global $tpl_engine;

$term_id = get_queried_object()->term_id ?? 0;
$slides  = get_field('hero_slides', 'product_cat_' . $term_id) ?: [];

// Compatibilidade: categorias que ainda só têm as imagens do hero antigo
// (hero_imagens_desktop/mobile) viram um slide único até serem recadastradas.
if (!$slides) {
  $legacy = [];
  foreach (['desktop', 'mobile'] as $device) {
    $id = (int) get_term_meta($term_id, 'hero_imagens_' . $device, true);
    if ($id) {
      $legacy[$device] = [
        'url'    => wp_get_attachment_image_url($id, 'full'),
        'alt'    => get_post_meta($id, '_wp_attachment_image_alt', true),
        'width'  => wp_get_attachment_metadata($id)['width'] ?? '',
        'height' => wp_get_attachment_metadata($id)['height'] ?? '',
      ];
    }
  }
  if (!empty($legacy['desktop'])) {
    $slides = [['imagens' => $legacy, 'link' => '']];
  }
}

if (!$slides) return;

$tpl_engine->partial('template/global/hero', ['slides' => $slides]);
