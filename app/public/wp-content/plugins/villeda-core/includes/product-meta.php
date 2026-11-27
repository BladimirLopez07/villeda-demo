<?php
/**
 * Product meta (HANDOFF §5): _vl_buy_online and _vl_store_availability. Read later by the theme's product page.
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'villeda_core_register_product_meta' );
add_filter( 'default_post_metadata', 'villeda_core_buy_online_default', 10, 5 );

/** Price under which a watch can be bought online by default (a plugin option, Q10,000). */
function villeda_core_buy_online_threshold() {
	return (float) get_option( 'villeda_core_buy_online_threshold', 10000 );
}

/** Register both product meta keys. */
function villeda_core_register_product_meta() {
	register_post_meta(
		'product',
		'_vl_buy_online',
		array(
			'type'              => 'boolean',
			'single'            => true,
			'sanitize_callback' => 'rest_sanitize_boolean',
			'show_in_rest'      => false,
		)
	);
	register_post_meta(
		'product',
		'_vl_store_availability',
		array(
			'type'              => 'object',
			'single'            => true,
			'sanitize_callback' => 'villeda_core_sanitize_store_availability',
			'show_in_rest'      => false,
		)
	);
}

/**
 * When _vl_buy_online was never saved, answer by price: true under the threshold, false at or over it or with no price.
 *
 * @param mixed  $value    Default value.
 * @param int    $post_id  Post ID.
 * @param string $meta_key Meta key.
 * @param bool   $single   Single value.
 * @param string $type     Meta type.
 * @return mixed
 */
function villeda_core_buy_online_default( $value, $post_id, $meta_key, $single, $type ) {
	if ( '_vl_buy_online' !== $meta_key || 'post' !== $type || 'product' !== get_post_type( $post_id ) ) {
		return $value;
	}
	$price = get_post_meta( $post_id, '_price', true );
	$on    = '' !== $price && (float) $price < villeda_core_buy_online_threshold();
	return $single ? $on : array( $on );
}
