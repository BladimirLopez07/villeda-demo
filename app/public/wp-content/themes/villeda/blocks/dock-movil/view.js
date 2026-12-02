/**
 * villeda/dock-movil — vanilla, no dependencies. Initialised per [data-vl-block="dock-movil"].
 *
 * The chat bubble opens the assistant (boards Chatbot and ChatMobile): a guided state machine, no AI. Every text comes from the
 * block's attributes (data-vl-chat-config, editable in the Site Editor).
 *
 * - Watches: gender -> brand (brands that have watches, from /villeda/v1/relojes) -> price range -> up to 3 watches as cards;
 *   "Ver más opciones" shows the next ones, then the catalog with the same filters; no exact match = near matches (brand
 *   loosened, then price), "Avísame cuando llegue uno así" (asks for an email or WhatsApp in the chat) or an advisor. A chosen
 *   watch: try it in a store (only the stores where it is available), buy it online (adds it to the cart) or ask on WhatsApp.
 * - Joyería and Boda: two or three questions, then the board's WhatsApp message. Tiendas, Agendar visita, Hablar con un asesor.
 * - Typed messages: a keyword reader (reloj, joyería, anillo, compromiso, argollas, tienda, cita, a brand, a gender, a price).
 *   The text itself is sent nowhere; it only reaches a lead as one of its answers.
 * - Every WhatsApp handoff first posts a lead (topic chatbot) to /villeda/v1/leads. The REST nonce is fetched from
 *   /villeda/v1/nonce when a lead is posted, so no page carries one and every page stays cacheable. WhatsApp opens whatever
 *   happens to the post.
 * - Each step and handoff fires a `villeda:chatbot` DOM event (detail.event chatbot_step | chatbot_handoff); nothing is loaded
 *   or sent for tracking.
 * - The conversation is kept in sessionStorage (same tab); "Empezar de nuevo" clears it.
 */
