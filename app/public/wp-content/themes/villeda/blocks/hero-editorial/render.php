<?php
/**
 * Hero editorial block (villeda/hero-editorial): markup from the Home board (design/Main.dc.html).
 * Copy and links are block attributes; their defaults (block.json) are the board's text.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

$villeda_url = static function ( $url ) {
	$url = (string) $url;
	return esc_url( 0 === strpos( $url, '/' ) ? home_url( $url ) : $url );
};
$villeda_em  = array( 'em' => array() );
$villeda_a   = $attributes;

$villeda_wrapper = get_block_wrapper_attributes(
	array(
		'class'           => 'vl-hero vl-on-dark',
		'data-vl-block'   => 'hero-editorial',
		'aria-labelledby' => 'hero-title',
	)
);
?>
<section <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide vl-hero__inner">
    <div class="vl-hero__copy">
      <p class="vl-eyebrow vl-eyebrow--rule vl-fade-in"><?php echo esc_html( $villeda_a['eyebrow'] ); ?></p>
      <h1 id="hero-title" class="vl-display vl-hero__title"><span class="vl-split"><span><?php echo wp_kses( $villeda_a['title1'], $villeda_em ); ?></span></span><span class="vl-split"><span><?php echo wp_kses( $villeda_a['title2'], $villeda_em ); ?></span></span><span class="vl-split"><span><?php echo wp_kses( $villeda_a['title3'], $villeda_em ); ?></span></span></h1>
      <p class="vl-lead vl-fade-in" style="animation-delay: 500ms"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
      <div class="vl-hero__ctas vl-fade-in" style="animation-delay: 700ms">
        <a class="vl-btn vl-btn--light" href="<?php echo $villeda_url( $villeda_a['cta1Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- esc_url() in the closure. ?>"><?php echo esc_html( $villeda_a['cta1Label'] ); ?></a>
        <a class="vl-btn vl-btn--ghost" href="<?php echo $villeda_url( $villeda_a['cta2Url'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- esc_url() in the closure. ?>"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg><?php echo esc_html( $villeda_a['cta2Label'] ); ?></a>
      </div>
    </div>
    <div class="vl-hero__media">
      <span class="vl-hero__halo" aria-hidden="true"></span>
      <span class="vl-hero__orbit" aria-hidden="true"></span>
      <div class="vl-hero__watch">
        <svg viewBox="0 0 600 600" role="img" aria-label="Reloj automático de caja dorada y esfera negra, con el segundero en movimiento">
          <defs>
            <linearGradient id="hc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8E2BC"/><stop offset=".45" stop-color="#C99A6E"/><stop offset=".7" stop-color="#E9BF98"/><stop offset="1" stop-color="#6E4D30"/></linearGradient>
            <radialGradient id="hd" cx="40%" cy="32%" r="80%"><stop offset="0" stop-color="#2E2B27"/><stop offset="1" stop-color="#0C0B0A"/></radialGradient>
            <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/></linearGradient>
            <linearGradient id="hs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#15130F"/><stop offset=".5" stop-color="#2E2A24"/><stop offset="1" stop-color="#15130F"/></linearGradient>
          </defs>
          <path d="M218 -10 L232 110 L368 110 L382 -10 Z" fill="url(#hs)"/>
          <path d="M218 610 L232 490 L368 490 L382 610 Z" fill="url(#hs)"/>
          <rect x="532" y="282" width="26" height="36" rx="5" fill="url(#hc)"/>
          <circle cx="300" cy="300" r="240" fill="url(#hc)"/>
          <circle cx="300" cy="300" r="224" fill="#16140F"/>
          <g class="vl-hero__bezel" stroke="#E9BF98">
            <line x1="300" y1="80" x2="300" y2="98" stroke-width="3"/><line x1="410" y1="109.5" x2="401" y2="125" stroke-width="1.5"/><line x1="490.5" y1="190" x2="475" y2="199" stroke-width="1.5"/><line x1="520" y1="300" x2="502" y2="300" stroke-width="3"/><line x1="490.5" y1="410" x2="475" y2="401" stroke-width="1.5"/><line x1="410" y1="490.5" x2="401" y2="475" stroke-width="1.5"/><line x1="300" y1="520" x2="300" y2="502" stroke-width="3"/><line x1="190" y1="490.5" x2="199" y2="475" stroke-width="1.5"/><line x1="109.5" y1="410" x2="125" y2="401" stroke-width="1.5"/><line x1="80" y1="300" x2="98" y2="300" stroke-width="3"/><line x1="109.5" y1="190" x2="125" y2="199" stroke-width="1.5"/><line x1="190" y1="109.5" x2="199" y2="125" stroke-width="1.5"/>
            <circle cx="300" cy="300" r="212" fill="none" stroke-width=".6" stroke-dasharray="2 9.1"/>
          </g>
          <circle cx="300" cy="300" r="196" fill="url(#hd)"/>
          <circle cx="300" cy="300" r="184" fill="none" stroke="#E9BF98" stroke-opacity=".35" stroke-width=".8" stroke-dasharray="1 8.63"/>
          <g fill="#E9BF98">
            <rect x="295" y="122" width="10" height="34" rx="1"/><rect x="444" y="295" width="34" height="10" rx="1"/><rect x="295" y="444" width="10" height="34" rx="1"/><rect x="122" y="295" width="34" height="10" rx="1"/>
            <rect x="386" y="146" width="6" height="22" rx="1" transform="rotate(30 389 157)"/><rect x="448" y="208" width="6" height="22" rx="1" transform="rotate(60 451 219)"/><rect x="448" y="370" width="6" height="22" rx="1" transform="rotate(120 451 381)"/><rect x="386" y="432" width="6" height="22" rx="1" transform="rotate(150 389 443)"/><rect x="208" y="432" width="6" height="22" rx="1" transform="rotate(210 211 443)"/><rect x="146" y="370" width="6" height="22" rx="1" transform="rotate(240 149 381)"/><rect x="146" y="208" width="6" height="22" rx="1" transform="rotate(300 149 219)"/><rect x="208" y="146" width="6" height="22" rx="1" transform="rotate(330 211 157)"/>
          </g>
          <text x="300" y="214" text-anchor="middle" fill="#E9BF98" font-family="Cormorant Garamond, serif" font-size="26" letter-spacing="6">VILLEDA</text>
          <text x="300" y="234" text-anchor="middle" fill="#E9BF98" fill-opacity=".7" font-family="Jost, sans-serif" font-size="8" letter-spacing="4">GUATEMALA</text>
          <text x="300" y="390" text-anchor="middle" fill="#FAF6F1" fill-opacity=".6" font-family="Jost, sans-serif" font-size="9" letter-spacing="4">AUTOMATIC</text>
          <g class="vl-hero__hour"><path d="M294 312 L297 196 L300 186 L303 196 L306 312 Z" fill="#E9BF98"/></g>
          <g class="vl-hero__min"><path d="M296 318 L298.5 140 L300 128 L301.5 140 L304 318 Z" fill="#FAF6F1"/></g>
          <g class="vl-hero__sec"><line x1="300" y1="340" x2="300" y2="122" stroke="#C99A6E" stroke-width="1.6"/><circle cx="300" cy="300" r="7" fill="#C99A6E"/></g>
          <circle cx="300" cy="300" r="3" fill="#16140F"/>
          <circle cx="300" cy="300" r="196" fill="url(#hg)"/>
        </svg>
      </div>
    </div>
  </div>
  <div class="vl-hero__meta" aria-hidden="true"><span><?php echo esc_html( $villeda_a['meta'] ); ?></span><span class="vl-hero__cue"><?php echo esc_html( $villeda_a['cue'] ); ?> <i></i></span></div>
</section>
