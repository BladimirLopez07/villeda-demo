<?php
/**
 * Catalog model for /relojes/ (blocks/catalogo): reads the filter state from the URL, queries WooCommerce and builds the
 * facet lists and active chips. Everything is a GET parameter, so filtering works without JavaScript, links can be shared
 * and the step-1 header links (?genero=hombre, ?categoria=cronografos, ?precio=menos-5000, ?orden=novedades) land on
 * the right view.
 *
 * Parameters (each list also accepts a single value or a comma-separated one):
 *   marca[]     pa_marca term slugs          genero[]  hombre|mujer (product_cat)
 *   categoria[] style product_cat slugs      precio    menos-5000|5000-15000|15000-30000|mas-30000
 *   pmin, pmax  price bounds ("Q 5,000" ok)   orden     rel|asc|desc|new (novedades = new)
 *   q           search (name, SKU, brand)     pagina    1.. (12 more watches per page)
 *
 * @package villeda
 */

const VILLEDA_CATALOG_PER_PAGE = 12;

/**
 * Price buckets used by the header links and the "Menos de Q5,000" chip: [min, max) in quetzales, null = open.
 *
 * @return array<string, array{0: ?int, 1: ?int, 2: string}>
 */
function villeda_catalog_price_buckets() {
	return array(
		'menos-5000'  => array( null, 5000, 'Menos de Q5,000' ),
		'5000-15000'  => array( 5000, 15000, 'Q5,000 – Q15,000' ),
		'15000-30000' => array( 15000, 30000, 'Q15,000 – Q30,000' ),
		'mas-30000'   => array( 30000, null, 'Más de Q30,000' ),
	);
}

/**
 * A list parameter from the query string, sanitised to slugs.
 *
 * @param string $key Parameter name.
 * @return string[]
 */
function villeda_catalog_list_param( $key ) {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only catalog filters.
	$raw = isset( $_GET[ $key ] ) ? wp_unslash( $_GET[ $key ] ) : array();
	$raw = is_array( $raw ) ? $raw : explode( ',', (string) $raw );
	return array_values( array_unique( array_filter( array_map( 'sanitize_title', array_map( 'strval', $raw ) ) ) ) );
}

/**
 * Whole quetzales from a price field ("Q 54,000" -> 54000), or null when empty.
 *
 * @param string $key Parameter name.
 * @return int|null
 */
function villeda_catalog_price_param( $key ) {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only catalog filters.
	$raw    = isset( $_GET[ $key ] ) ? (string) wp_unslash( $_GET[ $key ] ) : '';
	$digits = preg_replace( '/[^0-9]/', '', preg_replace( '/[.,]\d{1,2}$/', '', trim( $raw ) ) );
	return '' === $digits ? null : (int) $digits;
}

/**
 * Highest catalog price rounded up to the next thousand (the default of the "max" field; the board shows Q 54,000).
 *
 * @return int
 */
