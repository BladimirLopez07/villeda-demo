<?php
/**
 * Footer block (villeda/footer): markup from design/Footer.dc.html. Content lives in links.php. No JS.
 *
 * @package villeda
 */

$villeda_footer = require __DIR__ . '/links.php';

$villeda_footer_url = static function ( $url ) {
	return ( 0 === strpos( $url, '/' ) ) ? home_url( $url ) : $url;
};

$villeda_social_icons = array(
	'instagram' => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".8" fill="currentColor"/></svg>',
	'facebook'  => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M13.5 20v-7h2.4l.4-2.8h-2.8V8.5c0-.8.3-1.4 1.4-1.4h1.5V4.6A19 19 0 0 0 14.2 4.5c-2.2 0-3.6 1.3-3.6 3.7v2H8.2V13h2.4v7"/></svg>',
	'tiktok'    => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.4 2 4 4.5 4.3"/></svg>',
);

$villeda_footer_wrapper = get_block_wrapper_attributes(
	array(
		'class'         => 'vl-footer vl-on-dark',
		'data-vl-block' => 'footer',
	)
);
$villeda_contact = $villeda_footer['contact'];
?>
<footer <?php echo $villeda_footer_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
  <div class="vl-container vl-container--wide">
    <div class="vl-footer__grid">
      <div style="display: grid; gap: 1.5rem; align-content: start">
        <img src="<?php echo esc_url( get_theme_file_uri( $villeda_footer['logo']['src'] ) ); ?>" alt="<?php echo esc_attr( $villeda_footer['logo']['alt'] ); ?>" style="height: 50px; width: auto">
        <p style="max-width: 32ch; font-size: .9375rem"><?php echo esc_html( $villeda_footer['tagline'] ); ?></p>
        <p style="font-size: .875rem"><?php echo esc_html( $villeda_contact['hours'] ); ?><br><?php echo esc_html( $villeda_contact['phone'] ); ?><br><a href="<?php echo esc_url( 'mailto:' . $villeda_contact['email'] ); ?>"><?php echo esc_html( $villeda_contact['email'] ); ?></a></p>
        <div class="vl-social">
<?php foreach ( $villeda_footer['social'] as $villeda_s ) : ?>
          <a href="<?php echo esc_url( $villeda_s['url'] ); ?>" aria-label="<?php echo esc_attr( $villeda_s['label'] ); ?>"><?php echo $villeda_social_icons[ $villeda_s['key'] ]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?></a>
<?php endforeach; ?>
        </div>
      </div>
<?php foreach ( $villeda_footer['columns'] as $villeda_col ) : ?>
      <nav aria-label="<?php echo esc_attr( $villeda_col['title'] ); ?>"><p class="vl-footer__title"><?php echo esc_html( $villeda_col['title'] ); ?></p><div class="vl-footer__links"><?php foreach ( $villeda_col['links'] as $villeda_link ) : ?><a href="<?php echo esc_url( $villeda_footer_url( $villeda_link['url'] ) ); ?>"><?php echo esc_html( $villeda_link['label'] ); ?></a><?php endforeach; ?></div></nav>
<?php endforeach; ?>
    </div>
    <div class="vl-footer__legal"><span>© <?php echo esc_html( wp_date( 'Y' ) ); ?> <?php echo esc_html( (string) apply_filters( 'villeda_footer_legal_owner', $villeda_footer['legal']['owner'] ) ); // villeda-core's demo guard sets the demo's own line ?></span><span style="display: flex; gap: 1.5rem; flex-wrap: wrap"><?php foreach ( $villeda_footer['legal']['links'] as $villeda_link ) : ?><a href="<?php echo esc_url( $villeda_footer_url( $villeda_link['url'] ) ); ?>"><?php echo esc_html( $villeda_link['label'] ); ?></a><?php endforeach; ?></span></div>
  </div>
</footer>
