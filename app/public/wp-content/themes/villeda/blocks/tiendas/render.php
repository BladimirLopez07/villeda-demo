<?php
/**
 * Tiendas block (villeda/tiendas): the /tiendas/ page from the Tiendas board (design/Tiendas.dc.html): page hero with the
 * zone filter, the list of stores plus the illustrative map, and the visit banner.
 * Stores come from the villeda-core `vl_store` post type (active ones, in menu order): name, zone, address, phones, Waze
 * query, hours per weekday and closed dates. The open-now badge is computed here for the current time in America/Guatemala
 * (the `villeda_now` filter sets the clock in tests, as in blocks/tarjetas-tiendas) so the page is right without JS;
 * view.js recomputes it in the browser from the data-vl-* attributes and drives the zone tabs and the active store.
 * The map pin positions (x/y, % of the illustration) are the board's, by store slug.
 *
 * @package villeda
 *
 * @var array $attributes Block attributes.
 */

if ( ! function_exists( 'villeda_core_store_data' ) ) {
	return;
}

$villeda_em = array( 'em' => array() );
$villeda_a  = $attributes;

// ---- Stores -----------------------------------------------------------------------------------------------------
$villeda_stores = array();
foreach ( get_posts(
	array(
		'post_type'      => 'vl_store',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		'orderby'        => 'menu_order title',
		'order'          => 'ASC',
	)
) as $villeda_post ) {
	$villeda_d = villeda_core_store_data( $villeda_post );
	if ( $villeda_d && $villeda_d['active'] ) {
		$villeda_stores[] = $villeda_d;
	}
}

$villeda_pins = array(
	'oakland-place'         => array( 58, 52 ),
	'galerias-la-pradera'   => array( 64, 44 ),
	'cc-proceres'           => array( 54, 40 ),
	'cc-miraflores'         => array( 30, 46 ),
	'cc-peri-roosevelt'     => array( 20, 34 ),
	'cc-portales'           => array( 78, 16 ),
	'cc-pradera-concepcion' => array( 82, 82 ),
);
$villeda_zone_labels = array( 'Calzada Roosevelt' => 'Roosevelt' ); // Short tab labels, as on the board.

