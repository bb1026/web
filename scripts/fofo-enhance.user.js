// ==UserScript==
// @name         FoFo 播放增强（上一集 / 下一集 / 播放历史 / 自动连播）
// @namespace    doubao.fofo.enhance
// @version      1.5.6
// @description  详情页增强：上一集、下一集、自动连播、片头片尾按秒跳广告、清晰度切换、线路切换、选集面板、小窗播放、倍速、播放进度记忆、播放历史（同一部剧只留最近一集，最多 30 条，可单条删除）；首页显示"继续观看"卡片。只读页面已有的 urlList / play() / hls，不改动任何接口
// @match        *://*/*
// @updateURL    https://0515364.xyz/scripts/fofo-enhance.user.js
// @downloadURL  https://0515364.xyz/scripts/fofo-enhance.user.js
// @homepageURL  https://0515364.xyz/scripts/fofo-enhance.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    var BOOT_TS = Date.now();   // 页面加载时刻
    var userActed = false;      // 用户有没有真的点过东西

    var HKEY = 'fofo_history_v1';     // 播放历史
    var AKEY = 'fofo_autonext_v1';    // 自动连播
    var RKEY = 'fofo_resume_v1';      // 跨页续播（sessionStorage）
    var LKEY = 'fofo_last_v1';        // 每部剧最近看的集（刷新后回到这一集）
    var SKEY = 'fofo_settings_v1';    // 片头/片尾跳过秒数、倍速
    var PKEY = 'fofo_pos_v1';         // 每集播放进度

    function readJSON(k, def) {
        try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; }
    }

    var setting = readJSON(SKEY, { skipStart: 0, skipEnd: 0, rate: 1, histLimit: 30 });
    if (typeof setting.skipStart !== 'number') setting.skipStart = 0;
    if (typeof setting.skipEnd !== 'number') setting.skipEnd = 0;
    if (typeof setting.rate !== 'number') setting.rate = 1;
    setting.histLimit = Math.min(30, Math.max(1, parseInt(setting.histLimit, 10) || 30));

    var state = {
        line: 0, idx: 0, sid: null,
        autoNext: localStorage.getItem(AKEY) === '1',
        skipStart: setting.skipStart, skipEnd: setting.skipEnd, rate: setting.rate
    };
    var list, lineNames, video, rawPlay, wrapped = false, lastPosSave = 0, curTitle = '';

    function boot(times) {
        times = times || 0;
        var ok = window.urlList && window.urlList.url_list && window.urlList.url_list.length &&
                 typeof window.play === 'function' && document.getElementById('video');
        if (ok) { init(); return; }
        if (times >= 12 && !document.getElementById('video')) { showHomeCard(); return; }
        if (times > 40) return;
        setTimeout(function () { boot(times + 1); }, 250);
    }

    function init() {
        list = window.urlList.url_list;
        lineNames = window.urlList.source || [];
        video = document.getElementById('video');
        curTitle = pickTitle();
        hookPlay();
        renderBar();
        hookVideo();
        restoreResume();
        ensureCss();
        markSiteEpisodes();
        setInterval(markSiteEpisodes, 4000);
        setTimeout(function () {
            if (!state.sid && list[0] && list[0][0]) {
                state.sid = String(list[0][0].sid);
                pushHistory();
                render();
            }
            refreshQuality();
            maybeRestore();
        }, 1500);
    }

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

    function hookPlay() {
        if (wrapped || typeof window.play !== 'function') return;
        rawPlay = window.play;
        window.play = function (sid) {
            var p = locate(sid);
            if (p) {
                state.line = p.line;
                state.idx = p.idx;
                state.sid = String(sid);
                if (video) { video.__fofoSkipDone = false; video.__fofoEndDone = false; video.__fofoMuted = false; }
                render();
                pushHistory();
                saveLast(sid, p.line, p.idx);
                markSiteEpisodes();
                if (seekWatch) { clearInterval(seekWatch); seekWatch = null; }
            }
            var r = rawPlay.apply(this, arguments);
            setTimeout(function () { refreshQuality(); applyRate(); }, 1200);
            setTimeout(function () { keepPlaying(12000); }, 900);
            return r;
        };
        wrapped = true;
    }

    function go(delta) {
        var arr = list[state.line];
        if (!arr) return;
        var next = state.idx + delta;
        if (next < 0) { toast('已经是第一集了'); return; }
        if (next >= arr.length) {
            var nl = state.line + 1;
            if (nl < list.length && list[nl].length) {
                window.play(list[nl][0].sid);
                toast('本线路已看完，已切到 ' + (lineNames[nl] || ('线路' + (nl + 1))) + ' 第 1 集');
            } else { toast('已经是最后一集了'); }
            return;
        }
        window.play(arr[next].sid);
    }

    function flushPos() {
        if (!video || !state.sid || !video.currentTime) return;
        var pos = readJSON(PKEY, {});
        pos[state.sid] = Math.round(video.currentTime);
        try { localStorage.setItem(PKEY, JSON.stringify(pos)); } catch (e) {}
        var arr = readHistory();
        for (var i = 0; i < arr.length; i++) {
            if (arr[i].id === location.pathname) { arr[i].pos = pos[state.sid]; break; }
        }
        try { localStorage.setItem(HKEY, JSON.stringify(arr)); } catch (e) {}
    }
    window.addEventListener('pagehide', flushPos);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flushPos(); });

    function hookVideo() {
        if (!video || video.__fofoHooked) return;
        video.__fofoHooked = true;
        video.addEventListener('loadedmetadata', function () { applyStartSkip(); applyRate(); });
        video.addEventListener('play', function () { applyStartSkip(); applyRate(); });
        video.addEventListener('timeupdate', function () {
            if (!video.duration) return;
            if (state.skipEnd > 0 && !video.__fofoEndDone &&
                isFinite(video.duration) && video.duration > 180 &&
                video.currentTime > 30 && state.skipEnd < video.duration * 0.5 &&
                video.duration - video.currentTime <= state.skipEnd) {
                video.__fofoEndDone = true;
                if (state.autoNext) { go(1); }
                else { try { video.currentTime = video.duration; } catch (e) {} }
            }
            var now = Date.now();
            if (now - lastPosSave > 5000 && state.sid) {
                lastPosSave = now;
                var pos = readJSON(PKEY, {});
                pos[state.sid] = Math.round(video.currentTime);
                try { localStorage.setItem(PKEY, JSON.stringify(pos)); } catch (e) {}
            }
        });
        video.addEventListener('ended', function () { if (state.autoNext) go(1); });
    }

    var lastUserAct = 0;
    var pendingUnmute = false;
    function markUserAct() {
        lastUserAct = Date.now();
        userActed = true;
        if (pendingUnmute && video) {
            pendingUnmute = false;
            try { video.muted = false; } catch (e) {}
            toast('声音已恢复');
        }
    }
    document.addEventListener('mousedown', markUserAct, true);
    document.addEventListener('keydown', markUserAct, true);
    document.addEventListener('touchstart', markUserAct, true);

    var seekWatch = null;
    var lastAutoPlay = 0;
    /* 只跳一次，2 秒后仍停在开头才补第二次；全程不碰 play，交给下面的 keepPlaying */
    function skipTo(dest) {
        if (!video) return;
        if (seekWatch) { clearTimeout(seekWatch); seekWatch = null; }
        try { video.currentTime = dest; } catch (e) {}
        seekWatch = setTimeout(function () {
            seekWatch = null;
            if (!video || video.seeking) return;
            if (Date.now() - lastUserAct < 3000) return;
            if (video.currentTime < dest - 15) { try { video.currentTime = dest; } catch (e) {} }
        }, 2000);
    }

    function applyStartSkip() {
        if (!video || video.__fofoSkipDone || !video.duration) return;
        if (!isFinite(video.duration) || video.duration <= 60) { video.__fofoSkipDone = true; return; }
        var want = state.skipStart;
        var fromPos = false;
        var pos = readJSON(PKEY, {})[state.sid];
        if (pos && pos > (want || 0) + 3 && pos < video.duration - 30) { want = pos; fromPos = true; }
        /* 目标位置必须落在正片区间，别贴着头尾乱跳 */
        if (!(want > 0 && want < video.duration - 5)) { video.__fofoSkipDone = true; return; }
        if (video.readyState < 2 && video.currentTime === 0) {
            if (!video.__fofoSkipWait) {
                video.__fofoSkipWait = true;
                var n = 0;
                var iv = setInterval(function () {
                    n++;
                    if (!video || video.__fofoSkipDone || n > 40) { clearInterval(iv); return; }
                    if (video.readyState >= 2) { clearInterval(iv); video.__fofoSkipWait = false; applyStartSkip(); }
                }, 500);
            }
            return;
        }
        video.__fofoSkipDone = true;
        video.__fofoSkipWait = false;
        skipTo(want);
        if (!fromPos && state.skipStart > 0) toast('已跳过片头 ' + state.skipStart + ' 秒');
    }

    var playWatch = null;
    /* 只在"我们刚刚发起起播"时补一两次：一播起来就彻底收手，绝不到处抢 play */
    function keepPlaying(ms) {
        if (!video) return;
        lastAutoPlay = Date.now();
        if (playWatch) { clearInterval(playWatch); playWatch = null; }
        var waited = 0;
        var limit = ms || 8000;
        var tries = 0;
        playWatch = setInterval(function () {
            waited += 800;
            if (!video || waited > limit) { clearInterval(playWatch); playWatch = null; return; }
            if (Date.now() - lastUserAct < 2500) { clearInterval(playWatch); playWatch = null; return; }
            if (!video.paused) { clearInterval(playWatch); playWatch = null; return; }
            if (video.readyState < 2) return;
            if (tries >= 2) { clearInterval(playWatch); playWatch = null; return; }
            tries++;
            try {
                var pr = video.play();
                if (pr && pr.catch) pr.catch(function () {
                    if (video.__fofoMuted) return;
                    video.__fofoMuted = true;
                    try {
                        video.muted = true;
                        var p2 = video.play();
                        if (p2 && p2.catch) p2.catch(function () {});
                        pendingUnmute = true;
                        toast('已静音自动播放，点一下页面任意处即可恢复声音');
                    } catch (e) {}
                });
            } catch (e) {}
        }, 800);
    }

    function applyRate() {
        if (video && state.rate) { try { video.playbackRate = state.rate; } catch (e) {} }
    }

    function qualityLevels() {
        var h = window.hls;
        if (!h || !h.levels || !h.levels.length) return [];
        var out = [];
        for (var i = 0; i < h.levels.length; i++) {
            var l = h.levels[i];
            out.push({ i: i, name: l.height ? (l.height + 'P') : (Math.round((l.bitrate || 0) / 1000) + 'k') });
        }
        return out;
    }

    function refreshQuality() {
        if (!selQuality) return;
        var lv = qualityLevels();
        var h = window.hls;
        var cur = h && typeof h.currentLevel === 'number' ? h.currentLevel : -1;
        var html = '<option value="-1">自动</option>';
        for (var k = 0; k < lv.length; k++) {
            html += '<option value="' + lv[k].i + '"' + (lv[k].i === cur ? ' selected' : '') + '>' + lv[k].name + '</option>';
        }
        selQuality.innerHTML = html;
        selQuality.disabled = lv.length === 0;
    }

    function switchLine(lineIdx) {
        var arr = list[lineIdx];
        if (!arr || !arr.length) return;
        var idx = Math.min(state.idx, arr.length - 1);
        window.play(arr[idx].sid);
        toast('已切到 ' + (lineNames[lineIdx] || ('线路' + (lineIdx + 1))) + ' 第 ' + (idx + 1) + ' 集');
    }

    function pip() {
        if (!video) return;
        if (document.pictureInPictureElement) { document.exitPictureInPicture(); return; }
        if (video.requestPictureInPicture) {
            video.requestPictureInPicture().catch(function () { toast('这个浏览器不支持小窗'); });
        } else if (video.webkitSetPresentationMode) {
            try {
                video.webkitSetPresentationMode(
                    video.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
            } catch (e) { toast('这个浏览器不支持小窗'); }
        } else { toast('这个浏览器不支持小窗'); }
    }

    function readHistory() {
        try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch (e) { return []; }
    }

    function fmtTime(sec) {
        sec = Math.max(0, Math.floor(sec || 0));
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s2 = sec % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') + m : m) + ':' + (s2 < 10 ? '0' : '') + s2;
    }

    /* 这条历史记录看到第几秒 */
    function progressOf(rec) {
        var pos = rec && rec.sid ? readJSON(PKEY, {})[rec.sid] : 0;
        if (!pos && rec && rec.pos) pos = rec.pos;
        return pos || 0;
    }

    function pushHistory() {
        var arr = readHistory();
        var rec = {
            id: location.pathname, url: location.origin + location.pathname, title: curTitle,
            line: lineNames[state.line] || '', ep: epTitle(), sid: state.sid, t: Date.now(),
            pos: (readJSON(PKEY, {})[state.sid] || 0)
        };
        // 同一部影视只保留最近那一集：按详情页路径去重
        arr = arr.filter(function (x) { return x.id !== rec.id; });
        arr.unshift(rec);
        var lim = Math.min(30, Math.max(1, parseInt(setting.histLimit, 10) || 30));
        if (arr.length > lim) arr = arr.slice(0, lim);
        localStorage.setItem(HKEY, JSON.stringify(arr));
        if (histPanel && histPanel.style.display === 'block') renderHistory();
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
        if (rec.id === location.pathname && locate(rec.sid)) { window.play(rec.sid); keepPlaying(12000); return; }
        sessionStorage.setItem(RKEY, JSON.stringify({ id: rec.id, sid: rec.sid }));
        location.href = rec.url;
    }

    function saveLast(sid, line, idx) {
        /* 页面刚打开时的自动起播（通常是第 1 集）不能盖掉上次的集数 */
        if (!userActed && Date.now() - BOOT_TS < 3000) return;
        var m = readJSON(LKEY, {});
        m[location.pathname] = { sid: String(sid), line: line, idx: idx, t: Date.now() };
        try { localStorage.setItem(LKEY, JSON.stringify(m)); } catch (e) {}
    }

    var restoredAny = false;
    /* 刷新或重进详情页：上次看第 N 集，就从第 N 集开始，不要跳回第一集 */
    function maybeRestore() {
        if (restoredAny) return;
        restoredAny = true;
        var rec = readJSON(LKEY, {})[location.pathname];
        if (!rec || !rec.sid) return;
        if (String(rec.sid) === String(state.sid)) return;
        var p = locate(rec.sid);
        if (!p) return;
        window.play(rec.sid);
        var it = list[p.line] && list[p.line][p.idx];
        toast('已回到上次看的 ' + (it && it.title ? it.title : ('第' + (p.idx + 1) + '集')));
    }

    function restoreResume() {
        var raw = sessionStorage.getItem(RKEY);
        if (!raw) return;
        sessionStorage.removeItem(RKEY);
        try {
            var r = JSON.parse(raw);
            if (r.id !== location.pathname || !locate(r.sid)) return;
            var tries = 0;
            var iv = setInterval(function () {
                tries++;
                var ready = !!window.hls || (video && video.readyState >= 1);
                if (!ready && tries <= 12) return;
                clearInterval(iv);
                if (String(state.sid) === String(r.sid)) { keepPlaying(12000); return; }
                window.play(r.sid);
                toast('继续上次那一集');
            }, 250);
        } catch (e) {}
    }

    var homeCard;

    function showHomeCard() {
        if (homeCard || document.querySelector('.fofo-home-card')) return;
        if (sessionStorage.getItem('fofo_home_off') === '1' || !document.body) return;
        var arr = readHistory();
        if (!arr.length) return;
        var box = document.createElement('div');
        box.className = 'fofo-home-card';
        css(box, {
            position: 'fixed', right: '18px', bottom: '18px', width: '300px', maxWidth: '78vw',
            background: '#20232a', color: '#eee', border: '1px solid #3a3f47',
            borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,.45)',
            zIndex: '999999', fontSize: '13px', overflow: 'hidden', lineHeight: '1.5'
        });
        var html = '<div style="display:flex;align-items:center;justify-content:space-between;' +
                   'padding:8px 10px;border-bottom:1px solid #3a3f47;background:#272b33"><b>继续观看</b>' +
                   '<a href="javascript:;" data-act="close" style="color:#888;text-decoration:none;font-size:12px">收起</a></div>';
        arr.slice(0, 6).forEach(function (r, i) {
            html += '<div data-item="' + i + '" style="padding:8px 10px;border-bottom:1px solid #2b2f36;cursor:pointer">' +
                    '<div style="color:#ffb400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                    (r.title || '未知影片') + (r.ep ? ' · ' + r.ep : '') + '</div>' +
                    '<div style="color:#8b9099;font-size:12px">' +
                    (r.line ? r.line + ' · ' : '') +
                    (progressOf(r) ? '看到 ' + fmtTime(progressOf(r)) + ' · ' : '') +
                    ago(r.t) + '</div></div>';
        });
        box.innerHTML = html;
        box.onclick = function (e) {
            var a = e.target.closest ? e.target.closest('a') : null;
            if (a) {
                if (a.dataset.act === 'close') { sessionStorage.setItem('fofo_home_off', '1'); box.style.display = 'none'; }
                return;
            }
            var item = e.target.closest ? e.target.closest('[data-item]') : null;
            if (!item) return;
            var rec = readHistory()[parseInt(item.dataset.item, 10)];
            if (rec) jump(rec);
        };
        document.body.appendChild(box);
        homeCard = box;
    }

    var bar, btnPrev, btnNext, labNow, btnAuto, btnHist, btnEp, btnSet, btnPip,
        selLine, selQuality, selRate, histPanel, epPanel, setPanel;

    function css(el, obj) { for (var k in obj) el.style[k] = obj[k]; }

    function ensureCss() {
        if (document.getElementById('fofo-enh-style')) return;
        var st = document.createElement('style');
        st.id = 'fofo-enh-style';
        st.textContent =
            'li.fofo-ep-cur,li.fofo-ep-cur a{box-shadow:inset 0 0 0 2px #ffb400!important;' +
            'color:#c8860a!important;font-weight:700!important}' +
            'li.fofo-ep-seen,li.fofo-ep-seen a{color:#0a8f4a!important;font-weight:600!important}';
        (document.head || document.documentElement).appendChild(st);
    }

    /* 给站点自己那一排选集按钮打标：当前集 / 看过 / 没看过 */
    function markSiteEpisodes() {
        ensureCss();
        var as = document.querySelectorAll('a[onclick^="play("]');
        if (!as.length) return;
        var pos = readJSON(PKEY, {});
        var cur = String(state.sid || '');
        for (var i = 0; i < as.length; i++) {
            var a = as[i];
            var m = (a.getAttribute('onclick') || '').match(/play\(['"]?(\d+)/);
            if (!m) continue;
            var sid = m[1];
            var seen = (pos[sid] || 0) > 60;
            var isCur = sid === cur;
            var li = a.closest ? a.closest('li') : null;
            if (a.classList) {
                a.classList.toggle('fofo-ep-cur', isCur);
                a.classList.toggle('fofo-ep-seen', seen && !isCur);
            }
            if (li && li.classList) {
                li.classList.toggle('fofo-ep-cur', isCur);
                li.classList.toggle('fofo-ep-seen', seen && !isCur);
            }
        }
    }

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
        selLine = mkSelect(function (v) { switchLine(parseInt(v, 10)); });
        selQuality = mkSelect(function (v) {
            var h = window.hls;
            if (!h) return;
            var n = parseInt(v, 10);
            h.currentLevel = n >= 0 ? n : -1;
            toast(n < 0 ? '清晰度：自动' : '已切到 ' + selQuality.options[selQuality.selectedIndex].text);
        });
        selQuality.disabled = true;
        selQuality.title = '等播放开始后可切换清晰度';
        selRate = mkSelect(function (v) {
            state.rate = parseFloat(v); setting.rate = state.rate; saveSetting(); applyRate();
            toast('倍速：' + state.rate + '×');
        });
        [0.75, 1, 1.25, 1.5, 2].forEach(function (r) {
            var o = document.createElement('option');
            o.value = r; o.textContent = r + '×';
            selRate.appendChild(o);
        });
        selRate.value = String(state.rate || 1);
        btnEp = mkBtn('📑 选集', function () { togglePanel('ep'); });
        btnSet = mkBtn('⚙ 设置', function () { togglePanel('set'); });
        btnPip = mkBtn('🪟 小窗', pip);
        btnAuto = mkBtn('', function () {
            state.autoNext = !state.autoNext;
            localStorage.setItem(AKEY, state.autoNext ? '1' : '0');
            render();
        });
        btnHist = mkBtn('📜 历史', function () { togglePanel('hist'); });
        [btnPrev, labNow, btnNext, selLine, selQuality, selRate, btnEp, btnPip, btnAuto, btnHist, btnSet]
            .forEach(function (el) { bar.appendChild(el); });
        anchor.parentNode.insertBefore(bar, anchor.nextSibling);
        buildPanels();
        fillLines();
    }

    function mkBtn(text, fn) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        css(b, {
            padding: '5px 10px', border: '1px solid #3a3f47', borderRadius: '4px',
            background: '#2c3038', color: '#eee', cursor: 'pointer', fontSize: '13px'
        });
        b.onmouseenter = function () { b.style.background = '#3a4048'; };
        b.onmouseleave = function () { b.style.background = '#2c3038'; };
        b.onclick = fn;
        return b;
    }

    function mkSelect(fn) {
        var s = document.createElement('select');
        css(s, {
            padding: '5px 6px', border: '1px solid #3a3f47', borderRadius: '4px',
            background: '#2c3038', color: '#eee', fontSize: '13px', maxWidth: '130px'
        });
        s.onchange = function () { fn(s.value); };
        return s;
    }

    function fillLines() {
        selLine.innerHTML = '';
        for (var i = 0; i < list.length; i++) {
            var o = document.createElement('option');
            o.value = i;
            o.textContent = lineNames[i] || ('线路' + (i + 1));
            selLine.appendChild(o);
        }
        selLine.value = String(state.line);
    }

    function mkPanel() {
        var p = document.createElement('div');
        css(p, {
            display: 'none', position: 'fixed', right: '20px', bottom: '20px', width: '340px',
            maxHeight: '60vh', overflowY: 'auto', background: '#20232a', color: '#eee',
            border: '1px solid #3a3f47', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,.45)',
            zIndex: '999999', fontSize: '13px'
        });
        return p;
    }

    function buildPanels() {
        histPanel = mkPanel(); epPanel = mkPanel(); setPanel = mkPanel();
        document.body.appendChild(histPanel);
        document.body.appendChild(epPanel);
        document.body.appendChild(setPanel);
    }

    function head(title) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;' +
               'padding:8px 10px;border-bottom:1px solid #3a3f47;background:#272b33"><b>' + title + '</b>' +
               '<a href="javascript:;" data-act="close" style="color:#888;text-decoration:none;font-size:12px">关闭</a></div>';
    }

    function togglePanel(which) {
        var map = { hist: histPanel, ep: epPanel, set: setPanel };
        var target = map[which];
        ['hist', 'ep', 'set'].forEach(function (k) {
            if (map[k] && map[k] !== target) map[k].style.display = 'none';
        });
        if (!target) return;
        if (target.style.display === 'block') { target.style.display = 'none'; return; }
        target.style.display = 'block';
        if (which === 'hist') renderHistory();
        if (which === 'ep') renderEpisodes();
        if (which === 'set') renderSettings();
    }

    function renderHistory() {
        var arr = readHistory();
        var html = head('播放历史');
        if (!arr.length) {
            html += '<div style="padding:16px;color:#888">还没有记录，点一集开始吧</div>';
        } else {
            arr.slice(0, 30).forEach(function (r, i) {
                html += '<div data-item="' + i + '" style="display:flex;align-items:center;padding:8px 10px;' +
                        'border-bottom:1px solid #2b2f36;cursor:pointer">' +
                        '<div style="flex:1;min-width:0">' +
                        '<div style="color:#ffb400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                        r.title + ' · ' + r.ep + '</div>' +
                        '<div style="color:#8b9099;font-size:12px">' +
                        (r.line ? r.line + ' · ' : '') +
                        (progressOf(r) ? '看到 ' + fmtTime(progressOf(r)) + ' · ' : '') +
                        ago(r.t) + '</div></div>' +
                        '<a href="javascript:;" data-del="' + i + '" title="删除这条" ' +
                        'style="color:#666;text-decoration:none;padding:0 6px;font-size:13px">✕</a></div>';
            });
            html += '<div style="padding:8px 10px;text-align:center">' +
                    '<a href="javascript:;" data-act="clear" style="color:#888;text-decoration:none">清空历史</a></div>';
        }
        histPanel.innerHTML = html;
        histPanel.onclick = function (e) {
            var a = e.target.closest ? e.target.closest('a') : null;
            if (a) {
                if (a.dataset.act === 'clear') {
                    if (confirm('清空全部播放历史？')) { localStorage.removeItem(HKEY); renderHistory(); }
                } else if (a.dataset.act === 'close') { histPanel.style.display = 'none'; }
                else if (a.dataset.del != null) {
                    var all = readHistory();
                    all.splice(parseInt(a.dataset.del, 10), 1);
                    try { localStorage.setItem(HKEY, JSON.stringify(all)); } catch (err) {}
                    renderHistory();
                }
                return;
            }
            var item = e.target.closest ? e.target.closest('[data-item]') : null;
            if (item) {
                var rec = readHistory()[parseInt(item.dataset.item, 10)];
                if (rec) { histPanel.style.display = 'none'; jump(rec); }
            }
        };
    }

    function renderEpisodes() {
        var arr = list[state.line] || [];
        var html = head('选集 · ' + (lineNames[state.line] || '') + '（共 ' + arr.length + ' 集）');
        var seenMap = readJSON(PKEY, {});
        html += '<div style="padding:6px 12px 0;color:#8b9099;font-size:12px">橙底=正在播 · 绿字=看过 · 灰字=没看过</div>';
        html += '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:10px">';
        arr.forEach(function (it, i) {
            var on = i === state.idx;
            var seen = (seenMap[String(it.sid)] || 0) > 60;
            var bg = on ? '#ffb400' : (seen ? '#22322a' : 'transparent');
            var bd = on ? '#ffb400' : (seen ? '#2f6b46' : '#3a3f47');
            var col = on ? '#111' : (seen ? '#3ddc84' : '#ddd');
            html += '<a href="javascript:;" data-ep="' + i + '" style="text-align:center;padding:6px 2px;border-radius:4px;' +
                    'background:' + bg + ';border:1px solid ' + bd + ';color:' + col +
                    ';text-decoration:none;font-size:12px' + (on ? ';font-weight:700' : '') + '">' + (i + 1) + '</a>';
        });
        html += '</div>';
        epPanel.innerHTML = html;
        epPanel.onclick = function (e) {
            var a = e.target.closest ? e.target.closest('a') : null;
            if (!a) return;
            if (a.dataset.act === 'close') { epPanel.style.display = 'none'; return; }
            if (a.dataset.ep != null) {
                var it = list[state.line][parseInt(a.dataset.ep, 10)];
                if (it) window.play(it.sid);
            }
        };
        var cur = epPanel.querySelector('[data-ep="' + state.idx + '"]');
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' });
    }

    function renderSettings() {
        var inp = 'style="width:70px;background:#2c3038;color:#eee;border:1px solid #3a3f47;border-radius:4px;padding:2px 6px"';
        var html = head('设置');
        html += '<div style="padding:12px 10px;line-height:2.1">' +
                '<div>片头广告跳过 <input data-k="skipStart" type="number" min="0" step="5" value="' + state.skipStart + '" ' + inp + '> 秒</div>' +
                '<div>片尾广告跳过 <input data-k="skipEnd" type="number" min="0" step="5" value="' + state.skipEnd + '" ' + inp + '> 秒</div>' +
                '<div>历史最多保留 <input data-k="histLimit" type="number" min="1" max="30" step="1" value="' + setting.histLimit + '" ' + inp + '> 条（上限 30）</div>' +
                '<div style="color:#8b9099;font-size:12px;line-height:1.6">片头填 90 就每次开局从 90 秒开始；片尾填 30 就是剩 30 秒时直接进下一集（需开着自动连播）。看过的集会自动续到上次进度。填 0 表示不跳。</div>' +
                '<div style="margin-top:8px"><button data-act="save" style="padding:5px 14px;background:#2c3038;color:#eee;' +
                'border:1px solid #3a3f47;border-radius:4px;cursor:pointer">保存</button></div></div>';
        setPanel.innerHTML = html;
        setPanel.onclick = function (e) {
            var t = e.target;
            if (t.dataset && t.dataset.act === 'close') {
                if (hasSettingChanged()) commitSettings(); else cancelPanel();
                return;
            }
            if (t.dataset && t.dataset.act === 'save') { commitSettings(); }
        };
    }

    /* 设置面板里填的值真正落地；silent=true 表示被"点外面/按 Esc"触发的自动保存 */
    function commitSettings() {
        if (!setPanel || setPanel.style.display !== 'block') return;
        var i1 = setPanel.querySelector('[data-k="skipStart"]');
        var i2 = setPanel.querySelector('[data-k="skipEnd"]');
        var i3 = setPanel.querySelector('[data-k="histLimit"]');
        if (i1) state.skipStart = Math.max(0, parseInt(i1.value, 10) || 0);
        if (i2) state.skipEnd = Math.max(0, parseInt(i2.value, 10) || 0);
        if (i3) setting.histLimit = Math.min(30, Math.max(1, parseInt(i3.value, 10) || 30));
        if (video) { video.__fofoSkipDone = false; video.__fofoEndDone = false; }
        saveSetting();
        var a2 = readHistory().slice(0, setting.histLimit);
        try { localStorage.setItem(HKEY, JSON.stringify(a2)); } catch (e) {}
        setPanel.style.display = 'none';
        toast('已保存：片头跳 ' + state.skipStart + ' 秒，片尾跳 ' + state.skipEnd + ' 秒，历史保留 ' + setting.histLimit + ' 条');
    }

    /* 关闭所有面板；设置面板还有改动就直接保存，等于"点旁边就保存" */
    function closePanels() {
        if (setPanel && setPanel.style.display === 'block' && hasSettingChanged()) commitSettings();
        [histPanel, epPanel, setPanel].forEach(function (p) { if (p) p.style.display = 'none'; });
    }

    function cancelPanel() {
        setPanel.style.display = 'none';
    }

    function hasSettingChanged() {
        if (!setPanel) return false;
        var i1 = setPanel.querySelector('[data-k="skipStart"]');
        var i2 = setPanel.querySelector('[data-k="skipEnd"]');
        var i3 = setPanel.querySelector('[data-k="histLimit"]');
        if (!i1 || !i2 || !i3) return false;
        var a = Math.max(0, parseInt(i1.value, 10) || 0);
        var b = Math.max(0, parseInt(i2.value, 10) || 0);
        var c = Math.min(30, Math.max(1, parseInt(i3.value, 10) || 30));
        return a !== state.skipStart || b !== state.skipEnd || c !== setting.histLimit;
    }

    /* 点击页面任何别的地方（工具条和面板以外）就收起面板 */
    function bindOutsideClick() {
        document.addEventListener('mousedown', function (e) {
            var t = e.target;
            if (!t || !t.closest) return;
            if (t.closest('.fofo-enh-bar')) return;
            if (t.closest('.fofo-home-card')) return;
            if (histPanel && histPanel.contains(t)) return;
            if (epPanel && epPanel.contains(t)) return;
            if (setPanel && setPanel.contains(t)) return;
            closePanels();
        }, true);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closePanels();
        });
    }

    function saveSetting() {
        setting.skipStart = state.skipStart;
        setting.skipEnd = state.skipEnd;
        setting.rate = state.rate;
        setting.histLimit = Math.min(30, Math.max(1, parseInt(setting.histLimit, 10) || 30));
        try { localStorage.setItem(SKEY, JSON.stringify(setting)); } catch (e) {}
    }

    function render() {
        if (!bar) return;
        var arr = list[state.line] || [];
        labNow.textContent = epTitle() + (lineNames[state.line] ? ' · ' + lineNames[state.line] : '');
        if (selLine) selLine.value = String(state.line);
        btnAuto.textContent = '自动连播：' + (state.autoNext ? '开' : '关');
        btnAuto.style.borderColor = state.autoNext ? '#ffb400' : '#3a3f47';
        btnPrev.disabled = state.idx <= 0;
        btnPrev.style.opacity = state.idx <= 0 ? 0.45 : 1;
        btnNext.disabled = state.idx >= arr.length - 1;
        btnNext.style.opacity = state.idx >= arr.length - 1 ? 0.45 : 1;
        refreshQuality();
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

    document.addEventListener('keydown', function (e) {
        if (!e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    });

    boot();
    bindOutsideClick();
})();
