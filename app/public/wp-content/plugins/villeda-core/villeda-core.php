<?php
/**
 * Plugin Name: Villeda Core
 * Description: Tiendas, citas, leads, roles, disponibilidad, API REST y notificaciones de Joyerías Villeda.
 * Version:     0.1.0
 * Author:      Joyerías Villeda
 * Text Domain: villeda-core
 *
 * @package villeda-core
 */

defined( 'ABSPATH' ) || exit;

define( 'VILLEDA_CORE_VERSION', '0.1.0' );
define( 'VILLEDA_CORE_DIR', plugin_dir_path( __FILE__ ) );

foreach ( array( 'helpers', 'post-types', 'store-admin', 'roles', 'availability', 'appointments', 'notifications', 'rest', 'product-meta', 'gateway-visa-link', 'demo-guard' ) as $villeda_core_file ) {
	require_once VILLEDA_CORE_DIR . 'includes/' . $villeda_core_file . '.php';
}
unset( $villeda_core_file );

register_activation_hook( __FILE__, 'villeda_core_activate' );
register_deactivation_hook( __FILE__, 'villeda_core_deactivate' );

/**
 * Activation: post types, roles, the hourly reminder cron, one rewrite flush.
 */
function villeda_core_activate() {
	villeda_core_register_post_types();
	villeda_core_install_roles();
	villeda_core_schedule_cron();
	flush_rewrite_rules();
}

/**
 * Deactivation: clear the cron only. Nothing is deleted (stores, appointments, leads, roles stay).
 */
function villeda_core_deactivate() {
	wp_clear_scheduled_hook( 'villeda_core_send_reminders' );
	flush_rewrite_rules();
}
