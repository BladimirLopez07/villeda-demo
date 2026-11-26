<?php
/**
 * The canonical block list of the page "Inicio", in Home board order (design/Main.dc.html).
 * ONE place: each step-2 task appends its block here. bin/setup/front-page.php writes it to the page and
 * tests/checks/10-home.sh compares the stored content against it.
 *
 * @return string[] Serialized blocks.
 */
return array(
	'<!-- wp:villeda/hero-editorial /-->',
	'<!-- wp:villeda/categorias-visuales /-->',
	'<!-- wp:villeda/carrusel-marcas /-->',
	'<!-- wp:villeda/carrusel-productos /-->',
	'<!-- wp:villeda/banner-cta-visita /-->',
	'<!-- wp:villeda/joyeria-material /-->',
	'<!-- wp:villeda/boda-emocional /-->',
	'<!-- wp:villeda/guia-regalos /-->',
	'<!-- wp:villeda/historia-breve /-->',
	'<!-- wp:villeda/sellos-confianza /-->',
	'<!-- wp:villeda/tarjetas-tiendas /-->',
	'<!-- wp:villeda/visto-en-redes /-->',
	'<!-- wp:villeda/newsletter /-->',
);