// ---- Clock (America/Guatemala, no DST) ----------------------------------------------------------------------------
$villeda_tz  = new DateTimeZone( 'America/Guatemala' );
$villeda_now = apply_filters( 'villeda_now', new DateTimeImmutable( 'now', $villeda_tz ) ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals -- same filter as blocks/tarjetas-tiendas.
if ( ! $villeda_now instanceof DateTimeInterface ) {
	$villeda_now = new DateTimeImmutable( 'now', $villeda_tz );
}
$villeda_now  = ( new DateTimeImmutable( '@' . $villeda_now->getTimestamp() ) )->setTimezone( $villeda_tz );
$villeda_day  = strtolower( $villeda_now->format( 'D' ) );
$villeda_date = $villeda_now->format( 'Y-m-d' );
$villeda_min  = (int) $villeda_now->format( 'G' ) * 60 + (int) $villeda_now->format( 'i' );

$villeda_to_min = static function ( $hhmm ) {
	return (int) substr( $hhmm, 0, 2 ) * 60 + (int) substr( $hhmm, 3, 2 );
};

/** Next opening time ("HH:MM") for a store from now: later today, else the next open day that is not a closed date. */
$villeda_next_open = static function ( $store ) use ( $villeda_now, $villeda_min, $villeda_to_min ) {
	$days = array( 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun' );
	for ( $i = 0; $i <= 7; $i++ ) {
		$d    = $villeda_now->modify( "+$i day" );
		$h    = $store['hours'][ strtolower( $d->format( 'D' ) ) ] ?? null;
		if ( ! $h || in_array( $d->format( 'Y-m-d' ), $store['closed_dates'], true ) ) {
			continue;
		}
		if ( 0 === $i && $villeda_to_min( $h['open'] ) <= $villeda_min ) {
			continue;
		}
		return $h['open'];
	}
	return '';
};

$villeda_week = static function ( $hours ) {
	$names = array(
		'mon' => 'Lun',
		'tue' => 'Mar',
		'wed' => 'Mié',
		'thu' => 'Jue',
		'fri' => 'Vie',
		'sat' => 'Sáb',
		'sun' => 'Dom',
	);
	$runs  = array();
	foreach ( $names as $key => $label ) {
		$h    = $hours[ $key ] ?? null;
		$sig  = $h ? $h['open'] . ' – ' . $h['close'] : '';
		$last = count( $runs ) - 1;
		if ( $last >= 0 && $runs[ $last ]['sig'] === $sig ) {
			$runs[ $last ]['to'] = $label;
		} else {
			$runs[] = array( 'from' => $label, 'to' => $label, 'sig' => $sig );
		}
	}
	$out = array();
	foreach ( $runs as $r ) {
		if ( '' === $r['sig'] ) {
			continue;
		}
		$out[] = ( $r['from'] === $r['to'] ? $r['from'] : $r['from'] . ' – ' . $r['to'] ) . ' ' . $r['sig'];
	}
	return $out ? implode( ' · ', $out ) : 'Consultar horario';
};

$villeda_items = array();
$villeda_zones = array();
foreach ( $villeda_stores as $villeda_s ) {
	$villeda_h      = $villeda_s['hours'][ $villeda_day ] ?? null;
	$villeda_closed = in_array( $villeda_date, $villeda_s['closed_dates'], true );
	$villeda_isopen = $villeda_h && ! $villeda_closed && $villeda_min >= $villeda_to_min( $villeda_h['open'] ) && $villeda_min < $villeda_to_min( $villeda_h['close'] );
	if ( $villeda_isopen ) {
		$villeda_status = 'Abierto ahora';
		$villeda_today  = 'Hoy ' . $villeda_h['open'] . ' – ' . $villeda_h['close'];
	} elseif ( $villeda_closed || ! $villeda_h ) {
		$villeda_status = 'Cerrado hoy';
		$villeda_today  = 'Hoy cerrado';
	} else {
		$villeda_nx     = $villeda_next_open( $villeda_s );
		$villeda_status = 'Cerrado' . ( $villeda_nx ? ' · abre ' . $villeda_nx : '' );
		$villeda_today  = 'Hoy ' . $villeda_h['open'] . ' – ' . $villeda_h['close'];
	}
	$villeda_sched = array();
	foreach ( $villeda_s['hours'] as $villeda_k => $villeda_v ) {
		$villeda_sched[ $villeda_k ] = array( $villeda_v['open'], $villeda_v['close'] );
	}
	$villeda_items[] = array(
		'store'  => $villeda_s,
		'open'   => (bool) $villeda_isopen,
		'status' => $villeda_status,
		'today'  => $villeda_today,
		'week'   => $villeda_week( $villeda_s['hours'] ),
		'sched'  => wp_json_encode( (object) $villeda_sched ),
		'closed' => wp_json_encode( array_values( (array) $villeda_s['closed_dates'] ) ),
	);
	if ( '' !== $villeda_s['zone'] && ! in_array( $villeda_s['zone'], $villeda_zones, true ) ) {
		$villeda_zones[] = $villeda_s['zone'];
	}
}
$villeda_open_n = count( array_filter( array_column( $villeda_items, 'open' ) ) );
$villeda_total  = count( $villeda_items );
if ( $villeda_open_n === $villeda_total && $villeda_total > 0 ) {
	$villeda_label = 'Abiertas ahora';
} elseif ( 0 === $villeda_open_n ) {
	$villeda_opens = array_filter( array_map( static function ( $i ) use ( $villeda_next_open ) { return $villeda_next_open( $i['store'] ); }, $villeda_items ) );
	$villeda_label = 'Cerradas ahora' . ( $villeda_opens ? ' · abren a las ' . min( $villeda_opens ) : '' );
} else {
	$villeda_label = $villeda_open_n . ' abiertas ahora';
}

$villeda_active = $villeda_items ? $villeda_items[0]['store']['slug'] : '';
$villeda_wrapper = get_block_wrapper_attributes( array( 'data-vl-block' => 'tiendas' ) );
?>
<div <?php echo $villeda_wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes(). ?>>
<section class="vl-page-hero" data-vl-block="hero-pagina">
  <div class="vl-container vl-container--wide vl-page-hero__inner vl-on-dark">
    <nav aria-label="Ruta de navegación"><ol class="vl-breadcrumb"><li><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Inicio</a></li><li aria-current="page">Tiendas</li></ol></nav>
    <h1 class="vl-h1"><?php echo wp_kses( $villeda_a['title'], $villeda_em ); ?></h1>
    <p class="vl-lead"><?php echo esc_html( $villeda_a['lead'] ); ?></p>
    <div class="vl-tabs" role="tablist" aria-label="Filtrar por zona" style="width: 100%" data-vl-zones hidden>
      <button class="vl-tabs__tab" type="button" role="tab" id="vl-zone-all" aria-selected="true" aria-controls="vl-stores-list" data-zone="all">Todas</button>
<?php foreach ( $villeda_zones as $villeda_z ) : ?>
      <button class="vl-tabs__tab" type="button" role="tab" aria-selected="false" tabindex="-1" aria-controls="vl-stores-list" data-zone="<?php echo esc_attr( $villeda_z ); ?>"><?php echo esc_html( $villeda_zone_labels[ $villeda_z ] ?? $villeda_z ); ?></button>
<?php endforeach; ?>
    </div>
  </div>
</section>
<section class="vl-section" style="padding-top: var(--wp--preset--spacing--50)">
  <div class="vl-container vl-container--wide vl-stores-layout">
    <div class="vl-stores-list" id="vl-stores-list">
      <p class="vl-meta" aria-live="polite"><span data-vl-count><?php echo esc_html( $villeda_total ); ?></span> tiendas · <span data-vl-open-label><?php echo esc_html( $villeda_label ); ?></span></p>
<?php foreach ( $villeda_items as $villeda_i ) : ?>
<?php
	$villeda_s    = $villeda_i['store'];
	$villeda_slug = $villeda_s['slug'];
	$villeda_tels = array();
	foreach ( $villeda_s['phones'] as $villeda_p ) {
		$villeda_digits = preg_replace( '/\D+/', '', (string) $villeda_p );
		if ( '' !== $villeda_digits ) {
			$villeda_tels[] = '<a href="' . esc_url( 'tel:+502' . $villeda_digits, array( 'tel' ) ) . '">' . esc_html( $villeda_p ) . '</a>';
		}
	}
	if ( ! $villeda_tels && '' !== $villeda_s['tel'] ) {
		$villeda_tels[] = '<a href="' . esc_url( 'tel:+502' . $villeda_s['tel'], array( 'tel' ) ) . '">' . esc_html( $villeda_s['tel'] ) . '</a>';
	}
	?>
      <article class="vl-store-row<?php echo $villeda_slug === $villeda_active ? ' is-active' : ''; ?>" data-vl-store="<?php echo esc_attr( $villeda_slug ); ?>" data-zone="<?php echo esc_attr( $villeda_s['zone'] ); ?>" data-vl-hours="<?php echo esc_attr( $villeda_i['sched'] ); ?>" data-vl-closed="<?php echo esc_attr( $villeda_i['closed'] ); ?>">
        <div class="vl-stack" style="gap: .5rem">
          <span class="vl-eyebrow"><?php echo esc_html( $villeda_s['zone'] ); ?></span>
          <h2 class="vl-h3"><?php echo esc_html( $villeda_s['name'] ); ?></h2>
          <div class="vl-store-row__meta"><span data-vl-address><?php echo esc_html( $villeda_s['address'] ); ?></span><span><?php echo esc_html( $villeda_i['week'] ); ?></span><?php if ( $villeda_tels ) : ?><span>PBX <?php echo implode( ' · ', $villeda_tels ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each link escaped above. ?></span><?php endif; ?></div>
        </div>
        <span class="<?php echo $villeda_i['open'] ? 'vl-badge vl-badge--open' : 'vl-badge vl-badge--soldout'; ?>" data-vl-store-status><?php echo esc_html( $villeda_i['status'] ); ?></span>
        <div class="vl-store-row__actions"><a class="vl-btn vl-btn--sm" href="<?php echo esc_url( home_url( '/agendar-cita/?tienda=' . $villeda_slug ) ); ?>">Agendar en esta tienda</a><a class="vl-link" href="<?php echo esc_url( 'https://waze.com/ul?q=' . rawurlencode( $villeda_s['waze'] ) . '&navigate=yes' ); ?>" target="_blank" rel="noopener">Cómo llegar con Waze</a></div>
      </article>
<?php endforeach; ?>
    </div>
    <div class="vl-map" role="group" aria-label="Mapa ilustrativo con la ubicación de las tiendas">
      <div class="vl-map__roads" aria-hidden="true"></div>
<?php foreach ( $villeda_items as $villeda_i ) : ?>
<?php
	$villeda_s   = $villeda_i['store'];
	$villeda_xy  = $villeda_pins[ $villeda_s['slug'] ] ?? array( 50, 50 );
	$villeda_on  = $villeda_s['slug'] === $villeda_active;
	?>
      <button type="button" class="vl-map__pin<?php echo $villeda_on ? ' is-active' : ''; ?>" style="left:<?php echo (int) $villeda_xy[0]; ?>%;top:<?php echo (int) $villeda_xy[1]; ?>%" data-vl-pin="<?php echo esc_attr( $villeda_s['slug'] ); ?>" aria-pressed="<?php echo $villeda_on ? 'true' : 'false'; ?>"><svg viewBox="0 0 24 24" stroke-width="1.2" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3" fill="#FAF6F1"/></svg><span><?php echo esc_html( $villeda_s['name'] ); ?></span></button>
<?php endforeach; ?>
      <span class="vl-map__note"><?php echo esc_html( $villeda_a['mapNote'] ); ?></span>
    </div>
  </div>
</section>
<section class="vl-section vl-section--sand" style="padding-block: var(--wp--preset--spacing--60)" data-vl-block="banner-cta-visita">
  <div class="vl-container vl-container--wide">
    <div class="vl-cta-band vl-on-dark"><div class="vl-stack"><p class="vl-eyebrow"><?php echo esc_html( $villeda_a['ctaEyebrow'] ); ?></p><h2 class="vl-h2"><?php echo esc_html( $villeda_a['ctaTitle'] ); ?></h2><p style="color: #CFBFB0"><?php echo esc_html( $villeda_a['ctaText'] ); ?></p></div><a class="vl-btn vl-btn--light" href="<?php echo esc_url( home_url( '/agendar-cita/' ) ); ?>"><?php echo esc_html( $villeda_a['ctaLabel'] ); ?></a></div>
  </div>
</section>
</div>
