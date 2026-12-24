# Shipyard: regole di design

Riferimento unico per l'interfaccia di Shipyard (Electron, React, Tailwind, shadcn/ui). **Sostituisce ogni versione precedente.** Aspetto e comportamento sono in `prototype.html`, le immagini in `screens/`. Se prototipo e regole non coincidono, chiedi: non scegliere in silenzio.

**Dopo il prototipo** il comportamento è cambiato: niente server, costi dentro i progetti, repository facoltativa. Queste regole sono aggiornate; `prototype.html` e `screens/` mostrano ancora la pagina Servers e valgono solo per l'aspetto. L'elenco delle differenze è in fondo a `docs/SPEC.md`.

Il prototipo è un riferimento visivo con dati inventati: non copiarne il codice.

## 1. L'idea

1. **Elenco a sinistra, una cosa sola a destra.** Vale per ogni pagina.
2. **Prima il verdetto, a parole.** "Working normally", "Down for 23 minutes", "Credit runs out on 14 March". Sotto, una frase che dice perché.
3. **La linea.** È l'elemento che rende unica l'app: va dal PC a Internet al progetto e si interrompe dove sta il guasto. La stessa linea mostra l'avanzamento di un progetto non ancora online, fino a quando basta il credito e i passi del primo avvio.
4. **Il colore compare solo se dice qualcosa.** Il resto è bianco, grigio e nero.
5. **Shipyard mostra soltanto.** I pulsanti aprono indirizzi nel browser.

## 2. Spazi e griglia

**Una sola scala: 8, 16, 24, 32, 48, 64, 96px.** Nessun altro valore per margini, spazi interni e distanze.

A 1920×1080:

- Barra in alto 64px. Elenco 400px, staccato 16px dal bordo sinistro e da quello inferiore, raggio 16px.
- Area principale: 64px a sinistra e a destra, 16px sopra, 32px sotto.
- **Tre colonne uguali**, distanza 48px. Tutto parte da una di queste tre colonne: le tre fermate della linea, lo storico (colonne 1 e 2), le note e i costi (colonna 3, sotto il progetto). La linea dell'avanzamento e le statistiche di Credit usano 4 e 6 colonne sulla stessa larghezza.
- La navigazione parte dalla stessa verticale dell'area principale. Nell'elenco le icone partono tutte da 40px e i nomi da 80px.
- Tra i blocchi: 48px tra nome e verdetto, 64px prima della linea, 64px prima dello storico. Dentro un blocco: 8 o 16px.

**Finestra.** Si apre massimizzata, con i comandi di Windows. Minimo 800×560. Cambiano solo i passi della scala, mai le proporzioni:

| Schermo | Elenco | Margini | Colonne | Tra i blocchi | Verdetto |
|---|---|---|---|---|---|
| largo fino a 1100 | 256px | 24px | 24px | 32px | 32/40px |
| largo 1101–1400 | 304px | 32px | 32px | 40px | 56/64px |
| largo 1401–1700 | 336px | 48px | 32px | 48px | 56/64px |
| largo 1701–2299 | 400px | 64px | 48px | 64px | 72/80px |
| largo da 2300 | 480px | 96px | 64px | 96px | 96/104px |
| alto fino a 900 | | | | 40px | 56/64px |
| alto fino a 760 | | | | 32px | 56/64px |

Fino a 1400px sparisce la scritta "Bot, production" accanto al nome. Fino a 1100px, o alto fino a 640, i cerchi della linea sono di 48px e la pagina scorre in verticale. Mai scorrimento orizzontale.

## 3. Caratteri

Solo **Geist** (`fonts/Geist.woff2`, SIL OFL), incluso nell'app. Numeri con `tabular-nums`. Sei dimensioni, più una per gli importi:

| Ruolo | Misura / interlinea | Peso | Spaziatura |
|---|---|---|---|
| Verdetto | 72/80px (vedi tabella sopra) | 400 | −0.05em |
| Saldo | 56/64px | 400 | −0.05em |
| Nome del progetto, titolo di pagina | 32/40px | 500 | −0.03em |
| Importi in Credit | 24/32px | 400 | −0.025em |
| Frase sotto il verdetto, titoli di sezione, nomi delle fermate | 20/32px | 400 | 0 |
| Testo, elenco, pulsanti, campi | 16/24px | 400; 500 sul pulsante principale | 0 |
| Valori in elenco, gruppi, assi, tempi sulla linea | 14px | 400 | 0 |

