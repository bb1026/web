// ==UserScript==
// @name         FoFo 播放增强（上一集 / 下一集 / 播放历史 / 自动连播）
// @namespace    doubao.fofo.enhance
// @version      1.2.1
// @description  在影片详情页加"上一集、下一集"按钮、播放历史面板与自动连播；首页/列表页显示"继续观看"卡片；只读页面已有的 urlList 和 play()，不改动任何接口
// @match        *://*/*
// @updateURL    https://cdn.jsdelivr.net/gh/bb1026/web@main/scripts/fofo-enhance.user.js
// @downloadURL  https://cdn.jsdelivr.net/gh/bb1026/web@main/scripts/fofo-enhance.user.js
// @homepageURL  https://0515364.xyz/scripts/fofo-enhance.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    var HKEY = 'fofo_history_v1';     // 播放历史
    var AKEY = 'fofo_autonext_v1';    // 自动连播开关
    var RKEY = 'fofo_resume_v1';      // 跨页续播（sessionStorage）

    var state = { line: 0, idx: 0, sid: null, autoNext: localStorage.getItem(AKEY) === '1' };
    var list, lineNames, video, rawPlay, wrapped = false;

    /* ---------------- 等页面把 urlList / play 准备好 ---------------- */
    function boot(times) {
        times = times || 0;
        var ok = window.urlList && window.urlList.url_list && window.urlList.url_list.length &&
                 typeof window.play === 'function' && document.getElementById('video');
        if (ok) { init(); return; }
        // 首页 / 列表页 / 搜索页：没有播放器，3 秒内仍无 #video 就当非详情页，改显示"继续观看"卡片
        if (times >= 12 && !document.getElementById('video')) { showHomeCard(); return; }
        if (times > 40) return;                       // 10 秒还没好就放弃，非详情页直接退出
        setTimeout(function () { boot(times + 1); }, 250);
    }

    function init() {
        list = window.urlList.url_list;
        lineNames = window.urlList.source || [];
        video = document.getElementById('video');
        curTitle = pickTitle();
        hookPlay();
        renderBar();
        restoreResume();
        bindKeys();
        render();
        watchEnded();
        // 页面自己会在 ready 时播第 1 集，那次调用发生在我们接管之前，这里补一条记录
        setTimeout(function () {
            if (!state.sid && list[0] && list[0][0]) {
                state.sid = String(list[0][0].sid);
                pushHistory();
                render();
            }
        }, 1500);
    }

    /* ---------------- 基本工具 ---------------- */
    var curTitle = '';

    function pickTitle() {
        var t = document.title || '';
        var m = t.match(/《([^》]+)》/);
        return m ? m[1] : t.split(/[-_|]/)[0].trim();
    }

    function locate(sid) {
        sid = String(sid);
        for (var l = 0; l < list.length; l++) {
            for (var i = 0; i < list[l].length; i++) {
                if (String(list[l][i].sid) === sid) return { line: l, idx: i };
            }
        }
        return null;
    }

    function epTitle() {
        var it = list[state.line] && list[state.line][state.idx];
        return it ? (it.title || ('第' + (state.idx + 1) + '集')) : '—';
    }

    /* ---------------- 接管 play() ---------------- */
    function hookPlay() {
        if (wrapped || typeof window.play !== 'function') return;
        rawPlay = window.play;
        window.play = function (sid) {
            var p = locate(sid);
            if (p) {
                state.line = p.line;
                state.idx = p.idx;
                state.sid = String(sid);
                render();
                pushHistory();
            }
            return rawPlay.apply(this, arguments);
        };
        wrapped = true;
    }

    /* ---------------- 上一集 / 下一集 ---------------- */
    function go(delta) {
        var arr = list[state.line];
        if (!arr) return;
        var next = state.idx + delta;
        if (next < 0) { toast('已经是第一集了'); return; }
        if (next >= arr.length) {
            var nl = state.line + 1;
            if (nl < list.length && list[nl].length) {          // 本线路看完，自动跳到下一条线路的第 1 集
                window.play(list[nl][0].sid);
                toast('本线路已看完，已切到 ' + (lineNames[nl] || ('线路' + (nl + 1))) + ' 第 1 集');
            } else {
                toast('已经是最后一集了');
            }
            return;
        }
        window.play(arr[next].sid);
    }

    /* ---------------- 播放完自动下一集 ---------------- */
    function watchEnded() {
        if (!video || video.__fofoHooked) return;
        video.__fofoHooked = true;
        video.addEventListener('ended', function () {
            if (state.autoNext) go(1);
        });
    }

    /* ---------------- 播放历史 ---------------- */
    function readHistory() {
        try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch (e) { return []; }
    }

    function pushHistory() {
        var arr = readHistory();
        var rec = {
            id: location.pathname,
            url: location.origin + location.pathname,
            title: curTitle,
            line: lineNames[state.line] || '',
            ep: epTitle(),
            sid: state.sid,
            t: Date.now()
        };
        arr = arr.filter(function (x) { return !(x.id === rec.id && x.ep === rec.ep && x.line === rec.line); });
        arr.unshift(rec);
        if (arr.length > 300) arr = arr.slice(0, 300);
        localStorage.setItem(HKEY, JSON.stringify(arr));
        if (panel && panel.style.display === 'block') renderHistory();
    }

    function ago(ts) {
        var d = Math.floor((Date.now() - ts) / 1000);
        if (d < 60) return '刚刚';
        if (d < 3600) return Math.floor(d / 60) + ' 分钟前';
        if (d < 86400) return Math.floor(d / 3600) + ' 小时前';
        if (d < 86400 * 7) return Math.floor(d / 86400) + ' 天前';
        var t = new Date(ts);
        return (t.getMonth() + 1) + '/' + t.getDate();
    }

    function jump(rec) {
        if (rec.id === location.pathname && locate(rec.sid)) {
            window.play(rec.sid);
            return;
        }
        sessionStorage.setItem(RKEY, JSON.stringify({ id: rec.id, sid: rec.sid }));
        location.href = rec.url;
    }

    function restoreResume() {
        var raw = sessionStorage.getItem(RKEY);
        if (!raw) return;
        sessionStorage.removeItem(RKEY);
        try {
            var r = JSON.parse(raw);
            if (r.id === location.pathname && locate(r.sid)) {
                setTimeout(function () { window.play(r.sid); }, 300);
            }
        } catch (e) {}
    }

    /* ---------------- 首页 / 列表页：继续观看卡片 ---------------- */
    var homeCard;

    function showHomeCard() {
        if (homeCard || document.querySelector('.fofo-home-card')) return;
        if (sessionStorage.getItem('fofo_home_off') === '1' || !document.body) return;
        var arr = readHistory();
        if (!arr.length) return;                      // 没看过东西就不打扰

        var box = document.createElement('div');
        box.className = 'fofo-home-card';
        css(box, {
            position: 'fixed', right: '18px', bottom: '18px', width: '300px', maxWidth: '78vw',
            background: '#20232a', color: '#eee', border: '1px solid #3a3f47',
            borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,.45)',
            zIndex: '999999', fontSize: '13px', overflow: 'hidden', lineHeight: '1.5'
        });

        var html = '<div style="display:flex;align-items:center;justify-content:space-between;' +
                   'padding:8px 10px;border-bottom:1px solid #3a3f47;background:#272b33">' +
                   '<b>继续观看</b>' +
                   '<a href="javascript:;" data-act="close" style="color:#888;text-decoration:none;font-size:12px">收起</a>' +
                   '</div>';
        arr.slice(0, 6).forEach(function (r, i) {
            html += '<div data-item="' + i + '" style="padding:8px 10px;border-bottom:1px solid #2b2f36;cursor:pointer">' +
                    '<div style="color:#ffb400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                    (r.title || '未知影片') + (r.ep ? ' · ' + r.ep : '') + '</div>' +
                    '<div style="color:#8b9099;font-size:12px">' + (r.line || '') + ' · ' + ago(r.t) + '</div>' +
                    '</div>';
        });
        box.innerHTML = html;

        box.onclick = function (e) {
            var a = e.target.closest ? e.target.closest('a') : null;
            if (a) {
                if (a.dataset.act === 'close') {
                    sessionStorage.setItem('fofo_home_off', '1');
                    box.style.display = 'none';
                }
                return;
            }
            var item = e.target.closest ? e.target.closest('[data-item]') : null;
            if (!item) return;
            var rec = readHistory()[parseInt(item.dataset.item, 10)];
            if (rec) jump(rec);                       // 跳到详情页并自动播到那一集
        };

        document.body.appendChild(box);
        homeCard = box;
    }

    /* ---------------- UI ---------------- */
    var bar, btnPrev, btnNext, labNow, btnAuto, btnHist, panel;

    function css(el, obj) { for (var k in obj) el.style[k] = obj[k]; }

    function renderBar() {
        var anchor = document.querySelector('article.article-content') || video;
        if (!anchor || document.querySelector('.fofo-enh-bar')) return;

        bar = document.createElement('div');
        bar.className = 'fofo-enh-bar';
        css(bar, {
            display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
            margin: '8px 0 12px', padding: '8px 10px', background: '#20232a',
            borderRadius: '6px', color: '#eee', fontSize: '14px', lineHeight: '1.6'
        });

        btnPrev = mkBtn('⏮ 上一集', function () { go(-1); });
        labNow = document.createElement('span');
        css(labNow, { padding: '4px 8px', color: '#ffb400', fontWeight: 'bold' });
        btnNext = mkBtn('下一集 ⏭', function () { go(1); });
        btnAuto = mkBtn('', function () {
            state.autoNext = !state.autoNext;
            localStorage.setItem(AKEY, state.autoNext ? '1' : '0');
            render();
        });
        btnHist = mkBtn('📜 播放历史', function () { togglePanel(); });

        bar.appendChild(btnPrev);
        bar.appendChild(labNow);
        bar.appendChild(btnNext);
        bar.appendChild(btnAuto);
        bar.appendChild(btnHist);
        anchor.parentNode.insertBefore(bar, anchor.nextSibling);

        buildPanel();
    }

    function mkBtn(text, fn) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        css(b, {
            padding: '5px 12px', border: '1px solid #3a3f47', borderRadius: '4px',
            background: '#2c3038', color: '#eee', cursor: 'pointer', fontSize: '13px'
        });
        b.onmouseenter = function () { b.style.background = '#3a4048'; };
        b.onmouseleave = function () { b.style.background = '#2c3038'; };
        b.onclick = fn;
        return b;
    }

    function buildPanel() {
        panel = document.createElement('div');
        panel.className = 'fofo-enh-panel';
        css(panel, {
            display: 'none', position: 'fixed', right: '20px', bottom: '20px', width: '320px',
            maxHeight: '55vh', overflowY: 'auto', background: '#20232a', color: '#eee',
            border: '1px solid #3a3f47', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,.45)',
            zIndex: '999999', fontSize: '13px'
        });
        document.body.appendChild(panel);
    }

    function togglePanel() {
        if (!panel) return;
        panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
        if (panel.style.display === 'block') renderHistory();
    }

    function renderHistory() {
        var arr = readHistory();
        var html = '<div style="display:flex;align-items:center;justify-content:space-between;' +
                   'padding:8px 10px;border-bottom:1px solid #3a3f47">' +
                   '<b>播放历史</b><span>' +
                   '<a href="javascript:;" data-act="clear" style="color:#888;margin-right:10px">清空</a>' +
                   '<a href="javascript:;" data-act="close" style="color:#888">关闭</a></span></div>';
        if (!arr.length) {
            html += '<div style="padding:16px;color:#888">还没有记录，点一集开始吧</div>';
        } else {
            html += '<div>';
            arr.slice(0, 100).forEach(function (r, i) {
                html += '<div data-item="' + i + '" style="padding:8px 10px;border-bottom:1px solid #2b2f36;cursor:pointer">' +
                        '<div style="color:#ffb400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                        r.title + ' · ' + r.ep + '</div>' +
                        '<div style="color:#8b9099;font-size:12px">' + (r.line || '') + ' · ' + ago(r.t) + '</div>' +
                        '</div>';
            });
            html += '</div>';
        }
        panel.innerHTML = html;
        panel.onclick = function (e) {
            var a = e.target.closest ? e.target.closest('a') : null;
            if (a) {
                if (a.dataset.act === 'clear') {
                    if (confirm('清空全部播放历史？')) { localStorage.removeItem(HKEY); renderHistory(); }
                } else if (a.dataset.act === 'close') {
                    panel.style.display = 'none';
                }
                return;
            }
            var item = e.target.closest ? e.target.closest('[data-item]') : null;
            if (item) {
                var rec = readHistory()[parseInt(item.dataset.item, 10)];
                if (rec) { togglePanel(); jump(rec); }
            }
        };
    }

    function render() {
        if (!bar) return;
        var arr = list[state.line] || [];
        labNow.textContent = epTitle() + (lineNames[state.line] ? ' · ' + lineNames[state.line] : '');
        btnAuto.textContent = '自动连播：' + (state.autoNext ? '开' : '关');
        btnAuto.style.borderColor = state.autoNext ? '#ffb400' : '#3a3f47';
        btnPrev.disabled = state.idx <= 0;
        btnPrev.style.opacity = state.idx <= 0 ? 0.45 : 1;
        btnNext.disabled = state.idx >= arr.length - 1;
        btnNext.style.opacity = state.idx >= arr.length - 1 ? 0.45 : 1;
    }

    function toast(msg) {
        var d = document.createElement('div');
        d.textContent = msg;
        css(d, {
            position: 'fixed', left: '50%', top: '18%', transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,.82)', color: '#fff', padding: '8px 16px', borderRadius: '6px',
            zIndex: '999999', fontSize: '13px', pointerEvents: 'none'
        });
        document.body.appendChild(d);
        setTimeout(function () { d.remove(); }, 1800);
    }

    /* ---------------- 快捷键 ---------------- */
    function bindKeys() {
        document.addEventListener('keydown', function (e) {
            if (!e.altKey || e.ctrlKey || e.metaKey) return;
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
            if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        });
    }

    boot();
})();
