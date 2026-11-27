<?php
/**
 * Roles vl_manager and vl_advisor, custom capabilities, and the per-store restriction (enforced in map_meta_cap).
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'villeda_core_maybe_install_roles', 5 );
add_filter( 'map_meta_cap', 'villeda_core_map_meta_cap', 20, 4 );
add_action( 'pre_get_posts', 'villeda_core_limit_admin_list' );

/**
 * Capabilities for one custom post type (`capability_type` array of singular, plural).
 *
 * @param string $singular Singular cap noun.
 * @param string $plural   Plural cap noun.
 * @return string[]
 */
function villeda_core_type_caps( $singular, $plural ) {
	$caps = array();
	foreach ( array( 'edit', 'edit_others', 'publish', 'read_private', 'delete', 'delete_private', 'delete_published', 'delete_others', 'edit_private', 'edit_published' ) as $prefix ) {
		$caps[] = $prefix . '_' . $plural;
	}
	return $caps;
}

/** All plugin capabilities of managers and administrators. */
function villeda_core_manager_caps() {
	return array_merge(
		array( 'read', 'vl_staff', 'vl_manage_all_stores', 'vl_manage_settings' ),
		villeda_core_type_caps( 'vl_store', 'vl_stores' ),
		villeda_core_type_caps( 'vl_appointment', 'vl_appointments' ),
		villeda_core_type_caps( 'vl_lead', 'vl_leads' )
	);
}

/** Advisor capabilities: appointments only; the store restriction narrows them in map_meta_cap. */
function villeda_core_advisor_caps() {
	return array( 'read', 'vl_staff', 'edit_vl_appointments', 'edit_others_vl_appointments', 'edit_published_vl_appointments', 'read_private_vl_appointments' );
}

/**
 * Create or refresh the roles and give the administrator the plugin caps. Idempotent.
 */
function villeda_core_install_roles() {
	remove_role( 'vl_manager' );
	remove_role( 'vl_advisor' );
	add_role( 'vl_manager', 'Gerente Villeda', array_fill_keys( villeda_core_manager_caps(), true ) );
	add_role( 'vl_advisor', 'Asesor Villeda', array_fill_keys( villeda_core_advisor_caps(), true ) );

	$admin = get_role( 'administrator' );
	if ( $admin ) {
		foreach ( villeda_core_manager_caps() as $cap ) {
			$admin->add_cap( $cap );
		}
	}
	update_option( 'villeda_core_roles_version', VILLEDA_CORE_VERSION );
}

/** Refresh roles after a plugin update. */
function villeda_core_maybe_install_roles() {
	if ( get_option( 'villeda_core_roles_version' ) !== VILLEDA_CORE_VERSION ) {
		villeda_core_install_roles();
	}
}

/**
 * Store IDs a user may work with.
 *
 * @param int $user_id User ID (default: the current user).
 * @return int[]|null Null means every store (managers, administrators).
 */
function villeda_core_user_store_ids( $user_id = 0 ) {
	$user_id = $user_id ? (int) $user_id : get_current_user_id();
	if ( ! $user_id ) {
		return array();
	}
	if ( user_can( $user_id, 'vl_manage_all_stores' ) ) {
		return null;
	}
	$ids = get_user_meta( $user_id, 'vl_stores', true );
	return is_array( $ids ) ? array_values( array_filter( array_map( 'absint', $ids ) ) ) : array();
}

/**
 * Whether a user works at a store.
 *
 * @param int $user_id  User ID.
 * @param int $store_id Store ID.
 * @return bool
 */
function villeda_core_user_can_store( $user_id, $store_id ) {
	$ids = villeda_core_user_store_ids( $user_id );
	return null === $ids || in_array( (int) $store_id, $ids, true );
}

/**
 * Server-side store restriction: an advisor's edit/read/delete of an appointment resolves to "do_not_allow" unless the
 * appointment belongs to one of their stores. Advisors never get delete caps at all.
 *
 * @param string[] $caps    Primitive caps.
 * @param string   $cap     Meta cap.
 * @param int      $user_id User ID.
 * @param array    $args    Arguments (the post ID first).
 * @return string[]
 */
function villeda_core_map_meta_cap( $caps, $cap, $user_id, $args ) {
	if ( ! in_array( $cap, array( 'edit_post', 'read_post', 'delete_post' ), true ) || empty( $args[0] ) ) {
		return $caps;
	}
	if ( 'vl_appointment' !== get_post_type( $args[0] ) ) {
		return $caps;
	}
	if ( ! villeda_core_user_can_store( $user_id, (int) get_post_meta( $args[0], 'vl_store_id', true ) ) ) {
		return array( 'do_not_allow' );
	}
	return $caps;
}

/**
 * Admin list screens: an advisor only lists their stores' appointments.
 *
 * @param WP_Query $query Query.
 */
function villeda_core_limit_admin_list( $query ) {
	if ( ! is_admin() || ! $query->is_main_query() || 'vl_appointment' !== $query->get( 'post_type' ) ) {
		return;
	}
	$ids = villeda_core_user_store_ids();
	if ( null === $ids ) {
		return;
	}
	$meta   = (array) $query->get( 'meta_query' );
	$meta[] = array(
		'key'     => 'vl_store_id',
		'value'   => $ids ? $ids : array( 0 ),
		'compare' => 'IN',
		'type'    => 'NUMERIC',
	);
	$query->set( 'meta_query', $meta );
}