Marchio: 20px, peso 600. Mai sotto 14px.

## 4. Colori

| Nome | Valore | Uso |
|---|---|---|
| `bg` | `#08090A` | Fondo |
| `surface` | `#101214` | Elenco, campi |
| `raised` | `#1D2023` | Riga scelta, ricerca, pulsanti secondari |
| `ink` | `#F5F6F6` | Testo, linea, fermate raggiunte, pulsante principale |
| `muted` | `#A9AFB3` | Testo secondario, icone |
| `control` | `#6F767A` | Bordo dei campi, linea tratteggiata |
| `bar` | `#565D62` | Barre dello storico |
| `line` | `#2A2E31` | Divisori in Settings |
| `online` | `#4FD8A2` | Solo Online, collegamento attivo, impulso sulla linea |
| `slow` | `#F3B94D` | Solo lento, credito che non basta, token scaduto, PC senza rete |
| `down` | `#FF6F56` | Solo giù ed errori di campo |

Contrasto su `bg`: `ink` 18.4:1, `muted` 9.0:1, `control` 4.3:1, `online` 11.1:1, `slow` 11.3:1, `down` 7.3:1. Su `raised`: `ink` 15.1:1, `muted` 7.4:1, `down` 6.0:1.

shadcn/ui: `--background` bg · `--foreground` ink · `--card` surface · `--popover` raised · `--primary` ink · `--primary-foreground` bg · `--secondary` raised · `--muted-foreground` muted · `--accent` raised · `--border` line · `--input` control · `--ring` ink · `--destructive` down. Solo tema scuro. Nessuna ombra, nessun gradiente decorativo.

**Raggi:** 16px elenco, 8px righe e campi, 24px (pillola) pulsanti e scelte, 4px barre e codice.

## 5. Componenti

**La linea.** Fermata: cerchio 64px, icona 28px; sotto, a 16px, nome (20px) e una riga `muted`. Tratto 2px che tocca le due fermate. Il tempo sta sopra il tratto, a 24px dalla fermata.

| Stato | Fermata | Tratto |
|---|---|---|
| Funziona | piena `ink` | pieno `ink`, con il tempo |
| Lento | piena `slow` | `slow` 4px |
| Giù | piena `down` | sfuma da `ink` a `down`, si ferma al 46% con una barretta 4×24px e "No answer" |
| Non raggiungibile, non ancora, incerto | bordo tratteggiato `control` | tratteggiato `control` |
| Passo già fatto | bordo pieno `ink` 2px | pieno `ink` |

Dove si interrompe: PC senza rete → tutto dopo "This PC" è tratteggiato. Progetto giù → secondo tratto. La fermata di mezzo è Internet, o Healthchecks.io per i bot che mandano un segnale. Il tempo, uno solo, sta sul secondo tratto.

Progetto non controllato: quattro fermate, Planned, In progress, Testing, Production, con quella attuale piena. In pausa o archiviato: tutte tratteggiate.

**Storico.** 30 barre larghe 8px, una al giorno, distribuite su tutta la larghezza, alte al massimo 320px. Altezza = risposta media del giorno rispetto al giorno più lento, partendo da zero. Giorno con interruzione: `down`, a tutta altezza. Oltre 800 ms: `slow`. Oggi: `ink`. Puntando un giorno la barra diventa `ink` e la frase sopra diventa "18 February, 227 ms". Sotto, sempre: "Taller is slower, red is down".

**Elenco.** Righe 40px (48 da 2300px), icona 24px, distanza 16px. Gruppi per stato con il numero a destra; nel gruppo prima giù, poi lento, poi gli altri. Riga doppia 72px. Segno di salute 8px:

| Salute | Segno | Testo |
|---|---|---|
| Online | cerchio `online` | `142 ms` |
| Slow | cerchio pieno a metà `slow` | `1,240 ms` |
| Down | rombo `down`, anche nome e icona | `Down` |
| Unknown | cerchio tratteggiato `muted` | `Not sure` |
| Non controllato | nessuno | vuoto, o `This PC` |

Soglie proposte: lento oltre 800 ms, giù dopo 2 controlli falliti di fila. Tienile in un solo file.

