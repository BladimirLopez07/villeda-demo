<?php
/**
 * Header content: labels, URLs (paths relative to home_url()), mega-menu columns and feature images.
 * render.php holds the layout. Board links (*.dc.html) are mapped to the HANDOFF §3 URL map.
 *
 * @package villeda
 */

$brands = array( 'Raymond Weil', 'Longines', 'Tissot', 'Movado', 'Skagen', 'Ferragamo', 'Versace', 'Fossil', 'Guess' );

$brand_links = array();
foreach ( $brands as $brand ) {
	$brand_links[] = array(
		'label' => $brand,
		'url'   => '/marca/' . sanitize_title( $brand ) . '/',
	);
}
$brand_links[] = array(
	'label' => 'Ver todas',
	'url'   => '/relojes/',
);

return array(
	'skip'   => array(
		'label'  => 'Saltar al contenido',
		'target' => '#contenido',
	),
	'logo'   => array(
		'url'    => '/',
		'label'  => 'Joyerías Villeda — Inicio',
		'src'    => 'assets/img/logo-ivory.png',
		'alt'    => 'Villeda Joyerías',
		'width'  => 146,
		'height' => 46,
	),

	// Main nav, in board order. `match`: URL path prefixes that make the item current (aria-current="page").
	'items'  => array(
		array(
			'label' => 'Relojes',
			'url'   => '/relojes/',
			'match' => array( '/relojes/', '/marca/' ), // Catalogo, Producto and Marca boards use active="relojes".
			'mega'  => array(
				'columns' => array(
					array(
						'title' => 'Marcas',
						'type'  => 'brands',
						'links' => $brand_links,
					),
					array(
						'title' => 'Categorías',
						'type'  => 'list',
						'links' => array(
							array( 'label' => 'Relojes para hombre', 'url' => '/relojes/?genero=hombre' ),
							array( 'label' => 'Relojes para mujer', 'url' => '/relojes/?genero=mujer' ),
							array( 'label' => 'Automáticos', 'url' => '/relojes/?categoria=automaticos' ),
							array( 'label' => 'Deportivos y de buceo', 'url' => '/relojes/?categoria=deportivos-y-buceo' ),
							array( 'label' => 'Cronógrafos', 'url' => '/relojes/?categoria=cronografos' ),
							array( 'label' => 'Novedades', 'url' => '/relojes/?orden=novedades' ),
						),
					),
					array(
						'title' => 'Por precio',
						'type'  => 'list',
						'links' => array(
							array( 'label' => 'Menos de Q5,000', 'url' => '/relojes/?precio=menos-5000' ),
							array( 'label' => 'Q5,000 – Q15,000', 'url' => '/relojes/?precio=5000-15000' ),
							array( 'label' => 'Q15,000 – Q30,000', 'url' => '/relojes/?precio=15000-30000' ),
							array( 'label' => 'Más de Q30,000', 'url' => '/relojes/?precio=mas-30000' ),
						),
					),
				),
				'feature' => array(
					'url'     => '/agendar-cita/',
					'src'     => 'assets/img/watch-gold-dark-bg.svg',
					'alt'     => 'Reloj automático de caja dorada sobre fondo oscuro',
					'eyebrow' => 'Pruébatelo en tienda',
					'title'   => 'Elige tu reloj y lo tenemos listo para tu visita',
					'link'    => 'Agendar visita',
				),
			),
		),
		array(
			'label' => 'Joyería',
			'url'   => '/joyeria/',
			'match' => array( '/joyeria/' ),
			'mega'  => array(
				'columns' => array(
					array(
						'title' => 'Por material',
						'type'  => 'list',
						'links' => array(
							array( 'label' => 'Oro', 'url' => '/joyeria/oro/' ),
							array( 'label' => 'Plata', 'url' => '/joyeria/plata/' ),
							array( 'label' => 'Diamantes', 'url' => '/joyeria/diamantes/' ),
						),
					),
					array(
						'title' => 'Por pieza',
						'type'  => 'list',
						'links' => array(
							array( 'label' => 'Anillos', 'url' => '/joyeria/?pieza=anillos' ),
							array( 'label' => 'Cadenas y dijes', 'url' => '/joyeria/?pieza=cadenas-y-dijes' ),
							array( 'label' => 'Aretes', 'url' => '/joyeria/?pieza=aretes' ),
							array( 'label' => 'Pulseras', 'url' => '/joyeria/?pieza=pulseras' ),
						),
					),
					array(
						'title' => 'Regalos',
						'type'  => 'list',
						'links' => array(
							array( 'label' => 'Para ella', 'url' => '/regalos/?para=ella' ),
							array( 'label' => 'Para él', 'url' => '/regalos/?para=el' ),
							array( 'label' => 'Menos de Q5,000', 'url' => '/regalos/?precio=menos-5000' ),
						),
					),
				),
				'feature' => array(
					'url'     => '/joyeria/',
					'src'     => 'assets/img/chain-ring-gold-set.svg',
					'alt'     => 'Cadena de oro con anillo de diamante',
					'eyebrow' => 'Oro 18K',
					'title'   => 'Piezas para heredar',
					'link'    => 'Ver colección',
				),
			),
		),
		array(
			'label' => 'Boda',
			'url'   => '/boda-y-compromiso/',
			'match' => array( '/boda-y-compromiso/' ),
		),
		array(
			'label' => 'Tiendas',
			'url'   => '/tiendas/',
			'match' => array( '/tiendas/' ),
		),
		array(
			'label' => 'Historia',
			'url'   => '/nuestra-historia/',
			'match' => array( '/nuestra-historia/' ),
		),
	),

	// Icon links (right side). `count`: key in the villeda_header_counts filter; label gets ", N <unit>" when N > 0.
	'tools'  => array(
		array(
			'key'   => 'search',
			'label' => 'Buscar',
			'url'   => '/?s=',
		),
		array(
			'key'     => 'account',
			'label'   => 'Mi cuenta',
			'url'     => '/mi-cuenta/',
			'hide_sm' => true,
		),
		array(
			'key'     => 'wishlist',
			'label'   => 'Lista de deseos',
			'url'     => '/mi-cuenta/lista-de-deseos/',
			'hide_sm' => true,
			'count'   => 'wishlist',
			'unit'    => array( 'pieza', 'piezas' ),
		),
		array(
			'key'   => 'cart',
			'label' => 'Carrito',
			'url'   => '/carrito/',
			'count' => 'cart',
			'unit'  => array( 'producto', 'productos' ),
		),
	),
	'cta'    => array(
		'label' => 'Agendar visita',
		'url'   => '/agendar-cita/',
	),

	// Mobile menu (burger), in board order.
	'mobile' => array(
		'search_placeholder' => 'Buscar marca, referencia o pieza',
		'groups'             => array(
			array(
				'label' => 'Relojes',
				'links' => array(
					array( 'label' => 'Hombre', 'url' => '/relojes/?genero=hombre' ),
					array( 'label' => 'Mujer', 'url' => '/relojes/?genero=mujer' ),
					array( 'label' => 'Automáticos', 'url' => '/relojes/?categoria=automaticos' ),
					array( 'label' => 'Por marca', 'url' => '/relojes/' ),
					array( 'label' => 'Por precio', 'url' => '/relojes/' ),
				),
			),
			array(
				'label' => 'Joyería',
				'links' => array(
					array( 'label' => 'Oro', 'url' => '/joyeria/oro/' ),
					array( 'label' => 'Plata', 'url' => '/joyeria/plata/' ),
					array( 'label' => 'Diamantes', 'url' => '/joyeria/diamantes/' ),
				),
			),
			array(
				'label' => 'Boda',
				'links' => array(
					array( 'label' => 'Anillos de compromiso', 'url' => '/boda-y-compromiso/' ),
					array( 'label' => 'Argollas de matrimonio', 'url' => '/boda-y-compromiso/' ),
					array( 'label' => 'Cita privada', 'url' => '/boda-y-compromiso/' ),
				),
			),
			array(
				'label' => 'Tiendas',
				'links' => array(
					array( 'label' => 'Sucursales y horarios', 'url' => '/tiendas/' ),
					array( 'label' => 'Agendar visita', 'url' => '/agendar-cita/' ),
					array( 'label' => 'Servicios', 'url' => '/servicios/' ),
				),
			),
			array(
				'label' => 'Historia',
				'links' => array(
					array( 'label' => 'Nuestra historia', 'url' => '/nuestra-historia/' ),
					array( 'label' => 'Regalos', 'url' => '/regalos/' ),
					array( 'label' => 'Preguntas frecuentes', 'url' => '/preguntas-frecuentes/' ),
				),
			),
		),
		'actions'            => array(
			array( 'label' => 'Agendar visita', 'url' => '/agendar-cita/', 'class' => 'vl-btn vl-btn--light' ),
			array( 'label' => 'Mi cuenta', 'url' => '/mi-cuenta/', 'class' => 'vl-btn vl-btn--ghost' ),
		),
	),
);