function villeda_catalog_price_ceiling() {
	global $wpdb;
	$max = (float) $wpdb->get_var( "SELECT MAX(max_price) FROM {$wpdb->prefix}wc_product_meta_lookup" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	return max( 1000, (int) ( ceil( $max / 1000 ) * 1000 ) );
}

/**
 * The current filter state.
 *
 * @return array
 */
function villeda_catalog_state() {
	// phpcs:disable WordPress.Security.NonceVerification.Recommended -- read-only catalog filters.
	$orden = isset( $_GET['orden'] ) ? sanitize_key( wp_unslash( $_GET['orden'] ) ) : 'rel';
	$orden = 'novedades' === $orden ? 'new' : $orden;
	$precio = isset( $_GET['precio'] ) ? sanitize_title( wp_unslash( $_GET['precio'] ) ) : '';
	$state  = array(
		'marca'     => villeda_catalog_list_param( 'marca' ),
		'genero'    => array_values( array_intersect( villeda_catalog_list_param( 'genero' ), array( 'hombre', 'mujer' ) ) ),
		'categoria' => villeda_catalog_list_param( 'categoria' ),
		'precio'    => isset( villeda_catalog_price_buckets()[ $precio ] ) ? $precio : '',
		'pmin'      => villeda_catalog_price_param( 'pmin' ),
		'pmax'      => villeda_catalog_price_param( 'pmax' ),
		'orden'     => in_array( $orden, array( 'rel', 'asc', 'desc', 'new' ), true ) ? $orden : 'rel',
		'q'         => isset( $_GET['q'] ) ? sanitize_text_field( wp_unslash( $_GET['q'] ) ) : '',
		'pagina'    => isset( $_GET['pagina'] ) ? max( 1, absint( $_GET['pagina'] ) ) : 1,
	);
	// phpcs:enable
	// A product category archive (/product-category/…) presets its own category.
	if ( function_exists( 'is_product_category' ) && is_product_category() ) {
		$term = get_queried_object();
		if ( $term && ! empty( $term->slug ) && 'relojes' !== $term->slug ) {
			$key = in_array( $term->slug, array( 'hombre', 'mujer' ), true ) ? 'genero' : 'categoria';
			$state[ $key ] = array_values( array_unique( array_merge( $state[ $key ], array( $term->slug ) ) ) );
		}
	}
	$ceiling = villeda_catalog_price_ceiling();
	if ( 0 === $state['pmin'] ) {
		$state['pmin'] = null; // "Q 0" is no lower bound.
	}
	if ( null !== $state['pmax'] && $state['pmax'] >= $ceiling ) {
		$state['pmax'] = null; // the default maximum is no upper bound.
	}
	$state['ceiling'] = $ceiling;
	return $state;
}

/**
 * Product IDs matching a search in names/content, SKUs and brand names.
 *
 * @param string $q Search text.
 * @return int[]
 */
function villeda_catalog_search_ids( $q ) {
	$store = WC_Data_Store::load( 'product' );
	$ids   = array_map( 'intval', (array) $store->search_products( $q, '', false, true ) );
	$terms = get_terms( array( 'taxonomy' => 'pa_marca', 'name__like' => $q, 'fields' => 'ids', 'hide_empty' => true ) );
	if ( ! is_wp_error( $terms ) && $terms ) {
		$ids = array_merge( $ids, array_map( 'intval', get_objects_in_term( $terms, 'pa_marca' ) ) );
	}
	return array_values( array_unique( array_filter( $ids ) ) );
}

/**
 * Run the catalog query for a state.
 *
 * @param array $state From villeda_catalog_state().
 * @return array{products: WC_Product[], total: int, shown: int}
 */
function villeda_catalog_query( $state ) {
	$tax = array( 'relation' => 'AND' );
	$tax[] = array( 'taxonomy' => 'product_cat', 'field' => 'slug', 'terms' => array( 'relojes' ), 'include_children' => true );
	if ( $state['marca'] ) {
		$tax[] = array( 'taxonomy' => 'pa_marca', 'field' => 'slug', 'terms' => $state['marca'] );
	}
	foreach ( array( 'genero', 'categoria' ) as $key ) {
		if ( $state[ $key ] ) {
			$tax[] = array( 'taxonomy' => 'product_cat', 'field' => 'slug', 'terms' => $state[ $key ], 'include_children' => false );
		}
	}
	$min = $state['pmin'];
	$max = $state['pmax'];
	if ( $state['precio'] ) {
		list( $bmin, $bmax ) = villeda_catalog_price_buckets()[ $state['precio'] ];
		$min = null === $bmin ? $min : max( (int) $min, $bmin );
		$max = null === $bmax ? $max : ( null === $max ? $bmax : min( $max, $bmax ) );
	}
	$meta = array();
	if ( null !== $min ) {
		$meta[] = array( 'key' => '_price', 'value' => $min, 'compare' => '>=', 'type' => 'NUMERIC' );
	}
	if ( null !== $max ) {
		$meta[] = array( 'key' => '_price', 'value' => $max, 'compare' => '<', 'type' => 'NUMERIC' );
	}
	$order = array(
		'rel'  => array( 'orderby' => array( 'menu_order' => 'ASC', 'title' => 'ASC' ) ),
		'asc'  => array( 'orderby' => 'meta_value_num', 'meta_key' => '_price', 'order' => 'ASC' ),
		'desc' => array( 'orderby' => 'meta_value_num', 'meta_key' => '_price', 'order' => 'DESC' ),
		'new'  => array( 'orderby' => 'date', 'order' => 'DESC' ),
	)[ $state['orden'] ];
	$args = array_merge(
		array(
			'post_type'      => 'product',
			'post_status'    => 'publish',
			'posts_per_page' => VILLEDA_CATALOG_PER_PAGE * $state['pagina'],
			'tax_query'      => $tax, // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_query'     => $meta, // phpcs:ignore WordPress.DB.SlowDBQuery
			'no_found_rows'  => false,
		),
		$order
	);
	if ( '' !== $state['q'] ) {
		$args['post__in'] = villeda_catalog_search_ids( $state['q'] ) ?: array( 0 );
	}
	$query    = new WP_Query( $args );
	$products = array_values( array_filter( array_map( 'wc_get_product', $query->posts ) ) );
	return array( 'products' => $products, 'total' => (int) $query->found_posts, 'shown' => count( $products ) );
}

/**
 * /relojes/ URL for a state (empty values dropped; pagina reset unless given).
 *
 * @param array $state State (only the URL keys are used).
 * @return string
 */
function villeda_catalog_url( $state ) {
	$args = array();
	foreach ( array( 'marca', 'genero', 'categoria' ) as $key ) {
		if ( ! empty( $state[ $key ] ) ) {
			$args[ $key ] = implode( ',', $state[ $key ] );
		}
	}
	foreach ( array( 'precio', 'q' ) as $key ) {
		if ( isset( $state[ $key ] ) && '' !== $state[ $key ] ) {
			$args[ $key ] = $state[ $key ];
		}
	}
	foreach ( array( 'pmin', 'pmax' ) as $key ) {
		if ( isset( $state[ $key ] ) && null !== $state[ $key ] ) {
			$args[ $key ] = (int) $state[ $key ];
		}
	}
	if ( ! empty( $state['orden'] ) && 'rel' !== $state['orden'] ) {
		$args['orden'] = $state['orden'];
	}
	if ( ! empty( $state['pagina'] ) && $state['pagina'] > 1 ) {
		$args['pagina'] = (int) $state['pagina'];
	}
	$base = function_exists( 'wc_get_page_permalink' ) ? wc_get_page_permalink( 'shop' ) : home_url( '/relojes/' );
	return add_query_arg( array_map( 'rawurlencode', $args ), $base );
}

/**
 * Facet options: terms with published watches, with counts.
 *
 * @return array{marca: array, genero: array, categoria: array}
 */
function villeda_catalog_facets() {
	$opts = function ( $terms ) {
		$out = array();
		foreach ( is_wp_error( $terms ) ? array() : $terms as $t ) {
			$out[] = array( 'slug' => $t->slug, 'label' => $t->name, 'n' => (int) $t->count );
		}
		return $out;
	};
	$relojes = get_term_by( 'slug', 'relojes', 'product_cat' );
	$genders = get_terms( array( 'taxonomy' => 'product_cat', 'slug' => array( 'hombre', 'mujer' ), 'hide_empty' => false, 'orderby' => 'slug' ) );
	$styles  = $relojes ? get_terms( array( 'taxonomy' => 'product_cat', 'parent' => $relojes->term_id, 'hide_empty' => true, 'exclude' => is_wp_error( $genders ) ? array() : wp_list_pluck( $genders, 'term_id' ), 'orderby' => 'term_id' ) ) : array();
	return array(
		'marca'     => $opts( get_terms( array( 'taxonomy' => 'pa_marca', 'hide_empty' => true, 'orderby' => 'term_id' ) ) ),
		'genero'    => $opts( $genders ),
		'categoria' => $opts( $styles ),
	);
}

/**
 * Active filter chips: label and the URL without that filter.
 *
 * @param array $state  State.
 * @param array $facets From villeda_catalog_facets().
 * @return array<int, array{label: string, url: string}>
 */
function villeda_catalog_chips( $state, $facets ) {
	$chips = array();
	foreach ( array( 'marca', 'genero', 'categoria' ) as $key ) {
		$labels = wp_list_pluck( $facets[ $key ], 'label', 'slug' );
		foreach ( $state[ $key ] as $slug ) {
			$next         = $state;
			$next[ $key ] = array_values( array_diff( $state[ $key ], array( $slug ) ) );
			$chips[]      = array( 'label' => $labels[ $slug ] ?? $slug, 'url' => villeda_catalog_url( $next ) );
		}
	}
	if ( $state['precio'] ) {
		$chips[] = array( 'label' => villeda_catalog_price_buckets()[ $state['precio'] ][2], 'url' => villeda_catalog_url( array_merge( $state, array( 'precio' => '' ) ) ) );
	}
	if ( null !== $state['pmin'] || null !== $state['pmax'] ) {
		$label   = 'Q' . number_format( (int) $state['pmin'] ) . ' – Q' . number_format( null === $state['pmax'] ? $state['ceiling'] : $state['pmax'] );
		$chips[] = array( 'label' => $label, 'url' => villeda_catalog_url( array_merge( $state, array( 'pmin' => null, 'pmax' => null ) ) ) );
	}
	return $chips;
}

add_action( 'rest_api_init', 'villeda_catalog_rest' );

/**
 * GET /wp-json/villeda/v1/sugerencias?q=… — up to 4 watches (category relojes only: showcase jewelry never shows here) for the catalog search box (brand, name, SKU), as on the
 * Catalogo board. Read-only and public: it returns what the catalog page already shows.
 */
function villeda_catalog_rest() {
	register_rest_route(
		'villeda/v1',
		'/sugerencias',
		array(
			'methods'             => 'GET',
			'permission_callback' => '__return_true',
			'args'                => array( 'q' => array( 'type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field' ) ),
			'callback'            => function ( WP_REST_Request $req ) {
				$q = trim( (string) $req['q'] );
				if ( mb_strlen( $q ) < 2 ) {
					return array();
				}
				$ids = villeda_catalog_search_ids( $q );
				if ( ! $ids ) {
					return array();
				}
				$products = wc_get_products( array( 'include' => $ids, 'status' => 'publish', 'category' => array( 'relojes' ), 'limit' => 4, 'orderby' => 'menu_order', 'order' => 'ASC' ) );
				$out      = array();
				foreach ( $products as $p ) {
					$img   = $p->get_image_id();
					$out[] = array(
						'id'    => $p->get_id(),
						'brand' => villeda_product_brand( $p->get_id() ),
						'title' => $p->get_name(),
						'ref'   => $p->get_sku(),
						'price' => number_format( (float) $p->get_price(), 2 ),
						'img'   => $img ? (string) wp_get_attachment_image_url( $img, 'thumbnail' ) : '',
						'url'   => get_permalink( $p->get_id() ),
					);
				}
				return $out;
			},
		)
	);
}

add_action( 'rest_api_init', 'villeda_catalog_assistant_rest' );

/**
 * GET /wp-json/villeda/v1/relojes — the assistant's watch results (blocks/dock-movil). Same catalog model as /relojes/
 * (villeda_catalog_query): published watches of the category relojes that are visible in the catalog. Read-only, public
 * (what the catalog page already shows).
 *
 *   genero  hombre|mujer   marca  pa_marca slug   pmin, pmax  quetzales ([pmin, pmax))   offset, limit (default 3, up to 12)
 *
 * Returns { items, total, marcas (brands with such watches), catalogo (the /relojes/ URL with the same filters) }. Each item
 * has the stores where it is available (`stores`: slugs, or null = every store) and whether it can be bought online.
 */
function villeda_catalog_assistant_rest() {
	register_rest_route(
		'villeda/v1',
		'/relojes',
		array(
			'methods'             => 'GET',
			'permission_callback' => '__return_true',
			'callback'            => function ( WP_REST_Request $req ) {
				$genero = sanitize_title( (string) $req->get_param( 'genero' ) );
				$marca  = sanitize_title( (string) $req->get_param( 'marca' ) );
				$pmin   = is_numeric( $req->get_param( 'pmin' ) ) ? max( 0, (int) $req->get_param( 'pmin' ) ) : null;
				$pmax   = is_numeric( $req->get_param( 'pmax' ) ) ? max( 0, (int) $req->get_param( 'pmax' ) ) : null;
				$offset = max( 0, (int) $req->get_param( 'offset' ) );
				$limit  = min( 12, max( 1, (int) ( $req->get_param( 'limit' ) ?: 3 ) ) );
				$state  = array(
					'marca'     => $marca ? array( $marca ) : array(),
					'genero'    => in_array( $genero, array( 'hombre', 'mujer' ), true ) ? array( $genero ) : array(),
					'categoria' => array(),
					'precio'    => '',
					'pmin'      => $pmin ? $pmin : null,
					'pmax'      => $pmax,
					'orden'     => 'rel',
					'q'         => '',
					'pagina'    => 100,
				);
				$found = villeda_catalog_query( $state );
				$all   = array_values(
					array_filter(
						$found['products'],
						function ( $p ) {
							return in_array( $p->get_catalog_visibility(), array( 'visible', 'catalog' ), true );
						}
					)
				);
				$slugs = array();
				if ( function_exists( 'villeda_core_rest_stores' ) ) {
					$slugs = wp_list_pluck( (array) villeda_core_rest_stores()->get_data(), 'slug' );
				}
				$items = array();
				foreach ( array_slice( $all, $offset, $limit ) as $p ) {
					$id    = $p->get_id();
					$img   = $p->get_image_id();
					$map   = get_post_meta( $id, '_vl_store_availability', true );
					$where = null;
					if ( is_array( $map ) && $map && function_exists( 'villeda_core_product_store_state' ) ) {
						$where = array_values( array_filter( $slugs, function ( $s ) use ( $id ) {
							return '' !== villeda_core_product_store_state( $id, $s );
						} ) );
					}
					$items[] = array(
						'id'          => $id,
						'brand'       => villeda_product_brand( $id ),
						'title'       => $p->get_name(),
						'sku'         => $p->get_sku(),
						'price'       => (float) $p->get_price(),
						'priceFmt'    => number_format( (float) $p->get_price(), 2 ),
						'img'         => $img ? (string) wp_get_attachment_image_url( $img, 'medium' ) : '',
						'alt'         => $img ? (string) get_post_meta( $img, '_wp_attachment_image_alt', true ) : '',
						'url'         => get_permalink( $id ),
						'purchasable' => $p->is_purchasable() && $p->is_in_stock() && '' !== (string) $p->get_price(),
						'stores'      => $where,
					);
				}
				// Brands that have watches (any filter but the brand's own), for the assistant's brand question.
				$every  = villeda_catalog_query( array_merge( $state, array( 'marca' => array(), 'genero' => array(), 'pmin' => null, 'pmax' => null ) ) );
				$brands = array();
				foreach ( $every['products'] as $p ) {
					if ( ! in_array( $p->get_catalog_visibility(), array( 'visible', 'catalog' ), true ) ) {
						continue;
					}
					foreach ( wp_get_post_terms( $p->get_id(), 'pa_marca' ) as $t ) {
						$brands[ $t->slug ] = $t->name;
					}
				}
				$out = array(
					'items'    => $items,
					'total'    => count( $all ),
					'marcas'   => array_map( function ( $slug, $name ) {
						return array( 'slug' => $slug, 'name' => $name );
					}, array_keys( $brands ), array_values( $brands ) ),
					'catalogo' => villeda_catalog_url( $state ),
				);
				return $out;
			},
		)
	);
}