( function () {
	'use strict';

	var KEY = 'villeda:chat';
	var HINT_KEY = 'villeda:chat-hint';
	var DAYS = { Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat', Sun: 'sun' };
	var NET_ERROR = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';
	var WA_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 19.5 5.6 16A7.8 7.8 0 1 1 8.3 18.6l-3.8.9Z"/><path d="M9.3 8.8c.2 2.6 2.4 5 5.2 5.6l1-1.2-1.6-.9-.8.7c-1-.4-2-1.4-2.4-2.4l.7-.8-.9-1.6-1.2.6Z"/></svg>';
	var RANGES = [ { min: null, max: 5000 }, { min: 5000, max: 15000 }, { min: 15000, max: 30000 }, { min: 30000, max: null } ];

	function el( tag, attrs, children ) {
		var n = document.createElement( tag );
		Object.keys( attrs || {} ).forEach( function ( k ) {
			if ( 'text' === k ) {
				n.textContent = attrs[ k ];
			} else if ( 'html' === k ) {
				n.innerHTML = attrs[ k ];
			} else if ( null !== attrs[ k ] && false !== attrs[ k ] ) {
				n.setAttribute( k, attrs[ k ] );
			}
		} );
		( children || [] ).forEach( function ( c ) {
			n.appendChild( c );
		} );
		return n;
	}

	function norm( s ) {
		return String( s ).toLowerCase().normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' );
	}

	function money( n ) {
		return Number( n ).toLocaleString( 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 } );
	}

	function qs( o ) {
		return Object.keys( o ).filter( function ( k ) {
			return null !== o[ k ] && undefined !== o[ k ] && '' !== o[ k ];
		} ).map( function ( k ) {
			return encodeURIComponent( k ) + '=' + encodeURIComponent( o[ k ] );
		} ).join( '&' );
	}

	function guatemalaNow() {
		var parts = new Intl.DateTimeFormat( 'en-US', { timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } ).formatToParts( new Date() );
		var o = {};
		parts.forEach( function ( p ) {
			o[ p.type ] = p.value;
		} );
		return { date: o.year + '-' + o.month + '-' + o.day, day: DAYS[ o.weekday ], min: ( +o.hour % 24 ) * 60 + +o.minute };
	}

	function toMin( hhmm ) {
		return parseInt( hhmm.slice( 0, 2 ), 10 ) * 60 + parseInt( hhmm.slice( 3, 5 ), 10 );
	}

	// Same rule as /tiendas/ (blocks/tiendas): open when today's hours cover now and today is not a closed date.
	function isOpen( store, now ) {
		var h = store.hours && store.hours[ now.day ];
		var closed = ( store.closed || [] ).indexOf( now.date ) !== -1;
		return !! h && ! closed && now.min >= toMin( h.open ) && now.min < toMin( h.close );
	}

	function init( dock ) {
		var bubble = dock.querySelector( '.vl-chat-bubble' );
		var panel = dock.querySelector( '#vl-chat' );
		var cfgNode = dock.querySelector( '[data-vl-chat-config]' );
		if ( ! bubble || ! panel || ! cfgNode ) {
			return;
		}
		var cfg;
		try {
			cfg = JSON.parse( cfgNode.textContent );
		} catch ( e ) {
			return;
		}
		var T = cfg.copy;
		var body = panel.querySelector( '[data-vl-chat-body]' );
		var form = panel.querySelector( '[data-vl-chat-form]' );
		var input = form.querySelector( 'input' );
		var live = panel.querySelector( '[data-vl-chat-live]' );
		var hint = dock.querySelector( '.vl-chat-hint' );
		var reduced = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

		var S = { log: [], ctx: {}, awaiting: null };
		var busy = false; // a bot reply is on its way: chips and the text field wait (aria-busy on the panel, for tests and readers)
		var typingNode = null;
		var timer = 0;
		var memo = {};
		var noncePromise = null;

		// ---- storage -------------------------------------------------------------------------------------------------
		function save() {
			try {
				window.sessionStorage.setItem( KEY, JSON.stringify( S ) );
			} catch ( e ) {}
		}
		function load() {
			try {
				var d = JSON.parse( window.sessionStorage.getItem( KEY ) || 'null' );
				if ( d && Array.isArray( d.log ) && d.log.length ) {
					S = { log: d.log, ctx: d.ctx || {}, awaiting: d.awaiting || null };
					if ( 'user' === S.log[ S.log.length - 1 ].t && S.log.length > 1 ) {
						S.log.pop(); // the page changed before the bot answered: ask again (the earlier chips work again)
					}
					return true;
				}
			} catch ( e ) {}
			return false;
		}

		function setBusy( v ) {
			busy = v;
			panel.setAttribute( 'aria-busy', v ? 'true' : 'false' );
		}

		function emit( event, detail ) {
			var d = { event: event, page: window.location.pathname };
			Object.keys( detail || {} ).forEach( function ( k ) {
				d[ k ] = detail[ k ];
			} );
			dock.dispatchEvent( new CustomEvent( 'villeda:chatbot', { bubbles: true, detail: d } ) );
		}

		// ---- API ---------------------------------------------------------------------------------------------------
		function getJSON( path ) {
			return window.fetch( cfg.api + path, { credentials: 'same-origin' } ).then( function ( r ) {
				if ( ! r.ok ) {
					throw new Error( 'http ' + r.status );
				}
				return r.json();
			} );
		}
		function search( f ) {
			return getJSON( '/relojes?' + qs( { genero: 'hombre' === f.g || 'mujer' === f.g ? f.g : '', marca: f.brandSlug, pmin: f.min, pmax: f.max, offset: f.offset || 0, limit: f.limit || 3 } ) );
		}
		function loadBrands() {
			if ( ! memo.brands ) {
				memo.brands = search( { limit: 1 } ).then( function ( r ) {
					return r.marcas || [];
				} ).catch( function () {
					return [];
				} );
			}
			return memo.brands;
		}
		function loadStores() {
			if ( ! memo.stores ) {
				memo.stores = getJSON( '/stores' ).then( function ( r ) {
					return Array.isArray( r ) ? r : [];
				} ).catch( function () {
					memo.stores = null;
					return [];
				} );
			}
			return memo.stores;
		}
		function getNonce( fresh ) {
			if ( ! noncePromise || fresh ) {
				noncePromise = window.fetch( cfg.api + '/nonce', { credentials: 'same-origin', cache: 'no-store' } ).then( function ( r ) {
					return r.json();
				} ).then( function ( j ) {
					return j.nonce;
				} );
				noncePromise.catch( function () {
					noncePromise = null;
				} );
			}
			return noncePromise;
		}
		// Posts a lead. Resolves { ok, status, body }; never rejects.
		function postLead( body ) {
			function send( retry ) {
				return getNonce( retry ).then( function ( nonce ) {
					return window.fetch( cfg.api + '/leads', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify( body ) } );
				} ).then( function ( r ) {
					return r.json().catch( function () {
						return {};
					} ).then( function ( b ) {
						if ( 403 === r.status && ! retry ) {
							return send( true );
						}
						return { ok: r.ok, status: r.status, body: b || {} };
					} );
				} );
			}
			return send( false ).catch( function () {
				return { ok: false, status: 0, body: {} };
			} );
		}

		// ---- rendering -------------------------------------------------------------------------------------------------
		function lastIndexOfType( t ) {
			for ( var i = S.log.length - 1; i >= 0; i-- ) {
				if ( S.log[ i ].t === t ) {
					return i;
				}
			}
			return -1;
		}
		// Chips and card buttons work only until the visitor answers (a user message after them).
		function active( i ) {
			for ( var j = i + 1; j < S.log.length; j++ ) {
				if ( 'user' === S.log[ j ].t ) {
					return false;
				}
			}
			return true;
		}
		function scroll() {
			body.scrollTop = body.scrollHeight;
		}
		function wa( text ) {
			return cfg.wa + '?text=' + encodeURIComponent( text );
		}

		// The picture shows after the card is placed: keep the newest message in view once it has its height.
		function cardImage( p ) {
			var img = el( 'img', { src: p.img, alt: p.alt || '' } );
			img.addEventListener( 'load', scroll );
			return img;
		}

		function build( e, i ) {
			var on = active( i );
			if ( 'bot' === e.t || 'user' === e.t ) {
				return el( 'p', { 'class': 'vl-chat__msg vl-chat__msg--' + e.t, text: e.text } );
			}
			if ( 'quick' === e.t ) {
				return el( 'div', { 'class': 'vl-chat__quick' }, e.opts.map( function ( o ) {
					if ( o.href ) {
						return el( 'a', { 'class': 'vl-chip', href: o.href, text: o.label } );
					}
					var b = el( 'button', { 'class': 'vl-chip', type: 'button', text: o.label, 'aria-pressed': undefined !== o.pressed ? String( !! o.pressed ) : null, disabled: on ? null : 'disabled' } );
					b.addEventListener( 'click', function () {
						choose( o.act, o.arg, o.label, o.user );
					} );
					return b;
				} ) );
			}
			if ( 'cards' === e.t ) {
				return el( 'div', { 'class': 'vl-chat__cards' }, e.items.map( function ( p ) {
					var pick = el( 'button', { type: 'button', text: T.cardPick, disabled: on ? null : 'disabled' } );
					pick.addEventListener( 'click', function () {
						choose( 'pick', p.id, T.pickedUser.replace( '{reloj}', p.brand + ' ' + p.sku ) );
					} );
					return el( 'article', { 'class': 'vl-chat-card' }, [
						el( 'div', { 'class': 'vl-chat-card__img' }, [ cardImage( p ) ] ),
						el( 'div', { 'class': 'vl-chat-card__body' }, [
							el( 'span', { 'class': 'vl-product-card__brand', text: p.brand } ),
							el( 'b', { text: p.title } ),
							el( 'span', { 'class': 'vl-meta', text: 'Ref. ' + p.sku } ),
							el( 'span', { 'class': 'vl-price', text: 'Q ' + money( p.price ) } )
						] ),
						el( 'div', { 'class': 'vl-chat-card__actions' }, [
							pick,
							el( 'a', { href: p.url, text: T.cardView } ),
							el( 'a', { href: cfg.book + '?' + qs( { producto: p.sku } ), text: T.cardStore } )
						] )
					] );
				} ) );
			}
			if ( 'stores' === e.t ) {
				var now = guatemalaNow();
				return el( 'ul', { 'class': 'vl-chat__stores' }, e.items.map( function ( s ) {
					var open = isOpen( s, now );
					return el( 'li', {}, [
						el( 'span', { text: s.name } ),
						el( 'span', { 'class': open ? 'vl-badge vl-badge--open' : 'vl-badge vl-badge--soldout', text: open ? T.storesOpen : T.storesClosed } )
					] );
				} ) );
			}
			if ( 'handoff' === e.t ) {
				var links = [];
				if ( e.book ) {
					links.push( el( 'a', { 'class': 'vl-btn vl-btn--sm vl-btn--secondary', href: e.book, text: T.btnBook } ) );
				}
				var a = el( 'a', { 'class': 'vl-btn vl-btn--sm', href: wa( e.text ), target: '_blank', rel: 'noopener', html: WA_ICON } );
				a.appendChild( document.createTextNode( e.btn ) );
				a.addEventListener( 'click', function () {
					handoffClicked( e );
				} );
				links.push( a );
				return el( 'div', { 'class': 'vl-chat__handoff' }, [
					el( 'span', { 'class': 'vl-chat__label', text: T.handoffLabel } ),
					el( 'p', { text: '“' + e.text + '”' } ),
					el( 'div', { 'class': 'vl-chat__handoff-actions' }, links )
				] );
			}
			return el( 'span' );
		}

		function renderAll() {
			body.textContent = '';
			S.log.forEach( function ( e, i ) {
				body.appendChild( build( e, i ) );
			} );
			// Earlier chips and card buttons go inert when a later user message exists.
			scroll();
			setPlaceholder();
		}

		// Adds an entry to the log and the screen. Entries before it that wait for an answer are not touched, except that a user
		// message makes the earlier chips inert (refresh).
		function push( e ) {
			S.log.push( e );
			save();
			if ( 'user' === e.t ) {
				refresh();
			}
			body.appendChild( build( e, S.log.length - 1 ) );
			if ( 'bot' === e.t ) {
				live.textContent = e.text;
			}
			if ( 'handoff' === e.t ) {
				getNonce().catch( function () {} ); // ready by the time WhatsApp is clicked
			}
			scroll();
		}
		function refresh() {
			var kids = body.children;
			S.log.forEach( function ( e, i ) {
				if ( ( 'quick' === e.t || 'cards' === e.t ) && ! active( i ) ) {
					Array.prototype.forEach.call( kids[ i ].querySelectorAll( 'button' ), function ( b ) {
						b.disabled = true;
					} );
				}
			} );
		}
		function replaceLast( type, e ) {
			var i = lastIndexOfType( type );
			S.log[ i ] = e;
			save();
			body.replaceChild( build( e, i ), body.children[ i ] );
		}

		function setPlaceholder() {
			input.setAttribute( 'placeholder', 'notify' === S.awaiting ? T.notifyPlaceholder : cfgPlaceholder );
		}
		var cfgPlaceholder = input.getAttribute( 'placeholder' );

		// A bot message after a short "typing" (none with reduced motion). `then` runs once it is on screen.
		function bot( text, then ) {
			setBusy( true );
			clearTimeout( timer );
			function done() {
				if ( typingNode && typingNode.parentNode ) {
					typingNode.parentNode.removeChild( typingNode );
				}
				typingNode = null;
				push( { t: 'bot', text: text } );
				setBusy( false );
				if ( then ) {
					then();
				}
			}
			if ( reduced ) {
				done();
				return;
			}
			typingNode = el( 'span', { 'class': 'vl-chat__typing', role: 'img', 'aria-label': 'Escribiendo' }, [ el( 'i' ), el( 'i' ), el( 'i' ) ] );
			body.appendChild( typingNode );
			scroll();
			timer = setTimeout( done, 650 );
		}
		function quick( opts ) {
			push( { t: 'quick', opts: opts } );
		}
		function say( text ) {
			push( { t: 'user', text: text } );
		}
		function restartOpt() {
			return { label: T.restart, act: 'restart' };
		}
		function menuOpts() {
			return [
				{ label: T.optWatch, act: 'watch' },
				{ label: T.optJewelry, act: 'jewelry' },
				{ label: T.optWedding, act: 'wedding' },
				{ label: T.optStores, act: 'stores' },
				{ label: T.optBook, act: 'book' },
				{ label: T.optAdvisor, act: 'advisor' }
			];
		}
		function welcome() {
			S = { log: [], ctx: {}, awaiting: null };
			clearTimeout( timer );
			setBusy( false );
			typingNode = null;
			body.textContent = '';
			push( { t: 'bot', text: T.greeting } );
			quick( menuOpts() );
			setPlaceholder();
		}

		// ---- handoff and leads ----------------------------------------------------------------------------------------
		// A handoff: the board's message, a link to WhatsApp (and optionally to book). Clicking it posts the lead once; the link
		// itself is never stopped, so WhatsApp opens whatever happens to the post.
		function handoff( text, o ) {
			var c = S.ctx;
			var extra = o.extra || {};
			if ( c.typed && c.typed.length ) {
				extra.escrito = c.typed.join( ' | ' ).slice( 0, 400 );
			}
			push( { t: 'handoff', text: text, btn: o.btn, book: o.book || null, topic: o.topic, tema: o.tema, extra: extra, product: o.product || 0, posted: false } );
		}
		function handoffClicked( e ) {
			emit( 'chatbot_handoff', { step: 'handoff', topic: e.topic, tema: e.tema } );
			if ( e.posted ) {
				return;
			}
			e.posted = true;
			save();
			var answers = { message: e.text, source: 'chatbot', tema: e.tema };
			Object.keys( e.extra ).forEach( function ( k ) {
				answers[ k ] = e.extra[ k ];
			} );
			var body = { topic: 'chatbot', answers: answers, source_page: window.location.href.split( '#' )[ 0 ], website: '' };
			if ( e.product ) {
				body.product_id = e.product;
			}
			postLead( body );
		}

		// ---- the conversation ------------------------------------------------------------------------------------------------
		function choose( act, arg, label, user ) {
			if ( busy ) {
				return;
			}
			emit( 'chatbot_step', { step: act, choice: label } );
			setBusy( false );
			if ( 'restart' === act ) {
				welcome();
				return;
			}
			if ( 'jgift' === act ) { // a toggle: no message, the group is redrawn
				S.ctx.gift = ! S.ctx.gift;
				replaceLast( 'quick', { t: 'quick', opts: budgetOpts() } );
				return;
			}
			var shown = user || label;
			if ( 'jbudget' === act && S.ctx.gift ) {
				shown = label + ' · ' + T.jGift.toLowerCase();
			}
			say( shown );
			setBusy( true ); // every flow ends in bot(), which clears it
			( FLOW[ act ] || function () { setBusy( false ); } )( arg, label );
		}

		var FLOW = {};

		// -- watches
		FLOW.watch = function () {
			S.ctx = { topic: 'watches', typed: S.ctx.typed || [] };
			bot( T.qGender, function () {
				quick( [ { label: T.gMen, act: 'gender', arg: 'hombre' }, { label: T.gWomen, act: 'gender', arg: 'mujer' }, { label: T.gGift, act: 'gender', arg: 'regalo' } ] );
			} );
		};
		FLOW.gender = function ( g ) {
			S.ctx.g = g;
			loadBrands().then( function ( brands ) {
				bot( T.qBrand, function () {
					quick( brands.map( function ( b ) {
						return { label: b.name, act: 'brand', arg: b.slug };
					} ).concat( [ { label: T.brandNone, act: 'brand', arg: '' } ] ) );
				} );
			} );
		};
		FLOW.brand = function ( slug, label ) {
			S.ctx.brandSlug = slug || null;
			S.ctx.brand = slug ? label : null;
			bot( T.qPrice, function () {
				quick( [ T.price1, T.price2, T.price3, T.price4 ].map( function ( l, i ) {
					return { label: l, act: 'price', arg: i };
				} ) );
			} );
		};
		FLOW.price = function ( i, label ) {
			S.ctx.min = RANGES[ i ].min;
			S.ctx.max = RANGES[ i ].max;
			S.ctx.rangeLabel = label;
			results();
		};
		function filters( o ) {
			var c = S.ctx;
			var f = { g: c.g, brandSlug: c.brandSlug, min: c.min, max: c.max, limit: 3, offset: 0 };
			Object.keys( o || {} ).forEach( function ( k ) {
				f[ k ] = o[ k ];
			} );
			return f;
		}
		function more() {
			return { label: T.moreOptions, act: 'more' };
		}
		function advRes() {
			return { label: T.optAdvisor, act: 'advres' };
		}
		function results() {
			search( filters() ).then( function ( r ) {
				if ( r.items.length ) {
					S.ctx.next = r.items.length;
					S.ctx.catalog = r.catalogo;
					bot( T.resultsText, function () {
						push( { t: 'cards', items: r.items } );
						quick( [ more(), advRes() ] );
					} );
				} else {
					near();
				}
			}, function () {
				none();
			} );
		}
		function near() {
			var c = S.ctx;
			var priced = null !== c.min || null !== c.max;
			function show( items ) {
				bot( T.nearText, function () {
					push( { t: 'cards', items: items } );
					quick( [ { label: T.notifyChip, act: 'notify' }, advRes() ] );
				} );
			}
			function loosePrice() {
				if ( ! priced || ! c.g ) {
					return none();
				}
				search( filters( { brandSlug: null, min: null, max: null, limit: 12 } ) ).then( function ( r ) {
					var mid = null !== c.min && null !== c.max ? ( c.min + c.max ) / 2 : null !== c.max ? c.max : c.min;
					var items = r.items.slice().sort( function ( a, b ) {
						return Math.abs( a.price - mid ) - Math.abs( b.price - mid );
					} ).slice( 0, 3 );
					return items.length ? show( items ) : none();
				}, none );
			}
			if ( c.brandSlug ) {
				search( filters( { brandSlug: null } ) ).then( function ( r ) {
					return r.items.length ? show( r.items ) : loosePrice();
				}, none );
			} else {
				loosePrice();
			}
		}
		function none() {
			bot( T.noneText, function () {
				quick( [ { label: T.notifyChip, act: 'notify' }, advRes() ] );
			} );
		}
		FLOW.more = function () {
			var f = filters( { offset: S.ctx.next || 0 } );
			search( f ).then( function ( r ) {
				if ( r.items.length ) {
					S.ctx.next = f.offset + r.items.length;
					bot( T.resultsText, function () {
						push( { t: 'cards', items: r.items } );
						quick( [ more(), advRes() ] );
					} );
				} else {
					bot( T.noMoreText, function () {
						quick( [ { label: T.catalogLink, href: r.catalogo || S.ctx.catalog || new URL( '/relojes/', cfg.stores ).href }, advRes() ] );
					} );
				}
			}, none );
		};
		FLOW.advres = function () {
			bot( T.advisorDone, function () {
				var c = S.ctx;
				var genero = 'hombre' === c.g ? ' de hombre' : 'mujer' === c.g ? ' de mujer' : 'regalo' === c.g ? ' de regalo' : '';
				var marca = c.brand ? T.waBrand.replace( '{marca}', c.brand ) : '';
				var precio = rangeText( c ) ? T.waPrice.replace( '{rango}', rangeText( c ) ) : '';
				handoff( T.waSearch.replace( '{genero}', genero ).replace( '{marca}', marca ).replace( '{precio}', precio ), { btn: T.btnContinue, topic: 'watches', tema: 'reloj', extra: searchAnswers( c ) } );
				quick( [ restartOpt() ] );
			} );
		};
		function rangeText( c ) {
			if ( null === c.min && null === c.max ) {
				return '';
			}
			return c.rangeLabel || rangeLabel( c.min, c.max );
		}
		function rangeLabel( min, max ) {
			var presets = [ T.price1, T.price2, T.price3, T.price4 ];
			for ( var i = 0; i < RANGES.length; i++ ) {
				if ( RANGES[ i ].min === min && RANGES[ i ].max === max ) {
					return presets[ i ];
				}
			}
			var q = function ( n ) {
				return 'Q' + Number( n ).toLocaleString( 'en-US' );
			};
			if ( null !== min && null !== max ) {
				return q( min ) + ' – ' + q( max );
			}
			return null !== max ? 'Menos de ' + q( max ) : 'Más de ' + q( min );
		}
		function searchAnswers( c ) {
			var a = { reloj: 'busqueda' };
			if ( c.g ) {
				a.genero = c.g;
			}
			if ( c.brand ) {
				a.marca = c.brand;
			}
			if ( rangeText( c ) ) {
				a.precio = rangeText( c );
			}
			return a;
		}

		// -- a chosen watch
		function findItem( id ) {
			for ( var i = S.log.length - 1; i >= 0; i-- ) {
				if ( 'cards' === S.log[ i ].t ) {
					for ( var j = 0; j < S.log[ i ].items.length; j++ ) {
						if ( S.log[ i ].items[ j ].id === id ) {
							return S.log[ i ].items[ j ];
						}
					}
				}
			}
			return null;
		}
		FLOW.pick = function ( id ) {
			var w = findItem( id );
			if ( ! w ) {
				return;
			}
			S.ctx.watch = w;
			var opts = [];
			if ( ! w.stores || w.stores.length ) {
				opts.push( { label: T.actTry, act: 'try' } );
			}
			if ( w.purchasable ) {
				opts.push( { label: T.actBuy, act: 'buy' } );
			}
			opts.push( { label: T.actWa, act: 'actwa' } );
			bot( T.pickedBot, function () {
				quick( opts );
			} );
		};
		FLOW.try = function () {
			var w = S.ctx.watch;
			loadStores().then( function ( stores ) {
				var list = stores.filter( function ( s ) {
					return ! w.stores || w.stores.indexOf( s.slug ) !== -1;
				} );
				if ( ! list.length ) {
					return FLOW.actwa();
				}
				bot( T.storeQ, function () {
					quick( list.map( function ( s ) {
						return { label: s.name, act: 'store', arg: s.slug };
					} ) );
				} );
			} );
		};
		FLOW.store = function ( slug, name ) {
			var w = S.ctx.watch;
			S.ctx.store = name;
			bot( T.storeDone, function () {
				handoff( T.waTry.replace( '{reloj}', w.brand + ' ' + w.sku ).replace( '{precio}', money( w.price ) ).replace( '{tienda}', name ), { btn: T.btnConfirm, book: cfg.book + '?' + qs( { producto: w.sku, tienda: slug } ), topic: 'watches', tema: 'reloj', product: w.id, extra: { reloj: w.brand + ' ' + w.sku, tienda: name } } );
				quick( [ restartOpt() ] );
			} );
		};
		FLOW.buy = function () {
			var w = S.ctx.watch;
			bot( T.buyText, function () {
				window.location.href = cfg.cart + ( cfg.cart.indexOf( '?' ) === -1 ? '?' : '&' ) + 'add-to-cart=' + encodeURIComponent( w.id );
			} );
		};
		FLOW.actwa = function () {
			var w = S.ctx.watch;
			bot( T.advisorDone, function () {
				handoff( T.waWatch.replace( '{reloj}', w.brand + ' ' + w.sku ).replace( '{precio}', money( w.price ) ), { btn: T.btnContinue, topic: 'watches', tema: 'reloj', product: w.id, extra: { reloj: w.brand + ' ' + w.sku } } );
				quick( [ restartOpt() ] );
			} );
		};

		// -- notify
		FLOW.notify = function () {
			bot( T.notifyAsk, function () {
				S.awaiting = 'notify';
				save();
				setPlaceholder();
				input.focus();
			} );
		};
		function notifyContact( text ) {
			var v = text.trim();
			var digits = v.replace( /[\s\-().]/g, '' ).replace( /^\+/, '' );
			if ( /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test( v ) ) {
				return { email: v };
			}
			if ( /^\d{8}$/.test( digits ) || /^\d{11,15}$/.test( digits ) ) {
				return { whatsapp: digits };
			}
			return null;
		}
		function submitNotify( text ) {
			var contact = notifyContact( text );
			say( text );
			if ( ! contact ) {
				bot( T.notifyBad );
				return;
			}
			var c = S.ctx;
			var body = { topic: 'notify_search', answers: Object.assign( { source: 'chatbot' }, searchAnswers( c ), c.typed && c.typed.length ? { escrito: c.typed.join( ' | ' ).slice( 0, 400 ) } : {} ), source_page: window.location.href.split( '#' )[ 0 ], website: '' };
			Object.keys( contact ).forEach( function ( k ) {
				body[ k ] = contact[ k ];
			} );
			setBusy( true );
			postLead( body ).then( function ( res ) {
				setBusy( false );
				if ( res.ok ) {
					S.awaiting = null;
					save();
					setPlaceholder();
					emit( 'chatbot_step', { step: 'notify_sent' } );
					bot( T.notifyOk, function () {
						quick( [ advRes(), restartOpt() ] );
					} );
					return;
				}
				var f = ( res.body.data && res.body.data.fields ) || {};
				bot( f.email || f.whatsapp || res.body.message || NET_ERROR );
			} );
		}

		// -- jewelry
		FLOW.jewelry = function () {
			S.ctx = { topic: 'jewelry', typed: S.ctx.typed || [], gift: false };
			bot( T.jIntro, function () {
				quick( [ T.jPiece1, T.jPiece2, T.jPiece3, T.jPiece4 ].map( function ( l ) {
					return { label: l, act: 'jpiece' };
				} ) );
			} );
		};
		FLOW.jpiece = function ( arg, label ) {
			S.ctx.piece = label;
			bot( T.jMetalQ, function () {
				quick( [ T.jMetal1, T.jMetal2, T.jMetal3, T.jMetal4 ].map( function ( l, i ) {
					return { label: l, act: 'jmetal', arg: i };
				} ) );
			} );
		};
		function budgetOpts() {
			var opts = [ { label: T.jGift, act: 'jgift', pressed: !! S.ctx.gift } ];
			[ T.jBudget1, T.jBudget2, T.jBudget3, T.jBudget4 ].forEach( function ( l, i ) {
				opts.push( { label: l, act: 'jbudget', arg: i } );
			} );
			return opts;
		}
		FLOW.jmetal = function ( i, label ) {
			S.ctx.metal = 3 === i ? '' : label;
			bot( T.jBudgetQ, function () {
				quick( budgetOpts() );
			} );
		};
		function spoken( label ) {
			var m;
			if ( ( m = /^Menos de (.+)$/i.exec( label ) ) ) {
				return 'menos de ' + m[ 1 ];
			}
			if ( ( m = /^Más de (.+)$/i.exec( label ) ) ) {
				return 'más de ' + m[ 1 ];
			}
			if ( ( m = /^(Q[\d,.]+)\s*[–-]\s*(Q[\d,.]+)$/.exec( label ) ) ) {
				return m[ 1 ] + ' a ' + m[ 2 ];
			}
			return '';
		}
		FLOW.jbudget = function ( i, label ) {
			var c = S.ctx;
			var sp = 3 === i ? '' : spoken( label );
			bot( T.jDone, function () {
				var text = T.waJewelry
					.replace( '{pieza}', c.piece.toLowerCase() )
					.replace( '{material}', c.metal ? T.waJMetal.replace( '{material}', c.metal.toLowerCase() ) : '' )
					.replace( '{regalo}', c.gift ? T.waJGift : '' )
					.replace( '{presupuesto}', sp ? T.waJBudget.replace( '{rango}', sp ) : '' );
				var extra = { pieza: c.piece };
				if ( c.metal ) {
					extra.material = c.metal;
				}
				if ( c.gift ) {
					extra.regalo = 'si';
				}
				if ( 3 !== i ) {
					extra.presupuesto = label;
				}
				handoff( text, { btn: T.btnContinue, topic: 'jewelry', tema: 'joyeria', extra: extra } );
				quick( [ restartOpt() ] );
			} );
		};

		// -- wedding
		FLOW.wedding = function () {
			S.ctx = { topic: 'wedding', typed: S.ctx.typed || [] };
			bot( T.wIntro, function () {
				quick( [ T.wRing1, T.wRing2, T.wRing3 ].map( function ( l, i ) {
					return { label: l, act: 'wring', arg: i };
				} ) );
			} );
		};
		FLOW.wring = function ( i, label ) {
			S.ctx.ringIdx = i;
			S.ctx.ring = label;
			bot( T.wWhenQ, function () {
				quick( [ T.wWhen1, T.wWhen2, T.wWhen3 ].map( function ( l, j ) {
					return { label: l, act: 'wwhen', arg: j };
				} ) );
			} );
		};
		FLOW.wwhen = function ( j, label ) {
			var c = S.ctx;
			var pieza = 2 === c.ringIdx ? T.wRing1.toLowerCase() + ' y ' + T.wRing2.toLowerCase() : c.ring.toLowerCase();
			bot( T.wDone, function () {
				handoff( T.waWedding.replace( '{pieza}', pieza ).replace( '{cuando}', T[ 'wWhenText' + ( j + 1 ) ] ), { btn: T.btnContinue, topic: 'wedding', tema: 'boda', extra: { pieza: c.ring, cuando: label } } );
				quick( [ restartOpt() ] );
			} );
		};

		// -- stores, booking, advisor
		FLOW.stores = function () {
			loadStores().then( function ( stores ) {
				bot( T.storesText, function () {
					if ( stores.length ) {
						push( { t: 'stores', items: stores.map( function ( s ) {
							return { name: s.name, hours: s.hours, closed: s.closed || [] };
						} ) } );
					}
					quick( [ { label: T.storesLink, href: cfg.stores }, restartOpt() ] );
				} );
			} );
		};
		FLOW.book = function () {
			bot( T.bookText, function () {
				quick( [ { label: T.bookLink, href: cfg.book }, restartOpt() ] );
			} );
		};
		FLOW.advisor = function () {
			S.ctx = { topic: 'advisor', typed: S.ctx.typed || [] };
			bot( T.advisorQ, function () {
				quick( [ T.advTopic1, T.advTopic2, T.advTopic3, T.advTopic4 ].map( function ( l, i ) {
					return { label: l, act: 'advtopic', arg: i };
				} ) );
			} );
		};
		FLOW.advtopic = function ( i, label ) {
			bot( T.advisorDone, function () {
				handoff( T.waAdvisor.replace( '{tema}', label.toLowerCase() ), { btn: T.btnContinue, topic: 'chatbot', tema: [ 'reloj', 'joyeria', 'boda', 'servicio' ][ i ], extra: { consulta: label } } );
				quick( [ restartOpt() ] );
			} );
		};

		// ---- typed messages: a keyword reader -----------------------------------------------------------------------------
		function readPrice( n ) {
			var tokens = n.match( /\d[\d,.]*/g ) || [];
			var vals = tokens.map( function ( t ) {
				return parseInt( t.replace( /[.,]\d{1,2}$/, '' ).replace( /[^\d]/g, '' ), 10 );
			} ).filter( function ( v ) {
				return v >= 100;
			} );
			if ( vals.length >= 2 ) {
				return { min: Math.min( vals[ 0 ], vals[ 1 ] ), max: Math.max( vals[ 0 ], vals[ 1 ] ) };
			}
			if ( 1 === vals.length ) {
				if ( /\b(menos de|hasta|maximo|max|debajo de|menor|no mas de|presupuesto)\b/.test( n ) ) {
					return { min: null, max: vals[ 0 ] };
				}
				if ( /\b(mas de|desde|minimo|a partir de|arriba de|mayor)\b/.test( n ) ) {
					return { min: vals[ 0 ], max: null };
				}
			}
			return null;
		}
		function typed( text ) {
			var c = S.ctx;
			c.typed = ( c.typed || [] ).concat( [ text ] ).slice( -5 );
			say( text );
			setBusy( true );
			emit( 'chatbot_step', { step: 'typed' } );
			var n = norm( text );
			var g = /\b(mujer|dama|senora|para ella)\b/.test( n ) ? 'mujer' : /\b(hombre|caballero|varon|para el)\b/.test( n ) ? 'hombre' : /\bregalo\b/.test( n ) ? 'regalo' : null;
			var price = readPrice( n );
			var watchWord = /\breloj(es)?\b/.test( n );
			loadBrands().then( function ( brands ) {
				var brand = null;
				brands.forEach( function ( b ) {
					if ( ! brand && new RegExp( '(^|[^a-z0-9])' + norm( b.name ).replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) + '([^a-z0-9]|$)' ).test( n ) ) {
						brand = b;
					}
				} );
				if ( brand || g || price || watchWord ) {
					var keep = { typed: S.ctx.typed };
					S.ctx = { topic: 'watches', typed: keep.typed };
					if ( ! brand && ! g && ! price ) {
						bot( T.qGender, function () {
							quick( [ { label: T.gMen, act: 'gender', arg: 'hombre' }, { label: T.gWomen, act: 'gender', arg: 'mujer' }, { label: T.gGift, act: 'gender', arg: 'regalo' } ] );
						} );
						return;
					}
					S.ctx.g = g;
					S.ctx.brandSlug = brand ? brand.slug : null;
					S.ctx.brand = brand ? brand.name : null;
					S.ctx.min = price ? price.min : null;
					S.ctx.max = price ? price.max : null;
					S.ctx.rangeLabel = price ? rangeLabel( price.min, price.max ) : '';
					results();
				} else if ( /anillo|compromiso|argolla|matrimonio/.test( n ) ) {
					FLOW.wedding();
				} else if ( /joyeri|\bjoya/.test( n ) ) {
					FLOW.jewelry();
				} else if ( /tienda|horario|sucursal/.test( n ) ) {
					FLOW.stores();
				} else if ( /\bcita\b|agendar|visita/.test( n ) ) {
					FLOW.book();
				} else {
					bot( T.typedSorry, function () {
						quick( menuOpts() );
					} );
				}
			} );
		}

		form.addEventListener( 'submit', function ( ev ) {
			ev.preventDefault();
			var text = input.value.trim();
			if ( ! text || busy ) {
				return;
			}
			input.value = '';
			if ( 'notify' === S.awaiting ) {
				submitNotify( text );
			} else {
				typed( text );
			}
		} );

		// ---- open, close, hint ----------------------------------------------------------------------------------------
		function fullScreen() {
			return panel.getBoundingClientRect().width >= window.innerWidth - 1;
		}
		function open() {
			if ( ! panel.hidden ) {
				return;
			}
			panel.hidden = false;
			dock.classList.add( 'is-open' );
			bubble.setAttribute( 'aria-expanded', 'true' );
			panel.setAttribute( 'aria-modal', fullScreen() ? 'true' : 'false' );
			dismissHint();
			scroll();
			panel.focus();
			emit( 'chatbot_step', { step: 'open' } );
		}
		function close() {
			if ( panel.hidden ) {
				return;
			}
			panel.hidden = true;
			dock.classList.remove( 'is-open' );
			bubble.setAttribute( 'aria-expanded', 'false' );
			bubble.focus();
		}
		function dismissHint() {
			if ( hint ) {
				hint.hidden = true;
			}
			try {
				window.sessionStorage.setItem( HINT_KEY, '1' );
			} catch ( e ) {}
		}

		bubble.addEventListener( 'click', function () {
			if ( panel.hidden ) {
				open();
			} else {
				close();
			}
		} );
		panel.querySelector( '.vl-chat__close' ).addEventListener( 'click', close );
		panel.querySelector( '.vl-chat__back' ).addEventListener( 'click', close );
		panel.querySelector( '.vl-chat__reset' ).addEventListener( 'click', function () {
			emit( 'chatbot_step', { step: 'restart' } );
			welcome();
		} );
		document.addEventListener( 'keydown', function ( ev ) {
			if ( panel.hidden ) {
				return;
			}
			if ( 'Escape' === ev.key && ! ev.defaultPrevented ) {
				close();
				return;
			}
			if ( 'Tab' === ev.key && fullScreen() ) { // the full-screen layout covers the page: keep the focus inside
				var f = Array.prototype.filter.call( panel.querySelectorAll( 'a[href], button:not([disabled]), input' ), function ( n ) {
					return n.offsetParent !== null;
				} );
				if ( ! f.length ) {
					return;
				}
				var first = f[ 0 ];
				var last = f[ f.length - 1 ];
				if ( ev.shiftKey && ( document.activeElement === first || document.activeElement === panel ) ) {
					ev.preventDefault();
					last.focus();
				} else if ( ! ev.shiftKey && document.activeElement === last ) {
					ev.preventDefault();
					first.focus();
				}
			}
		} );
		if ( hint ) {
			var x = hint.querySelector( '.vl-chat-hint__close' );
			if ( x ) {
				x.addEventListener( 'click', dismissHint );
			}
			try {
				if ( window.sessionStorage.getItem( HINT_KEY ) ) {
					hint.hidden = true;
				}
			} catch ( e ) {}
		}

		// ---- start -----------------------------------------------------------------------------------------------------------
		if ( load() ) {
			body.classList.add( 'is-restored' );
			renderAll();
		} else {
			welcome();
		}
	}

	Array.prototype.forEach.call( document.querySelectorAll( '[data-vl-block="dock-movil"]' ), init );
}() );
