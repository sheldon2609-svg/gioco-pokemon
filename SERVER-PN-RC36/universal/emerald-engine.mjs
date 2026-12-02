// PokéNexus 0.2 - original implementation using documented Gen III binary layouts.
export const groups = [
    ['Pokémon e incontri', [['wildLand', 'Erba, grotte e percorsi', 'Sostituisce le specie negli incontri a terra.'], ['wildWater', 'Surf', 'Randomizza gli incontri in acqua.'], ['wildFish', 'Pesca', 'Randomizza tutte le canne.'], ['wildRock', 'Spaccaroccia', 'Randomizza gli incontri nelle rocce.'], ['staticMons', 'Pokémon statici e regali', 'Incontri e doni con offset verificati; non tutti gli eventi speciali.']]],
    ['Allenatori', [['trainers', 'Pokémon avversari', 'Squadre normali, rivali, palestre e Lega nelle tabelle allenatori.'], ['trainerMoves', 'Mosse personalizzate avversari', 'Cambia le mosse delle squadre che le hanno definite.'], ['trainerItems', 'Strumenti tenuti avversari', 'Sostituisce gli strumenti già equipaggiati.']]],
    ['Specie ed evoluzioni', [['stats', 'Statistiche base', 'Rimescola le sei statistiche mantenendo il totale; Shedinja escluso.'], ['types', 'Tipi Pokémon', 'Riassegna tipi, preservando il numero di tipi.'], ['abilities', 'Abilità', 'Abilità casuali, escludendo Trappoarena, Pedinombra e Magidifesa.'], ['catchRates', 'Tasso di cattura', 'Rimescola i tassi esistenti.'], ['heldItems', 'Strumenti tenuti dai selvatici', 'Randomizza gli strumenti già presenti.'], ['evolutions', 'Evoluzioni casuali', 'Riassegna gli obiettivi senza cicli; Nincada mantiene la sua evoluzione speciale.'], ['tradeEvos', 'Evoluzioni senza scambio', 'Sostituisce lo scambio con il livello 37.']]],
    ['Mosse e MT', [['learnsets', 'Mosse apprese salendo di livello', 'Rimescola le mosse preservando livelli e dimensione delle tabelle.'], ['moveTypes', 'Tipi delle mosse', 'Riassegna il tipo; MN escluse.'], ['movePower', 'Potenza delle mosse', 'Rimescola la potenza delle mosse con danno ordinario, MN escluse.'], ['tmMoves', 'Mosse contenute nelle MT', 'Rimescola le 50 mosse MT esistenti; aggiorna entrambe le tabelle e le descrizioni.'], ['tmCompat', 'Compatibilità MT', 'Riassegna la compatibilità delle MT; non altera le MN.'], ['tutorMoves', 'Mosse degli insegnamosse', 'Rimescola le 30 mosse esistenti.']]],
    ['Strumenti e ricompense', [['groundItems', 'Strumenti visibili a terra', 'Randomizza gli oggetti nelle Poké Ball, esclusi MT e strumenti chiave.'], ['hiddenItems', 'Strumenti nascosti', 'Randomizza gli oggetti invisibili, esclusi MT e strumenti chiave.'], ['groundTMs', 'MT a terra e nascoste', 'Rimescola i numeri delle MT trovate sulle mappe.'], ['npcItems', 'Regali degli NPC (parziale)', 'Riconosce solo i regali con script standard direttamente associati a personaggi.'], ['npcTMs', 'MT regalate dagli NPC (parziale)', 'Rimescola le MT riconosciute negli script standard; dialoghi non aggiornati.'], ['shops', 'Negozi speciali', 'Randomizza gli inventari non essenziali di quattro negozi; preserva gli altri.'], ['pcItem', 'Strumento iniziale nel PC', 'Randomizza il regalo iniziale.']]],
];
export const keys = groups.flatMap(g => g[1].map(x => x[0]));
export const defaultOptions = Object.fromEntries(keys.map(k => [k, false]));
export const futureGroups = [['Eventi e mondo', 'Warp, mappa, dialoghi, premi di eventi speciali, bacche piantate e script complessi'], ['Allenatori avanzati', 'Numero Pokémon per squadra, team per tipo, boss e rivale coerente con starter, Torre Lotta'], ['Altre personalizzazioni', 'Scambi NPC, Uova e incontri itineranti completi, Raccolta, prezzi, mosse uovo, compatibilità insegnamosse, precisione, PP, ricompense monetarie']];
export const profiles = { BPEE: { starter: 0x5b1df8, trainers: 0x310030, evo: 0x32531c, learn: 0x32937c, compat: 0x31e898, tm: 0x615b94, tm2: 0x616040, tutor: 0x61500c, desc: 0x61c524, pc: 0x5dfefc, shops: [0x1dcdd4, 0x1fe4f0, 0x21fb60, 0x21fb94], static: [[0x211a1c, 0x211a41, 0x211a44, 0x211ac6, 0x211ad4], [0x211a2e, 0x211ae4, 0x211ae7, 0x211b69, 0x211b77], [0x2377b2, 0x2377b9], [0x2377ff, 0x237806], [0x23784c, 0x237853], [0x2339ee, 0x2339f5], [0x233a3b, 0x233a42]] }, BPEI: { starter: 0x5ae994, trainers: 0x30f9f4, evo: 0x324d1c, learn: 0x328d7c, compat: 0x31e298, tm: 0x612730, tm2: 0x612bdc, tutor: 0x611ba8, desc: 0x619038, pc: 0x5dca48, shops: [0x1dc9dc, 0x1fe0b8, 0x21f918, 0x21f94c], static: [[0x211669, 0x21168e, 0x211691, 0x211713, 0x211721], [0x21167b, 0x211731, 0x211734, 0x2117b6, 0x2117c4], [0x23794b, 0x237952], [0x237998, 0x23799f], [0x2379e5, 0x2379ec], [0x233ab2, 0x233ab9], [0x233aff, 0x233b06]] } };
export function crc32(b) { let c = 0xffffffff; const t = Array.from({ length: 256 }, (_, i) => { let v = i; for (let j = 0; j < 8; j++)
    v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1; return v; }); for (const x of b)
    c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function rng(seed, key) { let s = 2166136261; for (const b of new TextEncoder().encode('pokenexus/v2/' + key + '/' + seed.trim()))
    s = Math.imul(s ^ b, 16777619) >>> 0; if (!s)
    s = 1; return (n) => { if (n <= 0)
    throw Error('Pool vuoto'); s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % n; }; }
export function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) {
    const j = r(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
} return a; }
export const species = [...Array.from({ length: 251 }, (_, i) => i + 1), ...Array.from({ length: 135 }, (_, i) => i + 277)];
export const legends = new Set([144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410]);
const types = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17];
const hms = new Set([15, 19, 57, 70, 148, 249, 127, 291]);
const range = (n) => Array.from({ length: n }, (_, i) => i);
export function patchAdvanced(original, p, opts, seed, legendary, levelPercent, starter, ids, allowed) {
    const b = new Uint8Array(original), v = new DataView(b.buffer), report = {}, itemOffsets = [];
    const check = (ok, msg) => { if (!ok)
        throw Error('Controllo ROM: ' + msg); };
    const u16 = (a) => v.getUint16(a, true), u32 = (a) => v.getUint32(a, true), w = (a, n) => v.setUint16(a, n, true);
    const ptr = (a) => { if (a < 0 || a + 4 > b.length)
        return -1; let x = u32(a) - 0x08000000; return x >= 0 && x < b.length ? x : -1; };
    const required = (a) => { const x = ptr(a); check(x >= 0, 'puntatore non valido @' + a.toString(16)); return x; };
    const pick = (a, r) => a[r(a.length)];
    const pool = species.filter(x => (legendary || !legends.has(x)) && (!allowed || allowed.includes(x)));
    if (['wildLand', 'wildWater', 'wildFish', 'wildRock', 'staticMons', 'trainers', 'evolutions'].some(k => opts[k]))
        check(pool.length > 0, 'nessuna specie disponibile nel pool');
    const svalid = (x) => species.includes(x);
    const count = (k, n = 1) => { report[k] = (report[k] || 0) + n; };
    const signature = (hex) => { const q = hex.match(/../g).map(x => parseInt(x, 16)); for (let a = 0; a < Math.min(b.length - 16, 0x200000); a += 2) {
        if (q.every((x, j) => b[a + j] === x))
            return required(a + q.length);
    } throw Error('Firma ROM non trovata: ' + hex); };
    const rs = (k) => rng(seed, k);
    if (starter) {
        check(ids.length === 3 && new Set(ids).size === 3 && ids.every(svalid), 'starter non validi');
        [277, 280, 283].forEach((x, i) => check(u16(p.starter + 2 * i) === x, 'tabella starter'));
        ids.forEach((x, i) => w(p.starter + 2 * i, x));
        count('starter', 3);
    }
    const needsStats = opts.stats || opts.types || opts.abilities || opts.catchRates || opts.heldItems;
    const stats = needsStats ? required(0x1bc) : 0;
    const itemData = (opts.groundItems || opts.hiddenItems || opts.npcItems || opts.shops || opts.pcItem || opts.heldItems || opts.trainerItems || opts.tmMoves) ? required(0x1c8) : 0;
    // Item records: validate ID, pocket and use conservative pool. Exclude all key items, HMs, mail and mystery objects.
    const itemPool = itemData ? range(259).filter(i => i > 0 && u16(itemData + i * 44 + 14) === i && [1, 2, 3, 4].includes(b[itemData + i * 44 + 26]) && !([5, 45, 46, 47, 48, 49, 50, 51].includes(i))) : [];
    // Pockets: 1 items, 2 balls, 3 TMs/HMs, 4 berries, 5 key items.
    const tm = (i) => i >= 289 && i <= 338 && i !== 316 && i !== 331;
    const itemOk = (i) => itemPool.includes(i);
    const movePool = range(354).map(i => i + 1).filter(i => !hms.has(i) && ![165, 166, 144].includes(i));
    if (needsStats) {
        check(b[stats + 28] === 45 && b[stats + 29] === 49, 'statistiche Bulbasaur');
        const r = Object.fromEntries(['stats', 'types', 'abilities', 'catchRates', 'heldItems'].map(k => [k, rs(k)]));
        const catches = shuffle(species.map(x => b[stats + x * 28 + 8]), r.catchRates);
        species.forEach((id, i) => { const a = stats + id * 28; if (opts.stats && id !== 303 && b[a] !== 1) {
            const s = shuffle(Array.from(b.slice(a, a + 6)), r.stats);
            b.set(s, a);
            count('stats');
        } if (opts.types) {
            const dual = b[a + 6] !== b[a + 7];
            const t = pick(types, r.types);
            b[a + 6] = t;
            b[a + 7] = dual ? pick(types.filter(x => x !== t), r.types) : t;
            count('types');
        } if (opts.abilities) {
            const allowed = range(76).map(x => x + 1).filter(x => ![23, 25, 42, 59, 71, 76].includes(x));
            const two = b[a + 23] !== 0 && b[a + 23] !== b[a + 22];
            b[a + 22] = pick(allowed, r.abilities);
            b[a + 23] = two ? pick(allowed.filter(x => x !== b[a + 22]), r.abilities) : 0;
            count('abilities');
        } if (opts.catchRates) {
            b[a + 8] = catches[i];
            count('catchRates');
        } if (opts.heldItems) {
            for (const j of [12, 14])
                if (itemOk(u16(a + j))) {
                    w(a + j, pick(itemPool, r.heldItems));
                    count('heldItems');
                }
        } });
    }
    const wildKeys = ['wildLand', 'wildWater', 'wildRock', 'wildFish'];
    if (wildKeys.some(k => opts[k])) {
        let a = signature('0348048009E00000FFFF0000'), end = false;
        const seen = new Set(), r = wildKeys.map(rs);
        for (let n = 0; n < 1000; n++, a += 20) {
            if (b[a] === 255 && b[a + 1] === 255) {
                end = true;
                break;
            }
            check(b[a] < 64, 'gruppo incontri');
            for (let j = 0; j < 4; j++) {
                const k = wildKeys[j];
                if (!opts[k])
                    continue;
                const q = ptr(a + 4 + 4 * j);
                if (q < 0) {
                    check(u32(a + 4 + 4 * j) === 0, 'puntatore incontro');
                    continue;
                }
                if (!b[q])
                    continue;
                const z = required(q + 4);
                if (seen.has(z))
                    continue;
                seen.add(z);
                for (let i = 0; i < [12, 5, 5, 10][j]; i++) {
                    const pos = z + 4 * i;
                    check(b[pos] >= 1 && b[pos + 1] >= b[pos] && b[pos + 1] <= 100 && svalid(u16(pos + 2)), 'record selvatico');
                    w(pos + 2, pick(pool, r[j]));
                    count(k);
                }
            }
        }
        check(end, 'fine tabella incontri');
    }
    if (opts.trainers || opts.trainerMoves || opts.trainerItems || levelPercent !== 0) {
        const r = rs('trainers'), rm = rs('trainerMoves'), ri = rs('trainerItems'), seen = new Set();
        for (let i = 1; i < 0x357; i++) {
            const a = p.trainers + 40 * i, f = b[a], n = b[a + 32];
            check(f <= 3 && n <= 6, 'record allenatore');
            if (!n)
                continue;
            const pos = required(a + 36), stride = f & 1 ? 16 : 8;
            if (seen.has(pos))
                continue;
            seen.add(pos);
            for (let j = 0; j < n; j++) {
                const z = pos + j * stride, lv = u16(z + 2);
                check(lv >= 1 && lv <= 100 && svalid(u16(z + 4)), 'Pokémon allenatore');
                if (opts.trainers) {
                    w(z + 4, pick(pool, r));
                    count('trainers');
                }
                if (levelPercent) {
                    w(z + 2, Math.max(1, Math.min(100, Math.round(lv * (100 + levelPercent) / 100))));
                    count('trainerLevels');
                }
                if (opts.trainerItems && (f & 2) && itemOk(u16(z + 6))) {
                    w(z + 6, pick(itemPool, ri));
                    count('trainerItems');
                }
                if (opts.trainerMoves && (f & 1)) {
                    const m = z + (f & 2 ? 8 : 6);
                    for (let l = 0; l < 4; l++)
                        if (u16(m + l * 2)) {
                            w(m + l * 2, pick(movePool, rm));
                            count('trainerMoves');
                        }
                }
            }
        }
    }
    if (opts.evolutions || opts.tradeEvos) {
        const r = rs('evolutions'), order = shuffle([...species], r), rank = new Map(order.map((x, i) => [x, i]));
        const edges = new Map();
        for (const id of species) {
            const a = p.evo + id * 40;
            for (let j = 0; j < 5; j++) {
                const z = a + j * 8, method = u16(z);
                if (!method)
                    continue;
                const target = u16(z + 4);
                check(method <= 15 && svalid(target), 'record evoluzione');
                if (opts.tradeEvos && (method === 5 || method === 6)) {
                    w(z, 4);
                    w(z + 2, 37);
                    count('tradeEvos');
                }
                if (opts.evolutions && ![301, 302, 303].includes(id) && method !== 13 && method !== 14) {
                    const reaches = (from, goal, seen = new Set()) => { if (from === goal)
                        return true; if (seen.has(from))
                        return false; seen.add(from); return (edges.get(from) || []).some(x => reaches(x, goal, seen)); };
                    const allowed = pool.filter(x => x !== id && rank.get(x) > rank.get(id) && !reaches(x, id) && !(edges.get(id) || []).includes(x));
                    const alt = allowed.length ? allowed : pool.filter(x => x !== id && !reaches(x, id) && !(edges.get(id) || []).includes(x));
                    check(alt.length, 'pool evoluzione');
                    const to = pick(alt, r);
                    w(z + 4, to);
                    edges.set(id, [...(edges.get(id) || []), to]);
                    count('evolutions');
                }
                else
                    edges.set(id, [...(edges.get(id) || []), target]);
            }
        } // Final graph validation, including preserved branches.
        const visiting = new Set(), done = new Set();
        function dfs(id) { check(!visiting.has(id), 'ciclo evolutivo'); if (done.has(id))
            return; visiting.add(id); for (const n of edges.get(id) || [])
            dfs(n); visiting.delete(id); done.add(id); }
        for (const id of species)
            dfs(id);
    }
    if (opts.learnsets) {
        const r = rs('learnsets'), seen = new Set();
        for (const id of species) {
            const z = required(p.learn + id * 4);
            if (seen.has(z))
                continue;
            seen.add(z);
            let end = false;
            for (let j = 0; j < 100; j++) {
                const a = z + 2 * j, n = u16(a);
                if (n === 65535) {
                    end = true;
                    break;
                }
                check((n & 511) <= 354 && (n >>> 9) <= 100, 'record apprendimento');
                if (n & 511) {
                    w(a, (n & ~511) | pick(movePool, r));
                    count('learnsets');
                }
            }
            check(end, 'fine apprendimento');
        }
    }
    if (opts.moveTypes || opts.movePower) {
        const base = required(0x1cc), rt = rs('moveTypes'), rp = rs('movePower');
        const normal = movePool.filter(i => b[base + 12 * i + 1] > 1), powers = shuffle(normal.map(i => b[base + 12 * i + 1]), rp);
        if (opts.movePower)
            normal.forEach((i, j) => { b[base + 12 * i + 1] = powers[j]; count('movePower'); });
        if (opts.moveTypes)
            for (const i of movePool) {
                b[base + 12 * i + 2] = pick(types, rt);
                count('moveTypes');
            }
    }
    if (opts.tmMoves) {
        const old = range(50).map(i => u16(p.tm + 2 * i));
        check(old.every(x => x >= 1 && x <= 354) && old.every((x, i) => u16(p.tm2 + i * 2) === x), 'tabelle MT');
        const next = shuffle([...old], rs('tmMoves'));
        const oldDesc = range(50).map(i => u32(itemData + (289 + i) * 44 + 20));
        next.forEach((x, i) => { w(p.tm + i * 2, x); w(p.tm2 + i * 2, x); v.setUint32(itemData + (289 + i) * 44 + 20, oldDesc[old.indexOf(x)], true); count('tmMoves'); });
    }
    if (opts.tmCompat) {
        const r = rs('tmCompat');
        for (const id of species) {
            const a = p.compat + 8 * id;
            for (let i = 0; i < 50; i++) {
                const q = a + (i >> 3), mask = 1 << (i & 7);
                b[q] = (b[q] & ~mask) | (r(2) ? mask : 0);
            }
            count('tmCompat');
        }
    }
    if (opts.tutorMoves) {
        const old = range(30).map(i => u16(p.tutor + 2 * i));
        check(old.every(x => x >= 1 && x <= 354), 'tabella insegnamosse');
        shuffle(old, rs('tutorMoves')).forEach((x, i) => { w(p.tutor + 2 * i, x); count('tutorMoves'); });
    }
    if (opts.staticMons) {
        const r = rs('staticMons');
        for (const offsets of p.static) {
            const old = u16(offsets[0]);
            check(svalid(old) && offsets.every(x => u16(x) === old), 'script statico');
            const x = pick(pool, r);
            offsets.forEach(a => w(a, x));
            count('staticMons');
        }
    }
    if (opts.groundItems || opts.hiddenItems || opts.groundTMs || opts.npcItems || opts.npcTMs) {
        const table = signature('80180068890B091808687047'), banks = [];
        for (let a = table; a < table + 256; a += 4) {
            if (banks.some(x => x > table && a >= x))
                break;
            const x = ptr(a);
            if (x < 0)
                break;
            banks.push(x);
        }
        check(banks.length >= 20 && banks.length <= 40, 'gruppi mappe');
        const events = new Set(), ground = new Set(), hidden = new Set(), npcScripts = new Set(), allScripts = new Set();
        const givePattern = (a) => a >= 0 && a + 12 < b.length && b[a] === 0x1a && u16(a + 1) === 0x8000 && b[a + 5] === 0x1a && u16(a + 6) === 0x8001 && b[a + 10] === 9 && b[a + 11] <= 1 && u16(a + 8) > 0 && u16(a + 8) <= 99;
        for (const bank of banks) {
            let maps = 0;
            for (let a = bank; a < bank + 1024; a += 4) {
                if ([...banks, table].some(x => x > bank && a >= x))
                    break;
                const h = ptr(a);
                if (h < 0)
                    break;
                maps++;
                const e = ptr(h + 4);
                if (e < 0 || events.has(e))
                    continue;
                events.add(e);
                const n = b[e], m = b[e + 3];
                if (n) {
                    const z = required(e + 4);
                    for (let i = 0; i < n; i++) {
                        const q = z + 24 * i, script = ptr(q + 16);
                        if (script < 0)
                            continue;
                        allScripts.add(script);
                        if (b[q + 1] === 59) {
                            if (givePattern(script))
                                ground.add(script + 3);
                        }
                        else
                            npcScripts.add(script);
                    }
                }
                if (m) {
                    const z = required(e + 16);
                    for (let i = 0; i < m; i++) {
                        const q = z + 12 * i;
                        if (b[q + 5] >= 5 && b[q + 5] <= 7 && u16(q + 8))
                            hidden.add(q + 8);
                    }
                }
            }
            check(maps > 0, 'gruppo mappe vuoto');
        }
        check(events.size > 100, 'numero mappe anomalo');
        const sorted = [...allScripts].sort((a, b) => a - b), npc = new Set();
        for (const a of npcScripts) {
            const next = sorted.find(x => x > a) ?? a + 128;
            const end = Math.min(a + 128, next);
            for (let q = a; q + 12 <= end; q++) {
                if (givePattern(q) && b[q + 11] === 0 && !ground.has(q + 3))
                    npc.add(q + 3);
            }
        }
        const randomItems = (set, k) => { const r = rs(k); for (const a of set)
            if (itemOk(u16(a))) {
                w(a, pick(itemPool, r));
                itemOffsets.push(a);
                count(k);
            } };
        const randomTms = (set, k) => { const r = rs(k); const found = [...set].filter(a => tm(u16(a))); const ids = shuffle(found.map(u16), r); found.forEach((a, i) => { w(a, ids[i]); itemOffsets.push(a); count(k); }); };
        if (opts.groundItems)
            randomItems(ground, 'groundItems');
        if (opts.hiddenItems)
            randomItems(hidden, 'hiddenItems');
        if (opts.groundTMs)
            randomTms(new Set([...ground, ...hidden]), 'groundTMs');
        if (opts.npcItems)
            randomItems(npc, 'npcItems');
        if (opts.npcTMs)
            randomTms(npc, 'npcTMs');
    }
    if (opts.shops) {
        const r = rs('shops');
        for (const a of p.shops) {
            let end = false;
            for (let i = 0; i < 64; i++) {
                const z = a + 2 * i, n = u16(z);
                if (n === 0) {
                    end = true;
                    break;
                }
                check(n <= 376, 'record negozio');
                if (itemOk(n) && ![2, 3, 4, 13, 14].includes(n)) {
                    w(z, pick(itemPool, r));
                    count('shops');
                }
            }
            check(end, 'fine negozio');
        }
    }
    if (opts.pcItem) {
        check(u16(p.pc) === 13, 'pozione PC');
        w(p.pc, pick(itemPool, rs('pcItem')));
        count('pcItem');
    }
    for (const k of keys)
        if (opts[k] && !(k in report))
            report[k] = 0;
    return { bytes: b, ids: starter ? ids : [], report, itemOffsets };
}
