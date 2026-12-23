# Shipyard: regole di design

Riferimento unico per l'interfaccia di Shipyard (Electron, React, Tailwind, shadcn/ui). Aspetto e comportamento sono in `prototype.html`, le immagini in `screens/`. Qui ci sono i valori esatti. Se prototipo e regole non coincidono, chiedi: non scegliere in silenzio.

Il prototipo è HTML e JavaScript semplice con dati inventati. È un riferimento visivo: non copiarne il codice.

## 1. Principi

1. **Elenco a sinistra, una cosa sola a destra.** Vale per ogni pagina.
2. **Un numero enorme, una frase normale che lo spiega, un solo grafico.** Prima si legge, poi si ammira.
3. **Il colore compare solo se dice qualcosa.** Tutto il resto è in scala di grigi.
4. **La salute si capisce senza colore:** ogni valore ha una forma e una parola.
5. **PC senza rete non vuol dire progetti giù.** Mai rosso in quel caso.
6. **Shipyard mostra soltanto.** I pulsanti aprono indirizzi nel browser. Nessuna azione su server, commit o repository.

## 2. Colori

| Nome | Valore | Uso |
|---|---|---|
| `bg` | `#090A0B` | Fondo di tutta la finestra |
| `ink` | `#F4F5F5` | Testo principale, pulsante principale, focus |
| `text` | `#D9DDDF` | Frasi lunghe, note |
| `muted` | `#B2B7BA` | Testo secondario, icone, assi |
| `disabled` | `#8B9296` | Testo dei pulsanti disabilitati |
| `trace` | `#DDE1E3` | Linee dei grafici |
| `line` | `#24282B` | Divisori |
| `control` | `#6B7276` | Bordo di campi, pulsanti e scelte |
| `row-hover` | `#15191A` | Riga sotto il mouse |
| `row-selected` | `#24292B` | Riga scelta |
| `button-hover` | `#1D2123` | Pulsante secondario sotto il mouse |
| `code` | `#202426` | Fondo del codice nelle note |
| `online` | `#55D9A5` | Solo Online e collegamento attivo |
| `slow` | `#F2B84B` | Solo Slow, credito che non basta, token scaduto |
| `down` | `#FF7259` | Solo Down, errori di campo, credito scoperto entro 7 giorni |
| `win-close` | `#C42B1C` | Solo Chiudi di Windows sotto il mouse |

Contrasto su `bg`: `ink` 18.1:1, `text` 14.5:1, `muted` 9.8:1, `disabled` 6.3:1, `control` 4.1:1, `online` 11.2:1, `slow` 11.1:1, `down` 7.4:1. Su `row-selected`: `muted` 7.3:1, `down` 5.5:1.

**shadcn/ui:** `--background` bg · `--foreground` ink · `--card` bg · `--popover` row-selected · `--primary` ink · `--primary-foreground` `#0A0B0C` · `--secondary` bg · `--muted-foreground` muted · `--accent` row-selected · `--border` line · `--input` control · `--ring` ink · `--destructive` down · `--radius` 8px. Solo tema scuro.

## 3. Caratteri

Solo **Geist** (`fonts/Geist.woff2`, SIL OFL), incluso nell'app e mai caricato dalla rete. Numeri con `tabular-nums`. Minimo 14px.

| Ruolo | Misura / interlinea | Peso | Spaziatura |
|---|---|---|---|
| Numero principale | 112/96px; 92/82 sotto 1280; 80/70 sotto 1000. Unità 30px | 300 | −0.07em |
| Saldo | 76/72px; 60/58 sotto 1000 | 300 | −0.065em |
| Parola al posto del numero | 64/68px; 48/52 sotto 1000 | 300 | −0.05em |
| Titolo di benvenuto e stati vuoti | 52/56px; 38/42 sotto 1000 | 400 | −0.05em |
| Riepilogo in alto a sinistra | 52/52px; parola 40px | 300 | −0.06em |
| Titolo di pagina, nome del progetto | 34/40px | 400 | −0.035em |
| Frase accanto al numero | 18/27px, massimo 42ch | 400 | 0 |
| Titolo di sezione | 18/24px | 400 | 0 |
| Marchio | 18/24px | 600 | −0.01em |
| Nome in elenco | 17/24px | 400 | 0 |
| Testo, pulsanti, campi, navigazione | 16/24px; pulsante principale 500 | 400 | 0 |
| Valori ed etichette in elenco | 15/20px | 400 | 0 |
| Assi | 14/20px | 400 | 0 |

## 4. Struttura

