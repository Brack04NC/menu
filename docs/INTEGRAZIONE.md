# Installazione nel sito del ristorante

La soluzione consigliata è una pagina dedicata nello stesso dominio, ad esempio `https://ristorante.it/menu/`. La landing mantiene una voce «Menù» e un pulsante «Consulta il menù». Il QR usa lo stesso indirizzo con `?mode=table`.

## Pagina dedicata

1. Configura il dominio reale e il percorso in `config/site.json`. Quando integri la carta in un sito esistente, imposta `"assetScope": "menu"` per collocare immagini, bundle, PDF e QR sotto il percorso della carta. Esegui la build completa e la verifica della revisione approvata descritta in [CONSEGNA.md](CONSEGNA.md).
2. Con `assetScope:"menu"` copia `dist/menu/` in `/menu/` (o il percorso configurato). La cartella contiene anche le risorse. Se usi la configurazione predefinita, copia anche `dist/assets/` in `/assets/` e controlla i nomi già usati dalla landing prima di unire i file.
3. Se il template costituisce l'intero sito, pubblica tutto il contenuto di `dist/` nella radice. Se esiste già una landing, **non sostituire il suo index.html**.
4. Aggiungi un collegamento normale alla pagina:

```html
<a href="/menu/">Consulta il menù</a>
```

I percorsi delle pagine e delle risorse sono generati dal file di configurazione. Il manifest riporta la posizione dei bundle, e con lo scope della carta riporta anche `assetDirectory`. I nomi logici `assets/…` nella configurazione restano validi in entrambi i casi.

## Modulo nella landing

La build produce `/menu/module.html` e la versione inglese. È un frammento, non una pagina autonoma: contiene il menù, i dati e il riferimento allo script. Gli stili sono confinati a `#lume-menu`, gli eventi del componente sono delegati al suo root e gli ID iniziano con `lm-`.

- Leggi il nome del CSS generato in `dist/asset-manifest.json` e aggiungi il relativo `<link rel="stylesheet">` alla landing.
- Inserisci il frammento HTML come markup nel template del sito. Deve esserci **una sola istanza** con ID `lume-menu` per documento.
- Il layout si adatta alla larghezza della colonna. Il modulo salva filtri e dettaglio nella cronologia del browser senza riscrivere query o ancore della landing. I collegamenti condivisi aprono la pagina dedicata.
- Il frammento contiene un elemento `main`: inseriscilo fuori da un altro `main` oppure adegua la semantica del contenitore nel template d'integrazione.
- Script inseriti tramite `innerHTML` non vengono eseguiti dal browser; un CMS può rimuoverli. In quel caso includi il bundle generato dal template del CMS e inizializza esplicitamente:

```js
const root = document.getElementById('lume-menu');
const payload = JSON.parse(root.nextElementSibling.textContent);
window.LumeMenu.mount(root, payload);
```

Le prove DOM incluse verificano che il modulo mantenga i controlli esterni, il colore di sfondo della landing e il precedente valore di overflow dopo la chiusura dei dettagli. Le finestre native, il tema e il resto della landing vanno verificati con gli stili effettivi del cliente. Le regole del componente non modificano pulsanti o titoli esterni; CSS del sito con `!important` o selettori confliggenti può comunque prevalere. Prezzi e dati sono pubblici nel frammento: non inserirvi credenziali o informazioni riservate.

## Iframe isolato

Usa `embed.html` quando non puoi inserire il componente nel template e pubblichi anche questo file alla radice. Puoi usare direttamente `/menu/?mode=table` quando pubblichi solo il percorso della carta e `/menu/en/?mode=table` per l’inglese.

```html
<iframe
  src="https://ristorante.it/embed.html?mode=table"
  title="Menù del ristorante"
  loading="lazy"
  style="width:100%;height:90vh;height:90dvh;min-height:420px;border:0;border-radius:16px">
</iframe>
<p><a href="https://ristorante.it/menu/">Apri il menù a tutta pagina</a></p>
```

