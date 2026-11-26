
(function () {
    'use strict';

    const CHAVE = 'buscaweb_aluno_analytics';

    const sessId = 'sess_' + Date.now().toString(36);
    const inicio = Date.now();

    let scrollMax = 0;
    let secAtual = null;
    let secIni = null;
    let formIni = false;
    let formEnv = false;

    function ler() {
        try {
            const dados = JSON.parse(localStorage.getItem(CHAVE) || '[]');
            return Array.isArray(dados) ? dados : [];
        } catch (e) {
            return [];
        }
    }

    function salvar(arr) {
        try {
            localStorage.setItem(CHAVE, JSON.stringify(arr));
        } catch (e) {
            console.warn('Não foi possível salvar os eventos.');
        }
    }

    function reg(tipo, dados = {}) {
        const arr = ler();

        arr.push({
            sessao: sessId,
            tipo: tipo,
            timestamp: Date.now(),
            url: location.href,
            viewport: {
                w: innerWidth,
                h: innerHeight
            },
            scrollY: scrollY,
            dados: dados
        });

        salvar(arr);
        atualizarUI();
    }

    function extrairSeoDom() {
        const h1s = document.querySelectorAll('h1');
        const imgs = [...document.querySelectorAll('img')];

        const noAlt = imgs.filter(function (img) {
            return !(img.getAttribute('alt') || '').trim();
        }).length;

        const txt = (document.body.innerText || '')
            .replace(/\s+/g, ' ')
            .trim();

        return {
            title: document.title,
            metaDescription:
                document.querySelector('meta[name="description"]')?.content || '',
            canonical:
                document.querySelector('link[rel="canonical"]')?.href || '',
            htmlLang: document.documentElement.lang || '',
            hasViewport: !!document.querySelector('meta[name="viewport"]'),
            h1Count: h1s.length,
            h2Count: document.querySelectorAll('h2').length,
            h3Count: document.querySelectorAll('h3').length,
            totalImages: imgs.length,
            imagesWithoutAlt: noAlt,
            hasSchemaJsonLd:
                !!document.querySelector('script[type="application/ld+json"]'),
            ctaCount: document.querySelectorAll(
                '[data-track],button,a.btn'
            ).length,
            wordCount: txt ? txt.split(' ').length : 0
        };
    }

    function atualizarUI() {
        const arr = ler();

        document.getElementById('stEv').textContent = arr.length;
        document.getElementById('stSc').textContent = scrollMax + '%';

        document.getElementById('stFm').textContent =
            arr.filter(x => x.tipo === 'form_submit').length;
    }

    // Visualização inicial
    reg('page_view', { titulo: document.title });

    // Captura de rolagem
    addEventListener('scroll', function () {
        const h = document.documentElement.scrollHeight - innerHeight;

        const p = h > 0
            ? Math.round((scrollY / h) * 100)
            : 0;

        if (p > scrollMax) {
            scrollMax = p;

            if (p % 25 === 0) {
                reg('scroll', { profundidade: p });
            }
        }

        atualizarUI();
    }, { passive: true });

    // Captura de cliques
    document.addEventListener('click', function (e) {
        if (e.target.closest('#dbgBox') ||
            e.target.closest('#dbgFab')) return;

        const cta = e.target.closest('[data-track]');

        if (cta) {
            reg('cta_click', {
                track: cta.getAttribute('data-track'),
                texto: (cta.textContent || '').trim().slice(0, 40),
                x: e.clientX,
                y: e.clientY
            });
        }

        reg('click', {
            x: e.clientX,
            y: e.clientY,
            scrollY: scrollY
        });
    });

    // Tempo nas seções
    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver(function (ents) {
            ents.forEach(function (en) {
                const n = en.target.getAttribute('data-section');

                if (en.isIntersecting) {
                    if (secAtual && secIni) {
                        reg('time_on_section', {
                            secao: secAtual,
                            duracao_s: Math.round((Date.now() - secIni) / 1000)
                        });
                    }

                    secAtual = n;
                    secIni = Date.now();

                } else if (secAtual === n && secIni) {
                    reg('time_on_section', {
                        secao: n,
                        duracao_s: Math.round((Date.now() - secIni) / 1000)
                    });

                    secAtual = null;
                    secIni = null;
                }
            });
        }, { threshold: 0.45 });

        document.querySelectorAll('[data-section]').forEach(function (s) {
            obs.observe(s);
        });
    }

    // Formulário
    const form = document.getElementById('formProjeto');

    form.addEventListener('input', function () {
        if (!formIni) {
            formIni = true;
            reg('form_start', {});
        }
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();

        formEnv = true;

        const nome = document.getElementById('nome').value.trim();
        const email = document.getElementById('email').value.trim();
        const msg = document.getElementById('msg').value.trim();

        reg('form_submit', {
            nome_mascarado: nome
                ? nome.split(' ')[0] + ' ***'
                : '***',

            email_mascarado: email.includes('@')
                ? email.slice(0, 2) + '***@' + email.split('@')[1]
                : '***',

            telefone_mascarado: '—',

            servico: document.getElementById('interesse').value,

            persona_hint: document.getElementById('persona').value,

            tem_mensagem: msg.length > 0,

            tamanho_mensagem: msg.length
        });

        document.getElementById('okMsg').style.display = 'block';

        form.reset();
    });

    // Encerramento da sessão
    addEventListener('pagehide', function () {
        if (formIni && !formEnv) {
            reg('form_abandon', {});
        }

        if (secAtual && secIni) {
            reg('time_on_section', {
                secao: secAtual,
                duracao_s: Math.round((Date.now() - secIni) / 1000)
            });
        }

        reg('exit', {
            duracao_total_s: Math.round((Date.now() - inicio) / 1000),
            scroll_max: scrollMax
        });
    });

    // Painel flutuante
    document.getElementById('dbgFab').onclick = function () {
        document.getElementById('dbgBox').classList.toggle('on');
        atualizarUI();
    };

    // Visualizar JSON
    document.getElementById('btnVer').onclick = function () {
        const payload = {
            schema: 'BuscaWeb-Site-Telemetry',
            seoMeta: extrairSeoDom(),
            eventos: ler()
        };

        document.getElementById('dbgJson').value =
            JSON.stringify(payload, null, 2);
    };

    // Exportar JSON
    document.getElementById('btnExp').onclick = function () {
        const payload = {
            schema: 'BuscaWeb-Site-Telemetry',
            exportedAt: new Date().toISOString(),
            seoMeta: extrairSeoDom(),
            eventos: ler()
        };

        const blob = new Blob(
            [JSON.stringify(payload, null, 2)],
            { type: 'application/json' }
        );

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');

        a.href = url;
        a.download = 'telemetria-projeto-' + sessId + '.json';

        a.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    // Importar JSON
    document.getElementById('btnImp').onclick = function () {
        document.getElementById('impFile').click();
    };

    document.getElementById('impFile').onchange = function (e) {
        const f = e.target.files[0];

        if (!f) return;

        const rd = new FileReader();

        rd.onload = function () {
            try {
                const parsed = JSON.parse(rd.result);

                const incoming = Array.isArray(parsed)
                    ? parsed
                    : Array.isArray(parsed.eventos)
                        ? parsed.eventos
                        : null;

                if (!incoming) {
                    alert('JSON inválido.');
                    return;
                }

                if (incoming.length > 10000) {
                    alert('Arquivo muito grande para importar.');
                    return;
                }

                const atual = ler();

                salvar(atual.concat(incoming));

                atualizarUI();

                alert('✅ ' + incoming.length + ' evento(s) importado(s)!');

            } catch (err) {
                alert('Erro ao ler JSON: ' + err.message);
            } finally {
                e.target.value = '';
            }
        };

        rd.readAsText(f);
    };

    // Limpar eventos
    document.getElementById('btnClr').onclick = function () {
        if (confirm('Limpar eventos locais?')) {
            localStorage.removeItem(CHAVE);

            document.getElementById('dbgJson').value = '';

            atualizarUI();
        }
    };

    atualizarUI();

})();
