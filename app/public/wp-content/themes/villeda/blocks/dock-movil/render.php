<?php
/**
 * Barra móvil block (villeda/dock-movil): markup from the Home board (design/Main.dc.html), plus the assistant (step 7,
 * boards Chatbot and ChatMobile). Used by every template of the public pages (after the footer, inside .vl-site), not by
 * the page content. The bar is shown only <= 640 px by dock-movil.css; the chat bubble, hint and panel are chatbot.css and
 * chatbot-extra.css. The bubble opens the assistant (view.js builds the conversation: a guided state machine, no AI); the
 * panel starts hidden and carries every editable text as JSON (the block's attributes), so the page stays cacheable: the
 * REST nonce for a lead is fetched by view.js only when a lead is posted.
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

// What view.js needs besides the copy: the API, the pages it links to and the page the visitor is on.
$villeda_chat = array(
	'api'    => esc_url_raw( rest_url( 'villeda/v1' ) ),
	'cart'   => function_exists( 'wc_get_cart_url' ) ? esc_url_raw( wc_get_cart_url() ) : esc_url_raw( home_url( '/carrito/' ) ),
	'stores' => esc_url_raw( home_url( '/tiendas/' ) ),
	'book'   => esc_url_raw( home_url( '/agendar-cita/' ) ),
	'wa'     => 'https://wa.me/50253444405',
	'copy'   => array_diff_key( $villeda_a, array_flip( array( 'bubbleLabel', 'hint', 'navLabel', 'bookLabel', 'bookUrl', 'waLabel', 'waUrl' ) ) ),
);
$villeda_svg = array(
	'close' => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
	'back'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M19 12H5m5-5-5 5 5 5"/></svg>',
	'reset' => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5v3.4h3.4"/></svg>',
	'send'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 12 20 4l-5 16-3-7-8-1Z"/></svg>',
);
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <button class="vl-chat-bubble" type="button" aria-label="<?php echo esc_attr( $villeda_a['bubbleLabel'] ); ?>" aria-haspopup="dialog" aria-expanded="false" aria-controls="vl-chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5Z"/><path d="M8.5 10h.01M12 10h.01M15.5 10h.01" stroke-width="2.2" stroke-linecap="round"/></svg></button>
  <span class="vl-chat-hint"><?php echo esc_html( $villeda_a['hint'] ); ?><button class="vl-chat-hint__close" type="button" aria-label="<?php echo esc_attr( $villeda_a['hintCloseLabel'] ); ?>"><?php echo $villeda_svg['close']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button></span>
  <nav class="vl-dock__bar vl-on-dark" aria-label="<?php echo esc_attr( $villeda_a['navLabel'] ); ?>">
    <a class="vl-btn vl-btn--light vl-btn--sm" href="<?php echo villeda_block_url( $villeda_a['bookUrl'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg><?php echo esc_html( $villeda_a['bookLabel'] ); ?></a>
    <a class="vl-btn vl-btn--ghost vl-btn--sm" href="<?php echo villeda_block_url( apply_filters( 'villeda_dock_whatsapp_url', $villeda_a['waUrl'] ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg><?php echo esc_html( $villeda_a['waLabel'] ); ?></a>
  </nav>
  <div class="vl-chat vl-chat-panel" id="vl-chat" role="dialog" aria-label="<?php echo esc_attr( $villeda_a['panelLabel'] ); ?>" tabindex="-1" hidden>
    <div class="vl-chat__head">
      <button class="vl-icon-btn vl-chat__back" type="button" aria-label="<?php echo esc_attr( $villeda_a['backLabel'] ); ?>"><?php echo $villeda_svg['back']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
      <span class="vl-chat__avatar" aria-hidden="true">V</span>
      <span class="vl-chat__title"><b><?php echo esc_html( $villeda_a['headName'] ); ?></b><small><?php echo esc_html( $villeda_a['headStatus'] ); ?></small></span>
      <button class="vl-icon-btn vl-chat__reset" type="button" aria-label="<?php echo esc_attr( $villeda_a['resetLabel'] ); ?>"><?php echo $villeda_svg['reset']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
      <button class="vl-icon-btn vl-chat__close" type="button" aria-label="<?php echo esc_attr( $villeda_a['closeLabel'] ); ?>"><?php echo $villeda_svg['close']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
    </div>
    <div class="vl-chat__body" data-vl-chat-body></div>
    <form class="vl-chat__foot" data-vl-chat-form novalidate>
      <label class="vl-sr" for="vl-chat-input"><?php echo esc_html( $villeda_a['inputLabel'] ); ?></label>
      <input id="vl-chat-input" type="text" autocomplete="off" maxlength="200" placeholder="<?php echo esc_attr( $villeda_a['inputPlaceholder'] ); ?>">
      <button class="vl-chat__send" type="submit" aria-label="<?php echo esc_attr( $villeda_a['sendLabel'] ); ?>"><?php echo $villeda_svg['send']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></button>
    </form>
    <div class="vl-sr" aria-live="polite" data-vl-chat-live></div>
  </div>
  <script type="application/json" data-vl-chat-config><?php echo wp_json_encode( $villeda_chat, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON in a non-executed script tag, < and & escaped. ?></script>
</div>