- **Barra in alto, 60px.** Marchio, navigazione, ricerca 38px, Add project, comandi di Windows (46×44px). Voce attiva: linea `ink` da 2px sul bordo superiore. Trascina la finestra, tranne i controlli.
- **Segnali nella navigazione.** Home ha il segno Down se un progetto è giù; Credit il segno Slow o Down se il credito non basta. Così si vedono da ogni pagina.
- **Colonna sinistra** con divisore `line` a destra. L'elenco scorre da solo.
- **Area principale:** margine 20px sopra, 24px sotto. Scorre da sola.
- Raggio 8px; 4px per il codice; interruttore 13px. Bordi 1px. Nessuna ombra. Unico gradiente: la sfumatura sotto la linea del grafico, bianco dal 13% allo 0%.
- Focus: contorno 2px `ink`, distanza 2px. Nei campi: bordo `ink` più contorno 1px `ink`.

**Finestra.** Si apre a 1340×810, centrata. Minimo 800×560. `frame: false`.

| Larghezza | Colonna sinistra | Margini area | Cosa cambia |
|---|---|---|---|
| 800–999 | 264px | 24px | Ricerca e Add project diventano icone; la ricerca si apre a 150px. Pulsanti sotto il nome, frase sotto il numero, dettagli sotto le note |
| 1000–1279 | 320px | 32px | Ricerca 200px |
| 1280–1799 | 392px | 52px sinistra, 48px destra | Misura di riferimento |
| da 1800 | 440px | 64px | In Home una terza colonna di 440px: altri progetti sullo stesso server, interruzioni, prossimi rinnovi. Nelle altre pagine contenuto fino a 1800px |

Il grafico usa l'altezza libera: `clamp(150px, altezza − 584px, 440px)`; da 1800px di larghezza `clamp(300px, altezza − 620px, 760px)`. I caratteri non crescono con la finestra. Mai scorrimento orizzontale.

## 5. Componenti

**Riga dell'elenco.** 35px, lati 12px: icona 22px, nome, valore, segno di salute. Hover `row-hover`, scelta `row-selected`. Riga doppia (Servers, Settings, Add project): 60px con seconda riga 15px `muted`. Nome lungo: puntini, e nome intero nel suggerimento.

**Ordine dei progetti.** Gruppi: Production, Testing, In progress, Planned, Paused, Archived, con il numero accanto. Nel gruppo: Down, Slow, poi gli altri.

**Salute.** Segno da 9px.

| Salute | Segno | Testo |
|---|---|---|
| Online | cerchio pieno `online` | `142 ms` |
| Slow | cerchio pieno a metà `slow` | `1,240 ms` |
| Down | quadrato ruotato di 45° `down`; anche nome e icona | `Down` |
| Unknown | cerchio tratteggiato `muted` | `Unknown` |
| Non monitorato | nessuno | vuoto; `This PC` se è in produzione senza server |

Soglie proposte: Slow oltre 800 ms, Down dopo 2 controlli falliti di fila. Tienile in un solo file di configurazione.

**Pulsanti.** 38px, lati 15px. Principale: fondo `ink`, testo `#0A0B0C`, hover bianco. Secondario: bordo `control`, hover `button-hover` con bordo `muted`, premuto `row-selected`. Disabilitato: bordo `line`, testo `disabled`. Un solo principale per area. Un pulsante senza indirizzo non si mostra.

**Campi.** 42px, lati 13px, bordo `control`. Etichetta sopra e aiuto sotto, a 6px. Errore: bordo e testo `down`, e dice come rimediare.

**Scelte (tipo, stato, lingua).** 40px, lati 13px, bordo `control`. Selezionata: fondo `ink`, testo `#0A0B0C`.

**Interruttore.** 46×26px, cursore 18px, corsa 20px. Acceso: fondo `ink`, cursore `#0A0B0C`.

**Riga di avviso.** Nella colonna sinistra, sotto il riepilogo: bordo `line`, testo 15px, azione sottolineata. Una alla volta, in quest'ordine: token scaduto, server giù, nuovo repository.

**Grafico del tempo di risposta.** 30 giorni, 4 punti al giorno, linea 1.6px. Asse da 0 a 600 ms, scala `(v / max)^0.72`; oltre 600 ms il massimo sale al centinaio successivo, e sopra 800 compare la soglia tratteggiata `slow`. Nessuna risposta: barra piena `down` larga 5px, e la linea si interrompe. Punto finale 10px. Al passaggio del mouse: linea verticale ed etichetta "18 Feb: 227 ms".

