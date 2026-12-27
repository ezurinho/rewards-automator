    // ---- query corpus ------------------------------------------------------
    const CORPUS = [
        'weather today', 'weather tomorrow', 'news today', 'top news stories today', 'world news today',
        'stock market today', 'bitcoin price today', 'euro to dollar exchange rate', 'gold price today',
        'best laptops 2026', 'best budget phones 2026', 'best wireless headphones 2026', 'best smartwatch 2026',
        'best coffee maker 2026', 'best air fryer 2026', 'best mechanical keyboard 2026', 'best gaming monitor 2026',
        'best running shoes 2026', 'best vacuum cleaner 2026', 'best streaming service 2026', 'best free antivirus 2026',
        'how to make pasta carbonara', 'how to make pancakes', 'how to cook rice', 'how to bake bread at home',
        'how to make pizza dough', 'how to make iced coffee', 'how to cook salmon in the oven', 'how to make guacamole',
        'how to tie a tie', 'how to remove stains from clothes', 'how to clean a dishwasher', 'how to fix a leaking faucet',
        'how to improve sleep quality', 'how to reduce stress', 'how to start running', 'how to do a plank correctly',
        'how to learn python', 'how to learn javascript', 'how to learn spanish fast', 'how to learn guitar',
        'python list comprehension examples', 'javascript array methods', 'css flexbox vs grid', 'sql join types explained',
        'what is machine learning', 'what is a neural network', 'what is quantum computing', 'what is the metaverse',
        'what is inflation', 'what is a index fund', 'what is compound interest', 'what is a credit score',
        'premier league results', 'champions league fixtures', 'nba scores last night', 'nfl schedule this week',
        'tennis rankings', 'formula 1 race schedule', 'formula 1 standings', 'boxing fight tonight',
        'best places to visit in spain', 'best places to visit in italy', 'cheap flights to london', 'cheap flights to paris',
        'road trip checklist', 'packing list for beach vacation', 'best time to visit japan', 'top beaches in europe',
        'movie releases this week', 'best movies on netflix 2026', 'best tv series 2026', 'best podcasts 2026',
        'best books 2026', 'new music releases this week', 'best video games 2026', 'best anime 2026',
        'space exploration news', 'nasa mars mission', 'solar eclipse 2026', 'how do black holes form',
        'why is the sky blue', 'how many bones in the human body', 'how far is the moon', 'how deep is the ocean',
        'healthy breakfast ideas', 'high protein snacks', 'how much water should you drink', 'benefits of walking daily',
        'how to lower blood pressure naturally', 'vitamin d foods', 'best stretches for back pain', 'how to boost immune system',
        'how to save money each month', 'how to budget for beginners', 'how to invest in index funds', 'how to build an emergency fund',
        'how to improve credit score', 'how to negotiate salary', 'how to write a resume', 'how to prepare for an interview',
        'how to start a small business', 'how to create a website', 'how to write a blog post', 'how to grow on youtube',
        'how to take better photos with phone', 'how to edit videos for beginners', 'how to use excel formulas', 'how to use chatgpt for work',
        'best time to buy a car', 'how to change a tire', 'how to check car oil', 'hybrid vs electric cars',
        'how to train a puppy', 'best dog breeds for apartments', 'how to care for a cat', 'why do cats purr',
        'how to grow tomatoes', 'how to care for houseplants', 'best indoor plants', 'how to prune roses',
        'artificial intelligence news', 'electric vehicle news', 'renewable energy news', 'cybersecurity news today',
        'how do solar panels work', 'how do electric cars work', 'how does wifi work', 'how does gps work',
        'history of the internet', 'history of rome', 'history of world war 2', 'who invented the telephone',
        'lunar new year traditions', 'christmas traditions around the world', 'halloween costume ideas 2026', 'thanksgiving recipes'
    ];

    const CATEGORY_HINTS = [
        'weather in madrid', 'weather in new york', 'weather in london', 'weather in paris', 'weather in tokyo',
        'best restaurants near me', 'coffee shops near me', 'movie times tonight', 'local news today',
        'how to make smoothies', 'best podcasts for running', 'easy dinner recipes', 'quick lunch ideas',
        'best laptop deals', 'phone deals this week', 'flight deals this weekend', 'hotel deals this weekend'
    ];

    // 2.49.0: Spanish queries for a Spanish browser. Bing credits searches in
    // any language, but a Spanish account looks more natural with Spanish
    // queries. navigator.language picks the list; English is the default.
    const CORPUS_ES = [
        'clima hoy', 'clima mañana', 'noticias de hoy', 'noticias de última hora', 'noticias del mundo hoy',
        'precio del dólar hoy', 'tipo de cambio euro dólar', 'precio del oro hoy', 'precio del bitcoin hoy',
        'mejores laptops 2026', 'mejores celulares 2026', 'mejores audífonos inalámbricos 2026', 'mejores relojes inteligentes 2026',
        'mejor cafetera 2026', 'mejor freidora de aire 2026', 'mejor teclado mecánico 2026', 'mejor monitor gamer 2026',
        'mejores zapatillas para correr 2026', 'mejor aspiradora 2026', 'mejores series 2026', 'mejores películas 2026',
        'cómo hacer pasta carbonara', 'cómo hacer panqueques', 'cómo cocinar arroz', 'cómo hacer pan en casa',
        'cómo hacer masa para pizza', 'cómo hacer café frío', 'cómo cocinar salmón al horno', 'cómo hacer guacamole',
        'cómo hacer un nudo de corbata', 'cómo quitar manchas de la ropa', 'cómo limpiar el lavavajillas', 'cómo arreglar una llave que gotea',
        'cómo dormir mejor', 'cómo reducir el estrés', 'cómo empezar a correr', 'cómo hacer una plancha correctamente',
        'cómo aprender python', 'cómo aprender javascript', 'cómo aprender inglés rápido', 'cómo aprender a tocar guitarra',
        'ejemplos de listas en python', 'métodos de arreglos en javascript', 'flexbox vs grid en css', 'tipos de join en sql',
        'qué es la inteligencia artificial', 'qué es una red neuronal', 'qué es la computación cuántica', 'qué es la inflación',
        'qué es un fondo indexado', 'qué es el interés compuesto', 'qué es el historial crediticio',
        'resultados de la liga mx', 'partidos de la champions hoy', 'resultados de la nba anoche', 'calendario de la nfl',
        'ranking de tenis', 'calendario de fórmula 1', 'posiciones de fórmula 1', 'pelea de box hoy',
        'mejores lugares para visitar en méxico', 'mejores lugares para visitar en españa', 'vuelos baratos a cancún', 'vuelos baratos a madrid',
        'lista para un viaje por carretera', 'qué llevar a la playa', 'mejor época para viajar a japón', 'mejores playas de méxico',
        'estrenos de cine esta semana', 'mejores películas de netflix 2026', 'mejores series de televisión 2026', 'mejores podcasts 2026',
        'mejores libros 2026', 'nueva música esta semana', 'mejores videojuegos 2026', 'mejores anime 2026',
        'noticias del espacio', 'misión de la nasa a marte', 'eclipse solar 2026', 'cómo se forman los agujeros negros',
        'por qué el cielo es azul', 'cuántos huesos tiene el cuerpo humano', 'qué tan lejos está la luna', 'qué tan profundo es el océano',
        'desayunos saludables', 'snacks altos en proteína', 'cuánta agua debes tomar al día', 'beneficios de caminar diario',
        'cómo bajar la presión arterial naturalmente', 'alimentos con vitamina d', 'mejores estiramientos para el dolor de espalda', 'cómo fortalecer el sistema inmune',
        'cómo ahorrar dinero cada mes', 'cómo hacer un presupuesto', 'cómo invertir en fondos indexados', 'cómo crear un fondo de emergencia',
        'cómo mejorar el historial crediticio', 'cómo negociar un aumento de sueldo', 'cómo hacer un currículum', 'cómo prepararse para una entrevista',
        'cómo empezar un pequeño negocio', 'cómo crear una página web', 'cómo escribir un blog', 'cómo crecer en youtube',
        'cómo tomar mejores fotos con el celular', 'cómo editar videos para principiantes', 'cómo usar fórmulas de excel', 'cómo usar chatgpt en el trabajo',
        'mejor época para comprar un auto', 'cómo cambiar una rueda', 'cómo revisar el aceite del auto', 'híbrido vs auto eléctrico',
        'cómo entrenar a un cachorro', 'mejores razas de perro para departamento', 'cómo cuidar a un gato', 'por qué ronronean los gatos',
        'cómo cultivar tomates', 'cómo cuidar las plantas de interior', 'mejores plantas de interior', 'cómo podar rosales',
        'noticias de tecnología', 'noticias de autos eléctricos', 'noticias de energía renovable', 'noticias de ciberseguridad hoy',
        'cómo funcionan los paneles solares', 'cómo funcionan los autos eléctricos', 'cómo funciona el wifi', 'cómo funciona el gps',
        'historia de internet', 'historia de roma', 'historia de la segunda guerra mundial', 'quién inventó el teléfono',
        'tradiciones de año nuevo', 'tradiciones de navidad en el mundo', 'ideas de disfraces de halloween 2026', 'recetas de pavo'
    ];

    const CATEGORY_HINTS_ES = [
        'clima en ciudad de méxico', 'clima en guadalajara', 'clima en monterrey', 'clima en madrid', 'clima en nueva york',
        'mejores restaurantes cerca de mí', 'cafeterías cerca de mí', 'horarios de cine hoy', 'noticias locales hoy',
        'cómo hacer licuados', 'mejores podcasts para correr', 'recetas fáciles para cenar', 'ideas de comida rápida',
        'mejores ofertas de laptops', 'ofertas de celulares esta semana', 'ofertas de vuelos este fin de semana', 'ofertas de hoteles este fin de semana'
    ];

    function queryLang(nav) {
        try {
            const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
            const raw = n ? String(n.language || (Array.isArray(n.languages) && n.languages[0]) || '') : '';
            return /^es\b/i.test(raw) ? 'es' : 'en';
        } catch (e) { return 'en'; }
    }
    function corpusFor(lang) {
        return lang === 'es' ? { corpus: CORPUS_ES, hints: CATEGORY_HINTS_ES } : { corpus: CORPUS, hints: CATEGORY_HINTS };
    }

    function cleanQuery(text) {
        return String(text || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
    }

    // 3.6.0: a query is a repeat when it is the same words (case and
    // punctuation ignored) or when it is the same words plus a year or a
    // number ("weather today" and "weather today 2026" are the same search).
    // The recent list keeps the last 400 queries across days, so the same
    // search never comes back.
    function queryKey(text) {
        return String(text || '').toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ').trim();
    }
    function querySeen(query, list) {
        const key = queryKey(query);
        if (!key) return true;
        const arr = Array.isArray(list) ? list : [];
        for (let i = 0; i < arr.length; i += 1) {
            const k = queryKey(arr[i]);
            if (!k) continue;
            if (k === key) return true;
            if (k.length >= 6 && key.length >= 6) {
                const short = k.length <= key.length ? k : key;
                const long = k.length <= key.length ? key : k;
                if (long.indexOf(short) === 0) {
                    const rest = long.slice(short.length).trim();
                    if (!rest || /^(20\d\d|\d+)$/.test(rest)) return true;
                }
            }
        }
        return false;
    }
    function recentQueries() {
        const out = [];
        const recent = state && Array.isArray(state.recentQueries) ? state.recentQueries : [];
        const used = state && state.used && Array.isArray(state.used.queries) ? state.used.queries : [];
        recent.forEach(function (q) { out.push(q); });
        used.forEach(function (q) { out.push(q); });
        return out;
    }
    function rememberQuery(query) {
        const q = cleanQuery(query);
        if (!q) return;
        if (!Array.isArray(state.recentQueries)) state.recentQueries = [];
        state.recentQueries.push(q);
        if (state.recentQueries.length > 400) state.recentQueries = state.recentQueries.slice(-300);
    }
    function queryVariant(base, seen) {
        const year = new Date().getFullYear();
        const mods = [' ' + year, ' tips', ' for beginners', ' near me', ' review', ' ideas', ' guide', ' ' + year + ' guide'];
        const b = cleanQuery(base);
        for (let i = 0; i < mods.length; i += 1) {
            const v = cleanQuery(b + mods[i]);
            if (v && !querySeen(v, seen)) return v;
        }
        return '';
    }
    function rotateUsed() {
        const key = todayKey();
        if (state.used.date !== key) {
            state.used = { date: key, queries: [] };
        }
        if (state.used.queries.length > 400) {
            state.used.queries = state.used.queries.slice(-250);
        }
        if (Array.isArray(state.recentQueries) && state.recentQueries.length > 400) {
            state.recentQueries = state.recentQueries.slice(-300);
        }
    }

    // 3.12.0: how often the user's own search words win over the built-in pool.
    const CUSTOM_QUERY_CHANCE = 0.35;
    function corpusPick() {
        rotateUsed();
        const seen = typeof recentQueries === 'function' ? recentQueries() : state.used.queries.map(q => q.toLowerCase());
        // 3.12.0: the user's own search words come first now and then.
        const custom = typeof parseCustomQueries === 'function' ? parseCustomQueries(state.customQueries) : [];
        if (custom.length > 0 && rand(0, 1) < CUSTOM_QUERY_CHANCE) {
            const freshCustom = custom.filter(function (q) { return typeof querySeen === 'function' ? !querySeen(q, seen) : !seen.includes(q.toLowerCase()); });
            if (freshCustom.length > 0) return freshCustom[randInt(0, freshCustom.length - 1)];
        }
        const hour = new Date().getHours();
        const list = corpusFor(queryLang());
        const pool = (hour < 8 || hour > 18) ? list.corpus.concat(list.hints) : list.corpus;
        const fresh = pool.filter(q => (typeof querySeen === 'function' ? !querySeen(q, seen) : !seen.includes(q.toLowerCase())));
        if (fresh.length > 0) return fresh[randInt(0, fresh.length - 1)];
        if (typeof queryVariant === 'function') {
            for (let i = 0; i < 12; i += 1) {
                const v = queryVariant(pool[randInt(0, pool.length - 1)], seen);
                if (v) return v;
            }
        }
        const hint = pool[randInt(0, pool.length - 1)];
        const year = new Date().getFullYear();
        return cleanQuery(hint + ' ' + year + ' guide');
    }

    // 2.49.0: Bing autosuggest gives fresh, related queries. The endpoint is
    // the same one Bing's own search box calls: ["seed", ["suggestion", ...]].
    // The call runs in the background and never blocks a search: when it fails
    // or is slow, the built-in corpus is used.
    let suggestBusy = false;

    function cleanSuggestion(text) {
        let s = String(text == null ? '' : text).replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim();
        if (!s) return '';
        if (/^https?:\/\//i.test(s) || /www\./i.test(s)) return '';
        if (s.length > 80) s = s.slice(0, 80).trim();
        if (s.length < 3) return '';
        return s;
    }
    function parseSuggestions(text) {
        let data = null;
        try { data = JSON.parse(String(text == null ? '' : text)); } catch (e) { return []; }
        if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
        const seed = String(data[0] == null ? '' : data[0]).trim().toLowerCase();
        const out = [];
        const seen = {};
        for (let i = 0; i < data[1].length && out.length < SUGGEST_MAX; i += 1) {
            const s = cleanSuggestion(data[1][i]);
            if (!s) continue;
            const key = s.toLowerCase();
            if (key === seed || seen[key]) continue;
            seen[key] = true;
            out.push(s);
        }
        return out;
    }
    function suggestUrl(query) {
        return SUGGEST_URL + encodeURIComponent(String(query || ''));
    }
    function queueSuggestions(list) {
        if (!Array.isArray(list) || !list.length) return 0;
        const seen = typeof recentQueries === 'function' ? recentQueries() : (Array.isArray(state.used.queries) ? state.used.queries : []);
        const queue = Array.isArray(state.suggestQueue) ? state.suggestQueue.slice() : [];
        const have = {};
        queue.forEach(function (q) { have[String(q).toLowerCase()] = true; });
        let added = 0;
        list.forEach(function (raw) {
            const s = cleanSuggestion(raw);
            if (!s) return;
            const key = String(s).toLowerCase();
            if (have[key]) return;
            if (typeof querySeen === 'function' ? querySeen(s, seen) : seen.some(function (q) { return String(q).toLowerCase() === key; })) return;
            have[key] = true;
            queue.push(s);
            added += 1;
        });
        state.suggestQueue = queue.slice(-SUGGEST_QUEUE_MAX);
        if (added > 0) { try { save(); } catch (e) { /* storage blocked */ } }
        return added;
    }
    function takeSuggestion() {
        const queue = Array.isArray(state.suggestQueue) ? state.suggestQueue.slice() : [];
        if (!queue.length) return '';
        const seen = typeof recentQueries === 'function' ? recentQueries() : (Array.isArray(state.used.queries) ? state.used.queries : []);
        while (queue.length) {
            const s = cleanSuggestion(queue.shift());
            if (!s) continue;
            if (typeof querySeen === 'function' ? querySeen(s, seen) : seen.some(function (q) { return String(q).toLowerCase() === s.toLowerCase(); })) continue;
            state.suggestQueue = queue;
            return s;
        }
        state.suggestQueue = [];
        return '';
    }
    // 3.8.0: related searches. Bing shows a "Related searches" block at the
    // bottom of the results page; a person clicks one now and then. The block
    // links carry FORM=QSRE (or sit in a b_rs box). relatedQueries reads them,
    // noteRelated keeps a small queue and takeRelated pops a fresh one.
    function relatedQueries(html) {
        const s = String(html || '');
        const out = [];
        const seen = {};
        const push = function (href) {
            const h = String(href || '').replace(/&amp;/g, '&');
            const qm = h.match(/[?&]q=([^&#]+)/);
            if (!qm) return;
            let q = '';
            try { q = decodeURIComponent(qm[1].replace(/\+/g, ' ')); } catch (e) { q = qm[1].replace(/\+/g, ' '); }
            q = cleanQuery(q);
            if (!q || q.length < 3) return;
            const key = q.toLowerCase();
            if (seen[key]) return;
            seen[key] = true;
            out.push(q);
        };
        const blocks = s.match(/<div[^>]*class="[^"]*\bb_rs\b[^"]*"[^>]*>[\s\S]{0,4000}?<\/div>/gi) || [];
        blocks.forEach(function (b) {
            const re = /<a\b[^>]*href="([^"]+)"/gi;
            let m;
            while ((m = re.exec(b)) && out.length < RELATED_QUEUE_MAX) push(m[1]);
        });
        const re2 = /<a\b[^>]*href="([^"]*[?&](?:amp;)?FORM=QSRE[^"]*)"[^>]*>/gi;
        let m2;
        while ((m2 = re2.exec(s)) && out.length < RELATED_QUEUE_MAX) push(m2[1]);
        return out;
    }
    function noteRelated(html) {
        const list = relatedQueries(html);
        if (!list.length) return 0;
        const seen = typeof recentQueries === 'function' ? recentQueries() : [];
        const queue = Array.isArray(state.relatedQueue) ? state.relatedQueue.slice() : [];
        const have = {};
        queue.forEach(function (q) { have[String(q).toLowerCase()] = true; });
        let added = 0;
        list.forEach(function (q) {
            const key = String(q).toLowerCase();
            if (have[key]) return;
            if (typeof querySeen === 'function' ? querySeen(q, seen) : false) return;
            have[key] = true;
            queue.push(q);
            added += 1;
        });
        state.relatedQueue = queue.slice(-RELATED_QUEUE_MAX);
        if (added > 0) { try { save(); } catch (e) { /* storage blocked */ } }
        return added;
    }
    function takeRelated() {
        const queue = Array.isArray(state.relatedQueue) ? state.relatedQueue.slice() : [];
        if (!queue.length) return '';
        const seen = typeof recentQueries === 'function' ? recentQueries() : [];
        while (queue.length) {
            const q = cleanQuery(queue.shift());
            if (!q) continue;
            if (typeof querySeen === 'function' ? querySeen(q, seen) : false) continue;
            state.relatedQueue = queue;
            return q;
        }
        state.relatedQueue = [];
        return '';
    }
    function prefetchSuggestions(query) {
        if (suggestBusy) return false;
        const q = cleanQuery(query);
        if (!q) return false;
        suggestBusy = true;
        const done = function (ok, text) {
            suggestBusy = false;
            if (!ok) return;
            try { queueSuggestions(parseSuggestions(text)); } catch (e) { /* optional */ }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: suggestUrl(q), timeout: 4000,
                    onload: function (res) { done(res && res.status >= 200 && res.status < 300, res ? res.responseText : ''); },
                    onerror: function () { done(false, ''); },
                    ontimeout: function () { done(false, ''); }
                });
                return true;
            }
            if (typeof fetch === 'function') {
                fetch(suggestUrl(q), { cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, ''); });
                return true;
            }
        } catch (e) { /* optional */ }
        suggestBusy = false;
        return false;
    }

    // Synchronous pick so a query ALWAYS exists; the run never waits on a
    // suggestion request that can stall for many seconds. 2.49.0: a queued
    // Bing suggestion goes first, then the corpus. The next suggestion is
    // fetched in the background after the pick. 3.8.0: now and then a related
    // search from the last results page goes first, like a person clicking one.
    function pickQueryNow() {
        rotateUsed();
        let query = '';
        if (typeof takeRelated === 'function' && Math.random() < RELATED_PICK_CHANCE) query = takeRelated();
        if (!query) query = takeSuggestion();
        if (!query) query = corpusPick();
        state.used.queries.push(query);
        if (typeof rememberQuery === 'function') rememberQuery(query);
        try { prefetchSuggestions(query); } catch (e) { /* optional */ }
        return query;
    }

    // ---- phases / progress -------------------------------------------------
    function phaseTotal(phase) {
        return phase === 'desktop' ? state.desktopCount : state.mobileCount;
    }
    function activePhases() {
        if (state.mode === 'desktop') return ['desktop'];
        if (state.mode === 'mobile') return ['mobile'];
        return ['desktop', 'mobile'];
    }
    function totalPlanned() {
        return activePhases().reduce(function (sum, p) { return sum + phaseTotal(p); }, 0);
    }
    function totalDone() {
        return activePhases().reduce(function (sum, p) { return sum + Math.min(state.progress[p], phaseTotal(p)); }, 0);
    }
    function nextPhase() {
        for (const p of activePhases()) {
            if (state.progress[p] < phaseTotal(p)) return p;
        }
        return null;
    }