**Add project.** In fondo all'elenco di Home, sempre visibile mentre i progetti scorrono: riga 48px, fondo `raised`, raggio 8px, distanza 8px dai bordi, icona 24px allineata alle altre e testo. Non sta nella barra in alto. Senza progetti si trova solo al centro, sotto l'invito.

**Pulsanti.** 48px, lati 24px; piccoli 40px, lati 16px. Principale `ink` con testo `bg`; secondario `raised`, sotto il mouse `#2C3034`. Un solo principale per area. Un pulsante senza indirizzo non si mostra.

**Campi.** 48px, lati 16px, bordo 1px `control`; a fuoco contorno 2px `ink`; errore bordo 2px e testo `down` che dice come rimediare. Etichetta e aiuto a 8px.

**Scelte.** Pillole 48px; scelta: `ink` con testo `bg`. **Interruttore** 56×32px, cursore 24px.

**Costi.** Nel dettaglio: nome a sinistra, importo a destra, sotto in `muted` il prossimo rinnovo e, se serve, "paid separately". Nel form ogni costo è un gruppo di campi separato da un divisore `line`, con "Remove" in fondo e "Add a cost" sotto l'ultimo.

**Icone.** Solo quelle in `icons/`, tratto 1.6, `currentColor`.

## 6. Pagine

**Home.** Nome e pulsanti, verdetto e frase, linea, storico e note. Si apre sul progetto giù; altrimenti sull'ultimo guardato. Le note sono in Markdown e si modificano sul posto. Sotto le note i costi e, piccolo, il collegamento alla repository. Gli avvisi sono una riga sotto la ricerca: file cambiati su due PC, token scaduto, vecchio server da assegnare a un progetto.

**Machine.** Seconda vista del progetto, solo se gira su una VPS: "Overview" e "Machine" accanto al nome. Ci si arriva anche dal nome del server sulla linea. Cambiando progetto la vista resta la stessa, se anche quello è su VPS.

- **Verdetto:** "Plenty of room", oppure la risorsa più in difficoltà e quanto resta: "Memory is almost full. 96 MB available of 1 GB, 9%."
- **Tre colonne:** Memory, Disk, Processor. Ognuna: titolo 20px, percentuale 56/64px, quanto resta, 30 tacche, elenco con i valori, ultime 24 ore.
- **Tacche:** 30, larghe 8px, alte 64px, ognuna vale 1/30 del totale. In uso `ink`, il resto solo bordo `control`. Non si sa quanto usa ogni progetto. Righe dell'elenco 32px.
- **Ultime 24 ore:** 24 barre larghe 8px, alte 96px, scala fissa da 0 a 100%. Puntando un'ora, la stessa ora si legge in tutte e tre le colonne.
- **Sotto le colonne:** carico, tempo di accensione, riavvio richiesto, ultima lettura con "Read again"; poi, piccoli, il comando di installazione e quello per annullare.
- **Soglie:** disco usato `slow` dall'80%, `down` dal 90%. Memoria disponibile `slow` sotto il 15%, `down` sotto il 7%. Processore solo `slow`, oltre il 90% per 5 minuti. Stessi avvisi in alto, in ogni pagina.
- **In Overview**, se una risorsa supera la soglia, sotto il nome del server compare "Memory almost full" nel colore dell'avviso. Non dire che è la causa: Shipyard non può saperlo.

| Situazione | Cosa si vede |
|---|---|
| Lettura fallita | "Machine data unavailable", mai "Down" né rosso, ultimi valori in `muted` |
| Chiave della macchina cambiata | "The machine's key has changed" in `down`, nessun valore |
| PC senza rete | "This PC is offline", ultimi valori in `muted` |
| Macchina non collegata | "Not connected yet", spiegazione e i dati; poi la guida a passi, uno per schermata: il passo su due colonne, l'elenco numerato sulla terza, sopra il passo fino a 1100 px |
| Chiave rifiutata | "Machine data unavailable", "Try again", poi il controllo da copiare. Sulla linea "Readings paused" |
| Caricamento | "–" al posto dei valori, tacche vuote |

**Da dove arrivano i dati.** Il controllo dell'indirizzo dice solo se un progetto risponde: per vedere dentro la macchina serve un accesso in **sola lettura** alla VPS, descritto in `docs/SPEC.md`. Le credenziali stanno cifrate sul PC, mai nel repository.

