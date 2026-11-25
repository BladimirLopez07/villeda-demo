<?php
/**
 * Footer content: brand copy, contact data (HANDOFF §2), social links, nav columns and legal links.
 * URLs starting with "/" are paths relative to home_url(); render.php holds the layout.
 *
 * @package villeda
 */

return array(
	'logo'    => array(
		'src' => 'assets/img/logo-ivory.png',
		'alt' => 'Villeda Joyerías',
	),
	'tagline' => 'Joyería y relojería familiar guatemalteca. 80 años contando historias que se heredan.',
	'contact' => array(
		'hours' => 'Lun – Dom 10:00 – 20:00',
		'phone' => 'PBX (+502) 6671-9200',
		'email' => 'info@joyeriasvilleda.com',
	),
	'social'  => array(
		array( 'key' => 'instagram', 'label' => 'Instagram', 'url' => 'https://www.instagram.com/joyeriasvilleda/' ),
		array( 'key' => 'facebook', 'label' => 'Facebook', 'url' => 'https://www.facebook.com/JoyeriaVilleda/' ),
		array( 'key' => 'tiktok', 'label' => 'TikTok', 'url' => 'https://www.tiktok.com/@joyeriasvilleda' ),
	),
	'columns' => array(
		array(
			'title' => 'Comprar',
			'links' => array(
				array( 'label' => 'Relojes', 'url' => '/relojes/' ),
				array( 'label' => 'Joyería', 'url' => '/joyeria/' ),
				array( 'label' => 'Boda y compromiso', 'url' => '/boda-y-compromiso/' ),
				array( 'label' => 'Regalos', 'url' => '/regalos/' ),
				array( 'label' => 'Marcas', 'url' => '/relojes/' ),
			),
		),
		array(
			'title' => 'Tiendas',
			'links' => array(
				array( 'label' => '7 tiendas y horarios', 'url' => '/tiendas/' ),
				array( 'label' => 'Agendar visita', 'url' => '/agendar-cita/' ),
				array( 'label' => 'Servicios', 'url' => '/servicios/' ),
			),
		),
		array(
			'title' => 'Ayuda',
			'links' => array(
				array( 'label' => 'Preguntas frecuentes', 'url' => '/preguntas-frecuentes/' ),
				array( 'label' => 'Envíos y cambios', 'url' => '/preguntas-frecuentes/' ),
				array( 'label' => 'Contacto', 'url' => '/contacto/' ),
				array( 'label' => 'WhatsApp 5344-4405', 'url' => 'https://wa.me/50253444405?text=Hola%2C%20vengo%20del%20sitio%20web%20de%20Villeda.' ),
			),
		),
		array(
			'title' => 'Villeda',
			'links' => array(
				array( 'label' => 'Nuestra historia', 'url' => '/nuestra-historia/' ),
				array( 'label' => 'Mi cuenta', 'url' => '/mi-cuenta/' ),
				array( 'label' => 'Lista de deseos', 'url' => '/mi-cuenta/lista-de-deseos/' ),
			),
		),
	),
	'legal'   => array(
		'owner' => 'Joyerías Villeda. Todos los derechos reservados.',
		'links' => array(
			array( 'label' => 'Términos y condiciones', 'url' => '#' ),
			array( 'label' => 'Privacidad', 'url' => '#' ),
			array( 'label' => 'Cookies', 'url' => '#' ),
		),
	),
);
