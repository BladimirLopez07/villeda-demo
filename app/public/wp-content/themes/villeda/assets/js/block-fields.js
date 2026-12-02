/**
 * Shared editor script for every dynamic `villeda/*` block that has no editor script of its own.
 *
 * What it does, for each managed block:
 *   - edit = a wp.serverSideRender preview (the same markup as the front end);
 *   - the block sidebar (InspectorControls) gets one field per attribute, generated from the attribute schema;
 *   - save = null (dynamic block, rendered by render.php).
 * No build step: plain JS on the wp.* globals declared as script dependencies in functions.php.
 *
 * HOW IT GETS HOOKED IN
 *   WordPress 7 registers blocks that declare `supports.autoRegister` in JS on its own (ServerSideRender edit +
 *   generic inspector controls labelled with the raw attribute names). This script replaces that edit function through
 *   the `blocks.registerBlockType` filter, and removes the `autoGenerateControl` flag from the attributes so the generic
 *   controls don't appear next to ours. The managed block names come from PHP (villeda_enqueue_block_fields():
 *   villeda/* blocks that are dynamic and have no editor script), in `window.villedaBlockFieldsConfig.blocks`.
 *   The Spanish labels need no extra plumbing: WordPress keeps unknown attribute keys (`vlLabel`, `vlField`, ...) in
 *   the block type it bootstraps to the editor, so the filter sees them in `settings.attributes`.
 *   `window.villedaBlockFields.register(name, { title, attributes })` registers a block type client-side with the same
 *   generators (used by tests/visual/editor.mjs for a temporary block; nothing is shipped).
 *
 * ATTRIBUTE CONVENTIONS (keys added to the attribute in block.json; block.json allows extra keys)
 *   vlLabel   Spanish label of the field. REQUIRED for the attribute to get a sidebar field (attributes without it,
 *             such as className or the header's `variant`, are not shown).
 *   vlField   Optional widget hint (see below).
 *
 *   "type": "string"                          TextControl.
 *   "type": "string", "enum": [...]           SelectControl.
 *   "type": "string", "vlField": "textarea"   TextareaControl.
 *   "type": "string", "vlField": "url"        TextControl type="url".
 *   "type": "number" | "integer"              TextControl type="number".
 *   "type": "boolean"                         ToggleControl.
 *   "type": "object", "vlField": "image"      Image picker (MediaUpload) + alt text. The value is
 *                                             { "id": 0, "url": "", "alt": "" } (default it to that shape).
 *                                             DEFAULT IMAGES (the board's theme images): id 0 and a theme-relative url
 *                                             ("assets/img/x.svg"), no media-library import. render.php resolves it with
 *                                             villeda_block_image_src() (functions.php): id > 0 = attachment URL, a url
 *                                             without a leading "/" or scheme = get_theme_file_uri(), "/..." = home_url().
 *                                             Links use villeda_block_url() (relative "/relojes/" through home_url()).
 *   "type": "array",                          Repeatable panels (add / remove / move up / move down). Each item is an
 *     "vlFields": { key: <attribute-like>, }  object whose sub-fields are described with the same keys as an attribute
 *     "vlItemLabel": "Tarjeta"                (type, vlLabel, vlField, enum, default; images and nesting allowed),
 *                                             "vlItemLabel" names an item in the buttons ("Tarjeta 1", "Añadir Tarjeta").
 *                                             "items.properties" is read instead of "vlFields" when that is absent.
 *                                             "default" must be the array of items (the board's content).
 */
( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var useState = wp.element.useState;
	var c = wp.components;
	var be = wp.blockEditor;

	var config = window.villedaBlockFieldsConfig || {};
	var managed = {};
	( config.blocks || [] ).forEach( function ( name ) {
		managed[ name ] = true;
	} );

	// Default images are theme-relative ("assets/img/x.svg"): the sidebar thumbnail needs the theme URL (PHP: config.themeUri).
	function previewUrl( url ) {
		return /^([a-z][a-z0-9+.-]*:)?\/\/|^\//i.test( url ) ? url : ( config.themeUri || '' ) + url;
	}

	function labelOf( key, def ) {
		return ( def && def.vlLabel ) || key; // sub-fields of an array item may omit it
	}

	function defaultOf( def ) {
		if ( def && def.default !== undefined ) {
			return JSON.parse( JSON.stringify( def.default ) );
		}
		if ( def && def.vlField === 'image' ) {
			return { id: 0, url: '', alt: '' };
		}
		switch ( def && def.type ) {
			case 'boolean':
				return false;
			case 'number':
			case 'integer':
				return 0;
			case 'array':
				return [];
			case 'object':
				return {};
			default:
				return '';
		}
	}

	function subFieldsOf( def ) {
		if ( def.vlFields ) {
			return def.vlFields;
		}
		return ( def.items && def.items.properties ) || {};
	}

	// --- one field (recursive: array items use the same generator) ---------------------------------------------------

	function imageField( key, def, value, onChange ) {
		var label = labelOf( key, def );
		var img = value && typeof value === 'object' ? value : { id: 0, url: '', alt: '' };
		var picker = el(
			be.MediaUploadCheck,
			null,
			el( be.MediaUpload, {
				allowedTypes: [ 'image' ],
				value: img.id || undefined,
				onSelect: function ( media ) {
					onChange( { id: media.id, url: media.url, alt: media.alt || img.alt || '' } );
				},
				render: function ( ref ) {
					return el(
						c.Button,
						{ variant: 'secondary', onClick: ref.open },
						img.url ? 'Reemplazar imagen' : 'Seleccionar imagen'
					);
				},
			} )
		);
		return el(
			'div',
			{ className: 'vl-field vl-field--image', key: key, style: { marginBottom: '16px' } },
			el( 'div', { style: { fontWeight: 500, marginBottom: '8px' } }, label ),
			img.url ? el( 'img', { src: previewUrl( img.url ), alt: '', style: { maxWidth: '100%', maxHeight: '120px', display: 'block', marginBottom: '8px' } } ) : null,
			picker,
			img.url
				? el( c.Button, {
					variant: 'link',
					isDestructive: true,
					style: { marginLeft: '12px' },
					onClick: function () {
						onChange( { id: 0, url: '', alt: '' } );
					},
				}, 'Quitar imagen' )
				: null,
			img.url
				? el( c.TextControl, {
					label: label + ', texto alternativo',
					value: img.alt || '',
					onChange: function ( alt ) {
						onChange( { id: img.id, url: img.url, alt: alt } );
					},
					__nextHasNoMarginBottom: true,
					style: { marginTop: '8px' },
				} )
				: null
		);
	}

	function arrayField( key, def, value, onChange ) {
		return el( ArrayField, { key: key, fieldKey: key, def: def, value: Array.isArray( value ) ? value : [], onChange: onChange } );
	}

	function ArrayField( props ) {
		var def = props.def;
		var items = props.value;
		var subs = subFieldsOf( def );
		var itemLabel = def.vlItemLabel || 'Elemento';
		var openState = useState( {} );
		var open = openState[ 0 ];
		var setOpen = openState[ 1 ];

		function commit( next, nextOpen ) {
			props.onChange( next );
			if ( nextOpen ) {
				setOpen( nextOpen );
			}
		}
		function reorder( from, to ) {
			var next = items.slice();
			next.splice( to, 0, next.splice( from, 1 )[ 0 ] );
			var o = {};
			Object.keys( open ).forEach( function ( k ) {
				var i = +k;
				o[ i === from ? to : ( from < to && i > from && i <= to ? i - 1 : ( from > to && i >= to && i < from ? i + 1 : i ) ) ] = open[ k ];
			} );
			commit( next, o );
		}
		function remove( at ) {
			var o = {};
			Object.keys( open ).forEach( function ( k ) {
				var i = +k;
				if ( i < at ) {
					o[ i ] = open[ k ];
				} else if ( i > at ) {
					o[ i - 1 ] = open[ k ];
				}
			} );
			commit( items.filter( function ( _, i ) {
				return i !== at;
			} ), o );
		}
		function add() {
			var blank = {};
			Object.keys( subs ).forEach( function ( k ) {
				blank[ k ] = defaultOf( subs[ k ] );
			} );
			var o = Object.assign( {}, open );
			o[ items.length ] = true;
			commit( items.concat( [ blank ] ), o );
		}

		return el(
			'div',
			{ className: 'vl-field vl-field--array', style: { marginBottom: '16px' } },
			el( 'div', { style: { fontWeight: 500, marginBottom: '8px' } }, labelOf( props.fieldKey, def ) ),
			items.map( function ( item, i ) {
				var name = itemLabel + ' ' + ( i + 1 );
				var isOpen = !! open[ i ];
				return el(
					'div',
					{ key: i, className: 'vl-field__item', style: { border: '1px solid #ddd', marginBottom: '8px', padding: '8px' } },
					el(
						'div',
						{ style: { display: 'flex', alignItems: 'center', gap: '4px' } },
						el( c.Button, {
							style: { flex: 1, justifyContent: 'flex-start' },
							'aria-expanded': isOpen,
							onClick: function () {
								var o = Object.assign( {}, open );
								o[ i ] = ! isOpen;
								setOpen( o );
							},
						}, name ),
						el( c.Button, { icon: 'arrow-up-alt2', label: 'Subir ' + name, disabled: i === 0, onClick: function () { reorder( i, i - 1 ); } } ),
						el( c.Button, { icon: 'arrow-down-alt2', label: 'Bajar ' + name, disabled: i === items.length - 1, onClick: function () { reorder( i, i + 1 ); } } ),
						el( c.Button, { icon: 'trash', label: 'Quitar ' + name, isDestructive: true, onClick: function () { remove( i ); } } )
					),
					isOpen
						? el( 'div', { style: { marginTop: '8px' } }, Object.keys( subs ).map( function ( k ) {
							return renderField( k, subs[ k ], item ? item[ k ] : undefined, function ( v ) {
								var next = items.slice();
								var copy = Object.assign( {}, next[ i ] );
								copy[ k ] = v;
								next[ i ] = copy;
								props.onChange( next );
							} );
						} ) )
						: null
				);
			} ),
			el( c.Button, { variant: 'secondary', onClick: add }, 'Añadir ' + itemLabel )
		);
	}

	function renderField( key, def, value, onChange ) {
		var label = labelOf( key, def );
		if ( def.vlField === 'image' ) {
			return imageField( key, def, value, onChange );
		}
		if ( def.type === 'array' ) {
			return arrayField( key, def, value, onChange );
		}
		if ( def.type === 'boolean' ) {
			return el( c.ToggleControl, { key: key, label: label, checked: !! value, onChange: onChange, __nextHasNoMarginBottom: true } );
		}
		if ( def.type === 'number' || def.type === 'integer' ) {
			return el( c.TextControl, {
				key: key, label: label, type: 'number', value: value === undefined ? '' : String( value ),
				onChange: function ( v ) {
					onChange( v === '' ? 0 : Number( v ) );
				},
				__nextHasNoMarginBottom: true,
			} );
		}
		if ( def.type === 'string' && Array.isArray( def.enum ) ) {
			return el( c.SelectControl, {
				key: key, label: label, value: value || '', onChange: onChange, __nextHasNoMarginBottom: true,
				options: def.enum.map( function ( o ) {
					return { label: String( o ), value: o };
				} ),
			} );
		}
		if ( def.type === 'string' && def.vlField === 'textarea' ) {
			return el( c.TextareaControl, { key: key, label: label, value: value || '', onChange: onChange, rows: 4, __nextHasNoMarginBottom: true } );
		}
		if ( def.type === 'string' ) {
			return el( c.TextControl, {
				key: key, label: label, value: value || '', onChange: onChange,
				type: def.vlField === 'url' ? 'url' : 'text',
				__nextHasNoMarginBottom: true,
			} );
		}
		return null;
	}

	// --- the edit component ---------------------------------------------------------------------------------------------

	function makeEdit( blockName, attributeDefs ) {
		return function Edit( props ) {
			var blockProps = be.useBlockProps();
			var fields = Object.keys( attributeDefs ).map( function ( key ) {
				var def = attributeDefs[ key ];
				// Only attributes with a Spanish label get a field: that leaves out the ones block supports add (className, ...).
				if ( ! def.vlLabel || def.role === 'local' || def.source ) {
					return null;
				}
				return renderField( key, def, props.attributes[ key ], function ( v ) {
					var patch = {};
					patch[ key ] = v;
					props.setAttributes( patch );
				} );
			} );
			var postId = props.context && props.context.postId;
			return el(
				Fragment,
				null,
				el( be.InspectorControls, null, el( c.PanelBody, { title: 'Contenido', initialOpen: true }, fields ) ),
				el(
					'div',
					blockProps,
					el( wp.serverSideRender, {
						block: blockName,
						attributes: props.attributes,
						// POST: a block with many fields (the assistant's copy, villeda/dock-movil) would overflow the URL of a GET (414).
						httpMethod: 'POST',
						urlQueryArgs: postId ? { post_id: postId } : undefined,
						// Blocks that need a cart, a product or a signed-in client render nothing in the editor.
						EmptyResponsePlaceholder: function () {
							return el( 'p', { className: 'vl-editor-empty', 'data-vl-preview': blockName.split( '/' )[ 1 ] },
								( ( wp.blocks.getBlockType( blockName ) || {} ).title || blockName ) + ' — la vista previa se ve en el sitio. Edita los textos en el panel «Contenido».' );
						},
					} )
				)
			);
		};
	}

	function stripAutoControl( attributes ) {
		var out = {};
		Object.keys( attributes || {} ).forEach( function ( k ) {
			out[ k ] = Object.assign( {}, attributes[ k ] );
			delete out[ k ].autoGenerateControl;
		} );
		return out;
	}

	function withFields( settings, name ) {
		if ( ! managed[ name ] ) {
			return settings;
		}
		var attributes = stripAutoControl( settings.attributes );
		var usesContext = ( settings.usesContext || [] ).indexOf( 'postId' ) === -1 ? ( settings.usesContext || [] ).concat( [ 'postId' ] ) : settings.usesContext;
		return Object.assign( {}, settings, {
			attributes: attributes,
			usesContext: usesContext,
			edit: makeEdit( name, attributes ),
			save: function () {
				return null;
			},
		} );
	}

	wp.hooks.addFilter( 'blocks.registerBlockType', 'villeda/block-fields', withFields );

	window.villedaBlockFields = {
		/**
		 * Register a block type client-side with the generated fields (tests only; real blocks come from block.json).
		 */
		register: function ( name, settings ) {
			managed[ name ] = true;
			return wp.blocks.registerBlockType( name, Object.assign( { apiVersion: 3, category: 'villeda' }, settings ) );
		},
	};
}( window.wp ) );