**Navigazione.** Accanto a Home "1 down" se serve; accanto a Credit sempre il saldo, `slow` o `down` se non basta. Così i problemi si vedono da ogni pagina. Se il credito non basta, la frase completa è nella barra (da 1701px) o subito sotto, in ogni pagina tranne Credit.

**Credit.** A sinistra saldo, "I topped up", "Correct balance" (il campo si apre sul posto) e spesa mensile. A destra quando finisce, che cosa non si rinnova e quanto aggiungere; poi una colonna per rinnovo, con progetto, costo e importo: pieno se il saldo copre, tratteggio `slow` se manca, solo contorno tratteggiato se è pagato a parte. Il primo non coperto è colorato, `down` quando mancano 7 giorni o meno. Colonne: 5, 8 da 2300px, 3 fino a 1100px. La linea è piena finché ci sono soldi.

- Saldo dopo un rinnovo = saldo stimato meno la somma dei rinnovi fino a quella data.
- `slow` se un rinnovo è scoperto entro 30 giorni, `down` entro 7.

**Settings.** General, Connections, Data, Updates. Dei token si vedono solo gli ultimi 4 caratteri. L'app si riavvia solo dopo un clic.

**Add ed Edit project.** Lo stesso form, con gli stessi campi nello stesso ordine: a sinistra nome, tipo, stato, descrizione, controllo; a destra costi, collegamenti, repository, versione. Una colonna fino a 1400px. Il cursore parte dal nome e lo stato è Planned: per un'idea bastano nome e Invio. Edit è già compilato e ha "Delete project", che chiede conferma sul posto.

**Primo avvio.** Tre fermate: dati, versioni, credito. Tutte saltabili. La modalità demo è sempre visibile.

## 7. Situazioni

| Situazione | Verdetto |
|---|---|
| Tutto a posto | "Working normally" |
| Progetto giù | "Down for 23 minutes", la frase dice che il PC è in rete |
| Il credito finisce | "Credit runs out on 14 March:", sotto progetto e costo |
| Lento | "Slower than usual", con il tempo attuale e quello solito |
| Incerto | "Not sure yet" |
| PC senza rete | "This PC is offline". Mai rosso |
| Caricamento | "Checking…", linea tratteggiata. Nessuna rotella |
| Token scaduto | Riga sotto la ricerca con "Renew token"; la salute continua a funzionare |
| Nessun risultato | "No project matches. Try part of a name, or press Esc to see all of them." |
| Nessun progetto | "Add your first project" e un pulsante |

## 8. Tastiera e accessibilità

`/` ricerca · `Esc` svuota, annulla o esce · frecce su e giù cambiano progetto · `Ctrl+1…3` le tre pagine. Focus: contorno 2px `ink`, distanza 2px. Ogni stato ha una parola e una forma, non solo un colore.

## 9. Movimento

| Cosa | Durata |
|---|---|
| Impulso sulla linea, da una fermata all'altra; si ferma dove la linea si rompe | 6s, `cubic-bezier(.5,0,.3,1)`, visibile per i primi 0,8s |
| Barre dello storico, dal basso | 500ms `cubic-bezier(.2,0,0,1)` |
| Interruttore | 160ms |
| Colori sotto il mouse | 120ms |

L'impulso va legato ai controlli veri. Con `prefers-reduced-motion: reduce` tutto è fermo. Nient'altro si muove.

## 10. Lingue

`strings.json`: chiave inglese, traduzione italiana. Nessun pulsante a larghezza fissa. Importi `€6.20` / `6,20 €`, date `14 March` / `14 marzo`, meno `−`.

## 11. Da non fare

1. Usare distanze o dimensioni di testo fuori dalle due scale.
2. Mettere i contenuti dentro schede. L'unica superficie è l'elenco.
3. Usare verde, ambra o rosso per decorare.
4. Mostrare un numero senza dire cosa significa.
5. Aprire finestre di dialogo o usare notifiche di Windows.
6. Aggiungere bagliori, vetro, particelle, sfondi animati.
7. Lasciare gli stili predefiniti di shadcn/ui dove qui c'è un valore.
8. Mettere nel repository pubblico token, indirizzi, nomi o indirizzi IP reali.