L'altezza è esplicita e lo scorrimento avviene nell'iframe; evita una cornice alta quanto l'intero menù, perché le finestre native si centrerebbero rispetto a quell'altezza. Non è previsto un ridimensionamento automatico tra domini. Prova scorrimento, orientamento, finestre e pulsante Indietro su dispositivi reali. Il dominio che serve il menù deve consentire l'incorporamento dal dominio della landing.

## SEO, cache e sicurezza sul dominio definitivo

`canonical`, hreflang, Restaurant/Menu/MenuItem, anteprima di condivisione e HTML completo sono generati dalla configurazione. Non contengono recensioni o valutazioni inventate. I dati strutturati aggiungono semantica; non promettono rich result. L'indicizzazione è disabilitata nella demo; per il locale reale richiede contenuti approvati e `seo.indexable:true`.

Quando esiste già un sito, **unisci** sitemap e regole robots con quelle della landing: non sovrascriverle con quelle del solo menù. Evita duplicazioni discordanti dell'entità Restaurant presente sul sito; concorda lo stesso identificativo `baseUrl/#restaurant`. Le pagine di stampa e la demo incorporabile non devono essere il bersaglio principale dei motori.

La build cambia il nome di CSS e JavaScript quando cambiano i loro contenuti. Il file `_headers` assegna un anno di cache ai due bundle con hash e richiede la rivalidazione per i file a indirizzo stabile. Pubblica il nuovo albero in modo atomico, mantenendo brevemente i vecchi bundle per le pagine già aperte. Se il dominio ha già distribuito PDF con cache annuale, assegna un nuovo URL ai PDF nei link al momento della correzione, così anche i browser con una copia in cache scaricheranno la versione aggiornata.

Il file `_headers` è un esempio per hosting che lo supportano, **non una garanzia delle intestazioni della pubblicazione Sites**. Sul dominio definitivo verifica:

- HTTPS e redirect HTTP→HTTPS;
- HTML/dati/PDF/QR e immagini: `Cache-Control: no-cache` oppure una durata breve concordata;
- CSS/JS con hash: cache lunga e `immutable`;
- `X-Content-Type-Options: nosniff` e una Referrer-Policy coerente;
- CSP secondo l'installazione. Considera gli script locali, i brevi script inline che inizializzano tema e modalità tavolo, i metadati JSON-LD, i dati del modulo e il comando di stampa. Per una politica restrittiva, verifica le direttive con l'HTML generato ed esegui il collaudo con la stessa politica del sito pubblico.
- `frame-ancestors` o X-Frame-Options coerenti con l'iframe. Per la pagina dedicata puoi limitare l'incorporamento, per l'iframe autorizza esplicitamente la landing.

Il dominio configurato per la demo Cloudflare Pages è `menu.doublen.it`. Per il deploy da GitHub seleziona `main`, nessun preset, comando di build vuoto e `dist` come cartella di output. Esegui la build completa prima del commit e apri una pull request. In GitHub rendi obbligatorio il job `verify` prima del merge su `main`, così Pages riceve una distribuzione che ha superato la CI. Dopo il merge verifica che Pages riporti il commit atteso e individua il deployment precedente per un eventuale ripristino. Aggiungi il dominio personalizzato in Pages, poi collega il CNAME `menu` al nome `pages.dev` assegnato al progetto presso il gestore DNS. Prima di diffondere il link o stampare il QR, verifica HTTPS e l'accesso da una finestra senza account.

Mappe e prenotazioni configurate sono collegamenti esterni. Per il dominio pubblico e la landing ospitante, aggiorna l'informativa in base ai servizi attivi e agli eventuali log di hosting. Tema e preferiti sono locali al dispositivo e cancellabili dal menù. Nella pagina dedicata ricerca ed esclusioni sono nel frammento dell'indirizzo, che le richieste HTTP omettono. Il link copiato dal dettaglio contiene solo l'identificativo del piatto. Gli URL precedenti della pagina dedicata con filtri nella query vengono convertiti dopo il caricamento.
