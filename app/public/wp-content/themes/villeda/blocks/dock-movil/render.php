<?php
/**
 * Barra móvil block (villeda/dock-movil): markup from the Home board (design/Main.dc.html). Used by templates/front-page.html
 * (after the footer, inside .vl-site), not by the page content. The bar is shown only <= 640 px by dock-movil.css; the chat bubble
 * and hint are chatbot.css. Until the chatbot (step 7) the bubble opens the WhatsApp link (view.js).
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_a = $attributes;

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'         => 'vl-dock',
		'data-vl-block' => 'dock-movil',
	)
);
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <button class="vl-chat-bubble" type="button" aria-label="<?php echo esc_attr( $villeda_a['bubbleLabel'] ); ?>" data-href="<?php echo villeda_block_url( apply_filters( 'villeda_dock_whatsapp_url', $villeda_a['waUrl'] ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5Z"/><path d="M8.5 10h.01M12 10h.01M15.5 10h.01" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  <span class="vl-chat-hint" aria-hidden="true"><?php echo esc_html( $villeda_a['hint'] ); ?></span>
  <nav class="vl-dock__bar vl-on-dark" aria-label="<?php echo esc_attr( $villeda_a['navLabel'] ); ?>">
    <a class="vl-btn vl-btn--light vl-btn--sm" href="<?php echo villeda_block_url( $villeda_a['bookUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg><?php echo esc_html( $villeda_a['bookLabel'] ); ?></a>
    <a class="vl-btn vl-btn--ghost vl-btn--sm" href="<?php echo villeda_block_url( apply_filters( 'villeda_dock_whatsapp_url', $villeda_a['waUrl'] ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg><?php echo esc_html( $villeda_a['waLabel'] ); ?></a>
  </nav>
</div>