**Icone.** Solo quelle in `icons/`: tratto 1.6, un contorno aperto e un punto pieno. Il disegno usa `currentColor`.

## 6. Pagine

**Home.** Riepilogo "6/7 online", avviso, elenco, credito in fondo. A destra il progetto: nome, tipo e stato, pulsanti, numero, frase, grafico, note in Markdown, dettagli. Si apre sul progetto Down, altrimenti sull'ultimo guardato. Le note si modificano sul posto, con Save e Cancel.

**Servers.** A sinistra i server e "This PC". A destra quanti progetti ospita e una riga per progetto (64px), tutti sulla stessa linea del tempo: puntando un giorno si confrontano i valori, e se rallentano insieme il problema è il server. Un clic apre il progetto. Sotto: costo e rinnovo.

**Credit.** A sinistra saldo stimato, quanto ricaricare e perché, "I topped up" e "Correct balance" (il campo si apre sul posto, senza finestre), spesa mensile. A destra il saldo che resta dopo ogni rinnovo, a gradini, e la tabella con gli stessi numeri. Primo rinnovo scoperto in `slow`, area sotto zero `slow` al 12%.

- Saldo dopo un rinnovo = saldo stimato meno la somma dei rinnovi fino a quella data.
- Credito in `slow` se un rinnovo è scoperto entro 30 giorni, in `down` entro 7.

**Settings.** General (lingua, avvio con Windows, demo), Connections (token con soli 4 caratteri finali; il valore intero non torna mai nell'interfaccia), Updates (aggiornata, controllo, disponibile, download con percentuale, pronta). L'app si riavvia solo dopo un clic.

**Add project.** A sinistra "Without a repository" e i repository GitHub con ricerca. A destra nome, tipo, stato, indirizzo da controllare. Il cursore parte dal nome e lo stato è Planned: per salvare un'idea bastano il nome e Invio.

**Primo avvio.** Tre passi: GitHub, server, credito. Ognuno si può saltare. "Try demo mode" è sempre visibile.

## 7. Situazioni

| Situazione | Cosa si vede |
|---|---|
| Tutto a posto | "7/7", nessun rosso né ambra |
| Server giù | Avviso "vps-beta isn't responding", progetti coinvolti Down, la frase nomina il server |
| PC senza rete | "Offline, last check at 14:32", segni Unknown, ultimi valori in grigio |
| Token scaduto | Avviso con "Renew", segno in Settings. La salute continua a funzionare |
| Caricamento | Elenco subito, "–" al posto dei valori. Nessuna rotella |
| Nessun risultato | "No project matches. Try part of a name, or press Esc to see all of them." |
| Nessun progetto | "Add your first project." e un pulsante |

## 8. Tastiera

`/` ricerca · `Esc` svuota la ricerca, annulla una modifica o esce da Add project · frecce su e giù cambiano progetto · `Ctrl+1…4` Home, Servers, Credit, Settings. La ricerca guarda nome, tipo, server e stato; se il progetto scelto sparisce, passa al primo rimasto.

## 9. Animazioni

| Cosa | Durata |
|---|---|
| Cambio di contenuto: opacità da 20% a 100%, 5px dal basso | 200ms `ease-out` |
| Linea del grafico, da sinistra | 1000ms `cubic-bezier(.3,0,.1,1)` |
| Interruttore | 160ms `cubic-bezier(.2,0,0,1)` |
| Colori dei pulsanti | 120ms |
| Avanzamento del download | 160ms lineare |

Con `prefers-reduced-motion: reduce` nessuna animazione. Niente altro si muove.

## 10. Lingue

`strings.json` contiene tutti i testi, chiave inglese e traduzione italiana. L'italiano è più lungo: nessun pulsante a larghezza fissa. Importi `€6.20` / `6,20 €`, date `14 Mar` / `14 mar`, meno tipografico `−`.

## 11. Da non fare

1. Usare verde, ambra o rosso per qualcosa di diverso da salute, credito, collegamenti ed errori.
2. Aggiungere schede con bordo e ombra, vetro, bagliori, particelle.
3. Scendere sotto 14px, o usare per il testo grigi più scuri di `disabled`.
4. Aprire finestre di dialogo: tutto succede sul posto.
5. Ingrandire tutto in proporzione sulle finestre grandi.
6. Usare notifiche di Windows.
7. Lasciare gli stili predefiniti di shadcn/ui dove qui c'è un valore.
8. Mettere nel repository pubblico token, indirizzi, nomi o indirizzi IP reali.
