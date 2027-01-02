# PokéNexus 26.4 — tracker HeartGold Expanded (collaudo)
Data: 2 gennaio 2027. Base: 26.3.1; ROM privata utente hg-engine 26.0.4, già avviata in PokéNexus.
## Implementazione
- Lettore dedicato read-only: verifica firme ARM9 e overlay, puntatore SaveBlock2, FieldSystem e BattleSystem, stato overlay, PK4 con checksum, 30 box, species/form remapping e ability a 9 bit. Nessun fallback ai puntatori classici SoulSilver o scrittura nella RAM.
- Starter, avversari locali, squadra, PS, livelli, tipi, KO, fuga, catture in squadra e PC, regali, uova/schiusa, dettagli/natura/abilità/PP. Registro per identità stabile e due campioni di acquisizione. Il monitor trattiene l'ultima lettura valida per un breve transitorio; non genera catture da dati residui.
- GUI e relay riusano DS tracker, route arming e coppie del flusso comune, shiny, specie duplicate, tipi primari, perdite, sconfitta/checkpoint. Gen5 alta/doppie esclusiva Nero/Nero 2. Modalità classica/randomized HG a due. Il relay accetta 1025 specie e Folletto soltanto con capability HG 26.4; client vecchi non entrano in stanze nuove HG tracker. I profili classici e GBA sono mantenuti.
- Catalogo letto dalla ROM realmente avviata. 239 forme alternative collegate a sprite disponibili, 99 con indicatore Mega/Archeorisveglio: le altre usano sprite base. Il metodo statico è dedotto conservativamente; metodo normale scelto dall'host. La ROM resta in inglese. Non modificati randomizer, ROM, salvataggi o regole cap/caramelle/3P HG.
## Verifiche
Baseline 26.3.1 (stessa suite, ROM e host di prova): 4.150 eseguiti, 4.128 passati, 22 falliti, 0 saltati. 26.4: 4.161, 4.139 passati, gli stessi 22 fallimenti per nome, 0 saltati. Nessun test nascosto o disabilitato. 11 test nuovi superati. Test con ROM reale originale e varianti a due seed, verifica firme e 1.025 specie, immagini RAM sintetiche cifrate e non, eventi di starter/cattura/fuga/KO, acquisizioni nel 30° box, relay in memoria e regole. Non è stato eseguito un playtest reale a due PC Windows con melonDS; il supporto nativo va confermato in gioco. 
Checklist di playtest: starter (anteprima e scelta), avversario locale, catture con un giocatore già pronto, nuovi incontri nella stessa zona, KO e fuga alternativi, shiny, PC pieno/squadra piena, Mega e ritorno alla forma, natura/PP, salvataggi e checkpoint, sconfitta e lobby. Non usare una stanza 26.3.1 già avviata per il primo test; il registro passato non viene inventato. 
## Fallimenti preesistenti (identici)
- 22.0 classic restart waits for connection and both players, never generates a seed
- 22.0 random restart regenerates once and waits for both DS cap and candy checks
- 22.8 lobby command and eligibility in shipped bundle
- 22.9.2 · shipped CSS and startup assets match the compatibility binding
- FIX19A.1 application close guard survives console unmount and refuses a live or pending session
- FIX20H.2: a configured host lobby offers manual recreation; a missing started adventure does not
- FIX20H.4: Settings has exactly Audio and Comandi; both views render, with no Video tab or empty grid column
- an actual missing online room during play still triggers protected console closure
- archived adventure shows the actual pair as distinct colors and keeps the original credentials
- canonical migration merges missing packages, removes exact duplicates and empty old directory; retains installed files and presets
- client uses desktop fullscreen IPC and compact tracker with existing RC36 commands
- client wiring has auto launch, no per-player confirmation, safe room closure and integrated console only
- cold reconnect: a single missing response followed by success is not a room closure or recovery warning
- confirmed missing room with a host checkpoint presents recovery without falsely ending a console
- controller logic in preview matches delivered module sources
- guest with no local capsule waits for the host, then resumes without stale notices
- initial failed console probe retries without remounting a successful session
- original click asset is a small valid PCM WAV and library respects the same preference
- real React 18 with simulated DOM: opening Library 24 times in session keeps a single player, no WebGL, no scans or probes
- real React 18: room changes reach player, stable menus skip 100 redundant renders
- real React 18: stale warm-up cannot create a scene in play, normal scene restored on exit
- shipped editor: identical poll inputs reuse form, latest callback and changed preset stay live
