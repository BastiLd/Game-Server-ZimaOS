/* ==========================================================================
   CraftControl v1.3.0 - Erweiterungen der Oberflaeche
   --------------------------------------------------------------------------
   Laedt nach app.js und ersetzt bzw. ergaenzt einzelne Bereiche:
     1. Plugins & Mods: Entdecken (Kategorien, Sortierung, Seiten), Details mit
        Versionen und Abhaengigkeiten, Installiert-Liste mit Update-Pruefung,
        Aktivieren/Deaktivieren, Neustart-Hinweis.
     2. Software/Version: wird jetzt wirklich auf den Server angewendet.
     3. Dateien: echter Datei-Browser fuer den ganzen Server-Ordner.
     4. Spieler & Zugriff: Whitelist, Operatoren und Bans als Listen.
     5. Konsole: Befehlsverlauf und Schnellbefehle.
     6. Kopfzeile: Knopf zum VAULT-OS-Prototyp.
   Alle Texte liegen in I18N (EN/DE), alle dynamischen Werte laufen durch
   escapeHtml().
   ========================================================================== */
(function () {
    'use strict';

    /* ---------------------------------------------------------------- i18n */
    Object.assign(I18N.en, {
        'x.proto': 'VAULT-OS preview', 'x.proto_title': 'Open the clickable VAULT-OS 95 prototype (mock data only)',
        'x.proto_missing': 'The prototype is not part of this build yet.',
        'nav.access': 'Players & access',
        'x.tab_browse': 'Discover', 'x.tab_installed': 'Installed',
        'x.updates_n': '{n} update(s)', 'x.search_ph': 'Search plugins and mods ...',
        'x.kind_auto': 'Matching my server', 'x.kind_plugin': 'Plugins only', 'x.kind_mod': 'Mods only', 'x.kind_all': 'Everything compatible',
        'x.sort_relevance': 'Best match', 'x.sort_downloads': 'Most downloads', 'x.sort_follows': 'Most followed',
        'x.sort_newest': 'Newest', 'x.sort_updated': 'Recently updated',
        'x.only_version': 'Only for Minecraft {v}', 'x.cat_all': 'All',
        'x.showing': '{shown} of {total} results', 'x.more': 'Load more',
        'x.loading': 'Loading from modrinth.com ...', 'x.none': 'Nothing found. Try another search term or remove a filter.',
        'x.fail': 'Could not reach modrinth.com: {e}', 'x.retry': 'Try again',
        'x.install': 'Install', 'x.installed': 'Installed', 'x.details': 'Details',
        'x.installing': 'Installing ...', 'x.by': 'by {a}',
        'x.vanilla': 'Vanilla runs neither plugins nor mods. Switch to Paper (plugins) or Fabric/Forge (mods) first.',
        'x.vanilla_btn': 'Change software',
        'x.restart_needed': 'Changes take effect after a restart.', 'x.restart_now': 'Restart now', 'x.restart_later': 'Later',
        'x.inst_empty': 'Nothing installed yet. Find something under "Discover" or upload your own .jar.',
        'x.inst_unknown': 'Not on Modrinth (uploaded manually)', 'x.inst_disabled': 'disabled',
        'x.update_to': 'Update to {v}', 'x.update_all': 'Update all ({n})', 'x.recheck': 'Check again',
        'x.up_to_date': 'up to date', 'x.enable': 'Active', 'x.remove': 'Remove',
        'x.remove_confirm': 'Remove "{name}" from the server?',
        'x.toast_installed': 'Installed: {names}', 'x.toast_dep': '{n} required dependency(ies) installed as well',
        'x.toast_skipped': 'Could not install: {names}', 'x.toast_updated': 'Updated: {names}',
        'x.toast_no_updates': 'Everything is up to date.', 'x.toast_toggled_on': '{name} enabled', 'x.toast_toggled_off': '{name} disabled',
        'x.modrinth_down': 'modrinth.com is not reachable right now, so names and updates cannot be shown.',
        'x.d_versions': 'Versions', 'x.d_about': 'About', 'x.d_deps': 'Needs', 'x.d_dep_inst': 'already installed', 'x.d_dep_add': 'will be installed too',
        'x.d_with_deps': 'Install required dependencies too', 'x.d_target': 'Install into', 'x.d_incompatible': 'No version matches {sw} {v}. The versions below may not work.',
        'x.d_current': 'installed', 'x.d_downloads': '{n} downloads', 'x.d_open': 'Open on modrinth.com', 'x.d_release': 'Release', 'x.d_beta': 'Beta', 'x.d_alpha': 'Alpha',
        'x.sw_confirm': 'Apply {sw} {v} with {ram} GB?\n\nThe server is rebuilt with the same world and port and restarts if it is running. Switching to an older version or between plugin and mod software can break a world. Make a backup first.',
        'x.sw_applied': 'Server now runs {sw} {v} with {ram} GB.', 'x.sw_unchanged': 'Nothing changed.',
        'x.sw_note': 'Applying rebuilds the server container. World, plugins and port stay.',
        'x.fs_up': 'Up', 'x.fs_refresh': 'Refresh', 'x.fs_upload': 'Upload', 'x.fs_newfile': 'New file', 'x.fs_newdir': 'New folder',
        'x.fs_empty': 'This folder is empty.', 'x.fs_name': 'Name', 'x.fs_size': 'Size', 'x.fs_changed': 'Changed',
        'x.fs_download': 'Download', 'x.fs_rename': 'Rename', 'x.fs_delete': 'Delete',
        'x.fs_delete_confirm': 'Delete "{name}"? This cannot be undone.', 'x.fs_prompt_file': 'Name of the new file', 'x.fs_prompt_dir': 'Name of the new folder',
        'x.fs_prompt_rename': 'New name', 'x.fs_saved': 'Saved: {name}', 'x.fs_unsaved': 'unsaved changes',
        'x.fs_discard': 'Discard unsaved changes in "{name}"?', 'x.fs_quick': 'Quick access', 'x.fs_pick': 'Pick a text file on the left to edit it.',
        'x.fs_uploaded': 'Uploaded: {name}', 'x.fs_restart_hint': 'Most config files are read at server start. Restart to apply.',
        'x.acc_title': 'Players & access', 'x.acc_desc': 'Who may join, who is operator and who is banned. Changes are sent to the running server.',
        'x.acc_whitelist': 'Whitelist', 'x.acc_ops': 'Operators', 'x.acc_banned': 'Banned',
        'x.acc_wl_on': 'active: only listed players can join', 'x.acc_wl_off': 'off: everyone can join (switch on in Settings)',
        'x.acc_add_ph': 'Player name', 'x.acc_add': 'Add', 'x.acc_empty': 'Nobody on this list.',
        'x.acc_offline': 'Start the server to change these lists.', 'x.acc_done': 'Done: {out}', 'x.acc_reason_ph': 'Reason (optional)',
        'x.quick': 'Quick commands', 'x.q_list': 'Who is online', 'x.q_save': 'Save world', 'x.q_day': 'Make it day', 'x.q_clear': 'Clear weather',
        'x.q_say': 'Announce ...', 'x.q_tps': 'TPS',
        'x.copy_addr': 'Copy address',
    });
    Object.assign(I18N.de, {
        'x.proto': 'VAULT-OS Vorschau', 'x.proto_title': 'Den klickbaren VAULT-OS-95-Prototyp öffnen (nur Mock-Daten)',
        'x.proto_missing': 'Der Prototyp ist in diesem Build noch nicht enthalten.',
        'nav.access': 'Spieler & Zugriff',
        'x.tab_browse': 'Entdecken', 'x.tab_installed': 'Installiert',
        'x.updates_n': '{n} Update(s)', 'x.search_ph': 'Plugins und Mods suchen ...',
        'x.kind_auto': 'Passend zu meinem Server', 'x.kind_plugin': 'Nur Plugins', 'x.kind_mod': 'Nur Mods', 'x.kind_all': 'Alles Kompatible',
        'x.sort_relevance': 'Beste Treffer', 'x.sort_downloads': 'Meiste Downloads', 'x.sort_follows': 'Meiste Follower',
        'x.sort_newest': 'Neueste', 'x.sort_updated': 'Zuletzt aktualisiert',
        'x.only_version': 'Nur für Minecraft {v}', 'x.cat_all': 'Alle',
        'x.showing': '{shown} von {total} Treffern', 'x.more': 'Mehr laden',
        'x.loading': 'Lade von modrinth.com ...', 'x.none': 'Nichts gefunden. Probiere einen anderen Suchbegriff oder nimm einen Filter heraus.',
        'x.fail': 'modrinth.com ist nicht erreichbar: {e}', 'x.retry': 'Erneut versuchen',
        'x.install': 'Installieren', 'x.installed': 'Installiert', 'x.details': 'Details',
        'x.installing': 'Installiere ...', 'x.by': 'von {a}',
        'x.vanilla': 'Vanilla kann weder Plugins noch Mods laden. Wechsle zuerst zu Paper (Plugins) oder Fabric/Forge (Mods).',
        'x.vanilla_btn': 'Software wechseln',
        'x.restart_needed': 'Die Änderungen werden erst nach einem Neustart aktiv.', 'x.restart_now': 'Jetzt neu starten', 'x.restart_later': 'Später',
        'x.inst_empty': 'Noch nichts installiert. Such dir unter „Entdecken“ etwas aus oder lade eine eigene .jar hoch.',
        'x.inst_unknown': 'Nicht auf Modrinth (selbst hochgeladen)', 'x.inst_disabled': 'deaktiviert',
        'x.update_to': 'Auf {v} aktualisieren', 'x.update_all': 'Alle aktualisieren ({n})', 'x.recheck': 'Erneut prüfen',
        'x.up_to_date': 'aktuell', 'x.enable': 'Aktiv', 'x.remove': 'Entfernen',
        'x.remove_confirm': '„{name}“ vom Server entfernen?',
        'x.toast_installed': 'Installiert: {names}', 'x.toast_dep': '{n} benötigte Abhängigkeit(en) wurden mitinstalliert',
        'x.toast_skipped': 'Nicht installierbar: {names}', 'x.toast_updated': 'Aktualisiert: {names}',
        'x.toast_no_updates': 'Alles ist aktuell.', 'x.toast_toggled_on': '{name} aktiviert', 'x.toast_toggled_off': '{name} deaktiviert',
        'x.modrinth_down': 'modrinth.com ist gerade nicht erreichbar, deshalb fehlen Namen und Update-Hinweise.',
        'x.d_versions': 'Versionen', 'x.d_about': 'Beschreibung', 'x.d_deps': 'Benötigt', 'x.d_dep_inst': 'schon installiert', 'x.d_dep_add': 'wird mitinstalliert',
        'x.d_with_deps': 'Benötigte Abhängigkeiten mitinstallieren', 'x.d_target': 'Installieren in', 'x.d_incompatible': 'Keine Version passt zu {sw} {v}. Die Versionen unten laufen vielleicht nicht.',
        'x.d_current': 'installiert', 'x.d_downloads': '{n} Downloads', 'x.d_open': 'Auf modrinth.com öffnen', 'x.d_release': 'Release', 'x.d_beta': 'Beta', 'x.d_alpha': 'Alpha',
        'x.sw_confirm': '{sw} {v} mit {ram} GB übernehmen?\n\nDer Server wird mit derselben Welt und demselben Port neu aufgebaut und startet neu, falls er läuft. Ein Wechsel auf eine ältere Version oder zwischen Plugin- und Mod-Software kann eine Welt beschädigen. Mach vorher ein Backup.',
        'x.sw_applied': 'Der Server läuft jetzt mit {sw} {v} und {ram} GB.', 'x.sw_unchanged': 'Es hat sich nichts geändert.',
        'x.sw_note': 'Beim Übernehmen wird der Server-Container neu aufgebaut. Welt, Plugins und Port bleiben erhalten.',
        'x.fs_up': 'Hoch', 'x.fs_refresh': 'Aktualisieren', 'x.fs_upload': 'Hochladen', 'x.fs_newfile': 'Neue Datei', 'x.fs_newdir': 'Neuer Ordner',
        'x.fs_empty': 'Dieser Ordner ist leer.', 'x.fs_name': 'Name', 'x.fs_size': 'Größe', 'x.fs_changed': 'Geändert',
        'x.fs_download': 'Herunterladen', 'x.fs_rename': 'Umbenennen', 'x.fs_delete': 'Löschen',
        'x.fs_delete_confirm': '„{name}“ löschen? Das lässt sich nicht rückgängig machen.', 'x.fs_prompt_file': 'Name der neuen Datei', 'x.fs_prompt_dir': 'Name des neuen Ordners',
        'x.fs_prompt_rename': 'Neuer Name', 'x.fs_saved': 'Gespeichert: {name}', 'x.fs_unsaved': 'ungespeicherte Änderungen',
        'x.fs_discard': 'Ungespeicherte Änderungen in „{name}“ verwerfen?', 'x.fs_quick': 'Schnellzugriff', 'x.fs_pick': 'Wähle links eine Textdatei aus, um sie zu bearbeiten.',
        'x.fs_uploaded': 'Hochgeladen: {name}', 'x.fs_restart_hint': 'Die meisten Konfigurationsdateien liest der Server beim Start. Neustart, damit sie gelten.',
        'x.acc_title': 'Spieler & Zugriff', 'x.acc_desc': 'Wer beitreten darf, wer Operator ist und wer gebannt ist. Änderungen gehen direkt an den laufenden Server.',
        'x.acc_whitelist': 'Whitelist', 'x.acc_ops': 'Operatoren', 'x.acc_banned': 'Gebannt',
        'x.acc_wl_on': 'aktiv: nur eingetragene Spieler können beitreten', 'x.acc_wl_off': 'aus: jeder kann beitreten (einschalten unter Einstellungen)',
        'x.acc_add_ph': 'Spielername', 'x.acc_add': 'Hinzufügen', 'x.acc_empty': 'Niemand auf dieser Liste.',
        'x.acc_offline': 'Starte den Server, um diese Listen zu ändern.', 'x.acc_done': 'Erledigt: {out}', 'x.acc_reason_ph': 'Grund (optional)',
        'x.quick': 'Schnellbefehle', 'x.q_list': 'Wer ist online', 'x.q_save': 'Welt speichern', 'x.q_day': 'Tag machen', 'x.q_clear': 'Wetter klar',
        'x.q_say': 'Durchsage ...', 'x.q_tps': 'TPS',
        'x.copy_addr': 'Adresse kopieren',
    });

    /* ------------------------------------------------------------- helpers */
    const P = DashboardApp.prototype;
    const esc = escapeHtml;
    const $ = (id) => document.getElementById(id);
    const locale = () => (CURRENT_LANG === 'de' ? 'de-DE' : 'en-US');

    async function xreq(method, path, body, isForm) {
        const opts = { method, headers: { Accept: 'application/json', ...API.authHeaders() } };
        if (isForm) {
            opts.body = body;
        } else if (body !== undefined) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }
        const res = await fetch(API._base + path, opts);
        if (res.status === 401) {
            if (window.app && window.app.requireLogin) window.app.requireLogin();
            throw new Error('Nicht autorisiert');
        }
        let data = null;
        try { data = await res.json(); } catch (_) { /* no body */ }
        if (!res.ok) throw new Error((data && (data.detail || data.message)) || res.statusText);
        return data;
    }
    const qs = (obj) => Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

    function compactNumber(n) {
        if (!n && n !== 0) return '';
        try { return new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n); }
        catch (_) { return String(n); }
    }
    function fmtSize(bytes) {
        if (bytes === null || bytes === undefined) return '';
        const units = ['B', 'KB', 'MB', 'GB'];
        let v = bytes, i = 0;
        while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
        return `${v.toLocaleString(locale(), { maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
    }
    function fmtDate(value) {
        if (!value) return '';
        const d = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
        if (isNaN(d)) return '';
        return d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    /* Kachel mit Projekt-Icon; ohne Bild ein farbiger Buchstabe. */
    function iconTile(url, title, size) {
        const s = size || 44;
        if (url && /^https:\/\//.test(url)) {
            return `<img class="x-icon" src="${esc(url)}" alt="" loading="lazy" width="${s}" height="${s}" style="width:${s}px;height:${s}px">`;
        }
        const letter = (title || '?').trim().charAt(0).toUpperCase();
        let hue = 0;
        for (const ch of (title || '')) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
        return `<span class="x-icon x-icon-letter" style="width:${s}px;height:${s}px;font-size:${Math.round(s * 0.45)}px;background:hsl(${hue},45%,32%)">${esc(letter)}</span>`;
    }
    /* Sehr kleines, sicheres Markdown: erst HTML entfernen und escapen, dann
       nur Ueberschriften, Listen, Fett, Code und http(s)-Links umsetzen. */
    function miniMarkdown(src) {
        const clean = esc(String(src || '').replace(/<[^>]*>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, ''));
        const out = [];
        let inList = false;
        for (const raw of clean.split(/\r?\n/)) {
            let line = raw.trimEnd();
            line = line.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
                .replace(/`([^`]+)`/g, '<code>$1</code>')
                .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
            const h = line.match(/^(#{1,4})\s+(.*)$/);
            const li = line.match(/^\s*[-*]\s+(.*)$/);
            if (li) {
                if (!inList) { out.push('<ul>'); inList = true; }
                out.push(`<li>${li[1]}</li>`);
                continue;
            }
            if (inList) { out.push('</ul>'); inList = false; }
            if (h) out.push(`<h5>${h[2]}</h5>`);
            else if (line.trim()) out.push(`<p>${line}</p>`);
        }
        if (inList) out.push('</ul>');
        return out.join('');
    }

    /* ------------------------------------------------------- markup mounts */
    function mountHeaderButton() {
        const actions = document.querySelector('.header-actions');
        if (!actions || $('btn-vault-proto')) return;
        const a = document.createElement('a');
        a.id = 'btn-vault-proto';
        a.className = 'btn btn-secondary x-proto-btn';
        a.href = '/vault/';
        a.target = '_blank';
        a.rel = 'noopener';
        a.setAttribute('data-i18n-title', 'x.proto_title');
        a.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="1"/><path d="M8 21h8M12 17v4M7 8h4M7 11h7"/></svg><span data-i18n="x.proto">VAULT-OS Vorschau</span>`;
        a.addEventListener('click', (e) => {
            if (window.__ccInfo && window.__ccInfo.vault_available === false) {
                e.preventDefault();
                app.showToast(t('x.proto_missing'), 'warn');
            }
        });
        actions.insertBefore(a, actions.firstChild);
    }

    function mountPluginsPanel() {
        const panel = $('panel-plugins');
        if (!panel) return;
        panel.innerHTML = `
        <div class="x-restart-banner" id="x-restart-banner" role="status">
            <span data-i18n="x.restart_needed"></span>
            <span class="x-restart-actions">
                <button class="btn btn-primary" id="x-restart-now" data-i18n="x.restart_now"></button>
                <button class="btn btn-secondary" id="x-restart-later" data-i18n="x.restart_later"></button>
            </span>
        </div>
        <div class="x-tabs" role="tablist">
            <button class="x-tab active" id="x-tab-browse" role="tab" data-i18n="x.tab_browse"></button>
            <button class="x-tab" id="x-tab-installed" role="tab"><span data-i18n="x.tab_installed"></span>
                <span class="x-count" id="x-installed-count">0</span><span class="x-update-pill" id="x-update-pill" style="display:none"></span></button>
        </div>

        <div class="glass-panel x-pane" id="x-pane-browse">
            <div class="x-filter-row">
                <div class="search-input-wrapper x-grow">
                    <svg class="search-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <input type="text" class="form-control search-control" id="search-plugin-input" data-i18n-placeholder="x.search_ph" autocomplete="off">
                </div>
                <select class="form-control x-select" id="filter-plugin-category">
                    <option value="auto" data-i18n="x.kind_auto"></option>
                    <option value="plugin" data-i18n="x.kind_plugin"></option>
                    <option value="mod" data-i18n="x.kind_mod"></option>
                    <option value="all" data-i18n="x.kind_all"></option>
                </select>
                <select class="form-control x-select" id="x-sort">
                    <option value="relevance" data-i18n="x.sort_relevance"></option>
                    <option value="downloads" data-i18n="x.sort_downloads"></option>
                    <option value="follows" data-i18n="x.sort_follows"></option>
                    <option value="updated" data-i18n="x.sort_updated"></option>
                    <option value="newest" data-i18n="x.sort_newest"></option>
                </select>
            </div>
            <div class="x-filter-row x-filter-sub">
                <div class="x-chips" id="x-cat-chips"></div>
                <label class="x-check"><input type="checkbox" id="x-only-version" checked><span id="x-only-version-label"></span></label>
            </div>
            <div class="x-result-meta" id="x-result-meta"></div>
            <div class="x-grid" id="plugin-catalog-list"></div>
            <div class="x-more-row"><button class="btn btn-secondary" id="x-more" style="display:none" data-i18n="x.more"></button></div>
        </div>

        <div class="x-pane" id="x-pane-installed" style="display:none">
            <div class="x-installed-layout">
                <div class="glass-panel x-pane-inner">
                    <div class="x-installed-toolbar">
                        <button class="btn btn-primary" id="x-update-all" style="display:none"></button>
                        <button class="btn btn-secondary" id="x-recheck" data-i18n="x.recheck"></button>
                        <span class="x-muted" id="x-installed-dirs"></span>
                    </div>
                    <div class="x-note" id="x-modrinth-down" style="display:none" data-i18n="x.modrinth_down"></div>
                    <div class="x-installed-list" id="installed-plugins-panel"></div>
                </div>
                <div class="upload-section">
                    <div class="glass-panel upload-dropzone" id="plugin-upload-dropzone">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <h4 data-i18n="plug.upload_title"></h4>
                        <p data-i18n="plug.upload_hint"></p>
                        <input type="file" id="plugin-file-upload-input" accept=".jar" style="display:none;">
                    </div>
                    <div class="upload-progress-container" id="plugin-upload-progress">
                        <div class="upload-progress-meta"><span id="plugin-upload-filename">upload.jar</span><span id="plugin-upload-percent">0%</span></div>
                        <div class="upload-progress-bar"><div class="upload-progress-fill" id="plugin-upload-progress-bar-fill"></div></div>
                    </div>
                </div>
            </div>
        </div>`;

        $('x-tab-browse').addEventListener('click', () => app.xShowPluginTab('browse'));
        $('x-tab-installed').addEventListener('click', () => app.xShowPluginTab('installed'));
        $('search-plugin-input').addEventListener('input', () => app.filterPluginsCatalog());
        $('filter-plugin-category').addEventListener('change', () => app.filterPluginsCatalog(true));
        $('x-sort').addEventListener('change', () => app.filterPluginsCatalog(true));
        $('x-only-version').addEventListener('change', () => app.filterPluginsCatalog(true));
        $('x-more').addEventListener('click', () => app.xBrowse(true));
        $('x-recheck').addEventListener('click', () => { const s = app.getServer(app.activeServerId); if (s) app.loadInstalledExtensions(s); });
        $('x-update-all').addEventListener('click', () => app.xUpdate(null));
        $('x-restart-now').addEventListener('click', () => {
            const s = app.getServer(app.activeServerId);
            if (!s) return;
            s._needsRestart = false;
            app.xRenderRestartBanner();
            app._powerAction(s.id, s.status === 'running' ? 'restart' : 'start');
        });
        $('x-restart-later').addEventListener('click', () => {
            const s = app.getServer(app.activeServerId);
            if (s) s._needsRestart = false;
            app.xRenderRestartBanner();
        });
    }

    function mountFilesPanel() {
        const panel = $('panel-files');
        if (!panel) return;
        panel.innerHTML = `
        <div class="glass-panel x-fs">
            <div class="x-fs-bar">
                <div class="x-crumbs" id="x-fs-crumbs"></div>
                <div class="x-fs-actions">
                    <button class="btn btn-secondary" id="x-fs-refresh" data-i18n="x.fs_refresh"></button>
                    <button class="btn btn-secondary" id="x-fs-newdir" data-i18n="x.fs_newdir"></button>
                    <button class="btn btn-secondary" id="x-fs-newfile" data-i18n="x.fs_newfile"></button>
                    <button class="btn btn-primary" id="x-fs-upload" data-i18n="x.fs_upload"></button>
                    <input type="file" id="x-fs-upload-input" multiple style="display:none">
                </div>
            </div>
            <div class="x-fs-quick"><span class="x-muted" data-i18n="x.fs_quick"></span>
                <button class="x-chip" data-fs-file="/server.properties">server.properties</button>
                <button class="x-chip" data-fs-dir="/plugins">plugins/</button>
                <button class="x-chip" data-fs-dir="/mods">mods/</button>
                <button class="x-chip" data-fs-dir="/config">config/</button>
                <button class="x-chip" data-fs-file="/logs/latest.log">logs/latest.log</button>
                <button class="x-chip" data-fs-dir="/world">world/</button>
            </div>
            <div class="x-fs-body">
                <div class="x-fs-list" id="file-list-container"></div>
                <div class="file-editor-panel x-fs-editor">
                    <div class="file-editor-toolbar">
                        <div style="min-width:0">
                            <h3 style="font-size: 1rem;" id="file-editor-name" data-i18n="files.none_selected"></h3>
                            <p style="font-size: 0.75rem; color:var(--text-muted);" id="file-editor-path" data-i18n="x.fs_pick"></p>
                        </div>
                        <button class="btn btn-save-file" id="btn-file-save" disabled>
                            <span data-i18n="files.save"></span>
                        </button>
                    </div>
                    <textarea class="file-editor-textarea" id="file-editor-textarea" data-i18n-placeholder="files.textarea_ph" spellcheck="false" disabled></textarea>
                    <div id="file-editor-hint" class="file-hint-banner" style="display:none;"></div>
                </div>
            </div>
        </div>`;
        $('x-fs-refresh').addEventListener('click', () => app.xFsOpenDir(app._fs.path));
        $('x-fs-newdir').addEventListener('click', () => app.xFsCreate('dir'));
        $('x-fs-newfile').addEventListener('click', () => app.xFsCreate('file'));
        $('x-fs-upload').addEventListener('click', () => $('x-fs-upload-input').click());
        $('x-fs-upload-input').addEventListener('change', (e) => { app.xFsUpload([...e.target.files]); e.target.value = ''; });
        $('btn-file-save').addEventListener('click', () => app.saveActiveFile());
        $('file-editor-textarea').addEventListener('input', () => app.xFsMarkDirty(true));
        panel.querySelectorAll('[data-fs-dir]').forEach((b) => b.addEventListener('click', () => app.xFsOpenDir(b.dataset.fsDir)));
        panel.querySelectorAll('[data-fs-file]').forEach((b) => b.addEventListener('click', () => app.openFile(b.dataset.fsFile)));
        const list = $('file-list-container');
        list.addEventListener('dragover', (e) => { e.preventDefault(); list.classList.add('x-drop'); });
        list.addEventListener('dragleave', () => list.classList.remove('x-drop'));
        list.addEventListener('drop', (e) => {
            e.preventDefault();
            list.classList.remove('x-drop');
            if (e.dataTransfer && e.dataTransfer.files.length) app.xFsUpload([...e.dataTransfer.files]);
        });
    }

    function mountAccessTab() {
        const filesBtn = $('tab-btn-files');
        if (filesBtn && !$('tab-btn-access')) {
            const li = document.createElement('li');
            li.innerHTML = `<button class="dash-nav-btn" id="tab-btn-access">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>
                <span data-i18n="nav.access"></span></button>`;
            const pluginsLi = $('tab-btn-plugins').closest('li');
            pluginsLi.parentNode.insertBefore(li, pluginsLi.nextSibling);
            li.querySelector('button').addEventListener('click', () => app.switchTab('access'));
        }
        const content = document.querySelector('.dash-content');
        if (content && !$('panel-access')) {
            const panel = document.createElement('div');
            panel.id = 'panel-access';
            panel.className = 'tab-panel';
            const col = (key, withReason) => `
                <div class="glass-panel x-acc-col" data-list="${key}">
                    <div class="x-acc-head"><h3 data-i18n="x.acc_${key}"></h3><span class="x-count" id="x-acc-count-${key}">0</span></div>
                    <div class="x-muted x-acc-sub" id="x-acc-sub-${key}"></div>
                    <form class="x-acc-form" data-list="${key}">
                        <input class="form-control" name="player" maxlength="32" data-i18n-placeholder="x.acc_add_ph" autocomplete="off" required>
                        ${withReason ? '<input class="form-control" name="reason" maxlength="120" data-i18n-placeholder="x.acc_reason_ph" autocomplete="off">' : ''}
                        <button class="btn btn-primary" type="submit" data-i18n="x.acc_add"></button>
                    </form>
                    <div class="x-acc-list" id="x-acc-list-${key}"></div>
                </div>`;
            panel.innerHTML = `
                <div class="glass-panel x-acc-intro">
                    <h3 data-i18n="x.acc_title"></h3>
                    <p class="x-muted" data-i18n="x.acc_desc"></p>
                    <div class="x-note" id="x-acc-offline" style="display:none" data-i18n="x.acc_offline"></div>
                </div>
                <div class="x-acc-grid">${col('whitelist')}${col('ops')}${col('banned', true)}</div>`;
            content.appendChild(panel);
            panel.querySelectorAll('.x-acc-form').forEach((form) => form.addEventListener('submit', (e) => {
                e.preventDefault();
                const data = new FormData(form);
                app.xAccessChange(form.dataset.list, 'add', String(data.get('player') || '').trim(), String(data.get('reason') || '').trim());
                form.reset();
            }));
        }
    }

    function mountConsoleExtras() {
        const bar = document.querySelector('.console-input-bar');
        if (!bar || $('x-quick-cmds')) return;
        const row = document.createElement('div');
        row.id = 'x-quick-cmds';
        row.className = 'x-quick';
        const cmds = [['x.q_list', 'list', true], ['x.q_save', 'save-all', true], ['x.q_day', 'time set day', true],
            ['x.q_clear', 'weather clear', true], ['x.q_tps', 'tps', true], ['x.q_say', 'say ', false]];
        row.innerHTML = `<span class="x-muted" data-i18n="x.quick"></span>` + cmds.map(([key, cmd, send]) =>
            `<button class="x-chip" data-cmd="${esc(cmd)}" data-send="${send ? 1 : 0}" data-i18n="${key}"></button>`).join('');
        bar.parentNode.insertBefore(row, bar);
        row.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
            const input = $('console-cmd-input');
            input.value = b.dataset.cmd;
            if (b.dataset.send === '1') app.submitConsoleCommand();
            else input.focus();
        }));
        const input = $('console-cmd-input');
        input.addEventListener('keydown', (e) => {
            const hist = app._cmdHistory || [];
            if (e.key === 'ArrowUp' && hist.length) {
                e.preventDefault();
                app._cmdIndex = Math.max(0, (app._cmdIndex === undefined ? hist.length : app._cmdIndex) - 1);
                input.value = hist[app._cmdIndex];
            } else if (e.key === 'ArrowDown' && hist.length) {
                e.preventDefault();
                app._cmdIndex = Math.min(hist.length, (app._cmdIndex === undefined ? hist.length : app._cmdIndex) + 1);
                input.value = hist[app._cmdIndex] || '';
            }
        });
    }

    function mountSoftwareNote() {
        const btn = document.querySelector('#panel-software button[onclick*="saveSoftwareConfig"]');
        if (!btn || $('x-sw-note')) return;
        const p = document.createElement('p');
        p.id = 'x-sw-note';
        p.className = 'x-muted';
        p.setAttribute('data-i18n', 'x.sw_note');
        btn.parentNode.insertBefore(p, btn);
    }

    function mountDetailModal() {
        if ($('x-modal')) return;
        const el = document.createElement('div');
        el.id = 'x-modal';
        el.className = 'x-modal-overlay';
        el.innerHTML = `<div class="x-modal glass-panel" role="dialog" aria-modal="true" aria-labelledby="x-modal-title">
            <button class="x-modal-close" id="x-modal-close" aria-label="Close">&times;</button>
            <div id="x-modal-body"></div></div>`;
        document.body.appendChild(el);
        el.addEventListener('click', (e) => { if (e.target === el) app.xCloseDetail(); });
        $('x-modal-close').addEventListener('click', () => app.xCloseDetail());
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('open')) app.xCloseDetail(); });
    }

    /* --------------------------------------------------- Plugins & Mods: UI */
    P.xState = function () {
        if (!this._px) this._px = { tab: 'browse', offset: 0, total: 0, results: [], token: 0, category: '' };
        return this._px;
    };

    P.xShowPluginTab = function (tab) {
        const st = this.xState();
        st.tab = tab;
        $('x-tab-browse').classList.toggle('active', tab === 'browse');
        $('x-tab-installed').classList.toggle('active', tab === 'installed');
        $('x-pane-browse').style.display = tab === 'browse' ? '' : 'none';
        $('x-pane-installed').style.display = tab === 'installed' ? '' : 'none';
        const server = this.getServer(this.activeServerId);
        if (tab === 'installed' && server) this.loadInstalledExtensions(server);
    };

    P.xRenderRestartBanner = function () {
        const server = this.getServer(this.activeServerId);
        const banner = $('x-restart-banner');
        if (banner) banner.classList.toggle('active', !!(server && server._needsRestart));
    };
    P.xMarkRestart = function (server) {
        if (server) server._needsRestart = true;
        this.xRenderRestartBanner();
    };

    P.xRenderCategoryChips = function () {
        const st = this.xState();
        const box = $('x-cat-chips');
        if (!box) return;
        const cats = (window.__ccInfo && window.__ccInfo.categories) || [];
        box.innerHTML = [''].concat(cats).map((c) =>
            `<button class="x-chip ${st.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c ? c.replace(/-/g, ' ') : t('x.cat_all'))}</button>`).join('');
        box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
            st.category = b.dataset.cat;
            this.xRenderCategoryChips();
            this.xBrowse(false);
        }));
    };

    // Wird beim Tab-Wechsel und von den Filtern aufgerufen (ersetzt die alte Katalog-Funktion).
    P.renderPluginsCatalog = function () {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        const label = $('x-only-version-label');
        if (label) label.textContent = t('x.only_version', { v: server.version || '?' });
        this.xRenderCategoryChips();
        this.xRenderRestartBanner();
        this.xShowPluginTab(this.xState().tab);
        this.xBrowse(false);
    };

    P.filterPluginsCatalog = function (immediate) {
        clearTimeout(this._pluginSearchTimer);
        this._pluginSearchTimer = setTimeout(() => this.xBrowse(false), immediate ? 0 : 350);
    };

    P.xBrowse = async function (append) {
        const st = this.xState();
        const server = this.getServer(this.activeServerId);
        const grid = $('plugin-catalog-list');
        const meta = $('x-result-meta');
        const more = $('x-more');
        if (!server || !grid) return;

        if ((server.software || '').toLowerCase() === 'vanilla') {
            meta.textContent = '';
            more.style.display = 'none';
            grid.innerHTML = `<div class="x-empty"><p>${esc(t('x.vanilla'))}</p><button class="btn btn-primary" id="x-go-software">${esc(t('x.vanilla_btn'))}</button></div>`;
            $('x-go-software').addEventListener('click', () => this.switchTab('software'));
            return;
        }

        const token = ++st.token;
        if (!append) {
            st.offset = 0;
            st.results = [];
            grid.innerHTML = Array.from({ length: 6 }, () => '<div class="x-card x-skeleton"></div>').join('');
            meta.textContent = t('x.loading');
        }
        more.disabled = true;
        let data;
        try {
            data = await xreq('GET', `/api/servers/${server.id}/ext/browse?` + qs({
                query: $('search-plugin-input').value.trim(),
                kind: $('filter-plugin-category').value,
                sort: $('x-sort').value,
                category: st.category,
                offset: st.offset,
                limit: 20,
                any_version: $('x-only-version').checked ? '' : 'true',
            }));
        } catch (err) {
            if (token !== st.token) return;
            more.style.display = 'none';
            meta.textContent = '';
            grid.innerHTML = `<div class="x-empty x-error"><p>${esc(t('x.fail', { e: err.message }))}</p><button class="btn btn-secondary" id="x-retry">${esc(t('x.retry'))}</button></div>`;
            $('x-retry').addEventListener('click', () => this.xBrowse(false));
            return;
        }
        if (token !== st.token) return;   // eine neuere Suche laeuft schon

        st.results = st.results.concat(data.results || []);
        st.total = data.total || st.results.length;
        st.offset = st.results.length;
        if (!st.results.length) {
            meta.textContent = '';
            more.style.display = 'none';
            grid.innerHTML = `<div class="x-empty"><p>${esc(t('x.none'))}</p></div>`;
            return;
        }
        meta.textContent = t('x.showing', { shown: st.results.length, total: st.total.toLocaleString(locale()) });
        more.style.display = st.results.length < st.total ? '' : 'none';
        more.disabled = false;
        grid.innerHTML = st.results.map((r) => this.xCardHtml(r)).join('');
        grid.querySelectorAll('.x-card').forEach((card) => {
            const pid = card.dataset.pid;
            card.addEventListener('click', (e) => {
                if (e.target.closest('a')) return;
                if (e.target.closest('.x-install-btn')) {
                    const btn = e.target.closest('.x-install-btn');
                    const item = st.results.find((r) => r.project_id === pid);
                    // Hybride brauchen die Ordnerwahl -> ueber den Detail-Dialog.
                    if (item && item.classification === 'hybrid' && this.xIsHybridServer()) this.xOpenDetail(pid);
                    else this.xInstall(pid, null, null, true, btn);
                    return;
                }
                this.xOpenDetail(pid);
            });
            card.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === card) this.xOpenDetail(pid); });
        });
    };

    P.xIsHybridServer = function () {
        const server = this.getServer(this.activeServerId);
        return !!server && ['mohist', 'arclight', 'magma'].includes((server.software || '').toLowerCase());
    };

    P.xCardHtml = function (r) {
        const tags = (r.tags || []).map((c) => `<span class="x-tag">${esc(c.replace(/-/g, ' '))}</span>`).join('');
        const kind = r.classification && r.classification !== 'unknown'
            ? `<span class="plugin-classification ${esc(r.classification)}">${esc(r.classification.toUpperCase())}</span>` : '';
        const button = r.installed
            ? `<button class="btn x-install-btn x-is-installed" disabled>&#10003; ${esc(t('x.installed'))}</button>`
            : `<button class="btn btn-success x-install-btn">${esc(t('x.install'))}</button>`;
        return `<div class="x-card" data-pid="${esc(r.project_id)}" tabindex="0" role="button" aria-label="${esc(r.title)}">
            <div class="x-card-top">${iconTile(r.icon_url, r.title)}
                <div class="x-card-head"><h4>${esc(r.title)} ${kind}</h4>
                    <div class="x-muted">${r.author ? esc(t('x.by', { a: r.author })) : ''}</div></div></div>
            <p class="x-card-desc">${esc(r.description || '')}</p>
            <div class="x-card-tags">${tags}</div>
            <div class="x-card-foot"><span class="x-muted">&#8681; ${esc(compactNumber(r.downloads))}${r.date_modified ? ' · ' + esc(fmtDate(r.date_modified)) : ''}</span>${button}</div>
        </div>`;
    };

    P.xOpenDetail = async function (projectId) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        const body = $('x-modal-body');
        $('x-modal').classList.add('open');
        body.innerHTML = `<div class="x-empty"><p>${esc(t('x.loading'))}</p></div>`;
        let d;
        try {
            d = await xreq('GET', `/api/servers/${server.id}/ext/project/${encodeURIComponent(projectId)}`);
        } catch (err) {
            body.innerHTML = `<div class="x-empty x-error"><p>${esc(t('x.fail', { e: err.message }))}</p></div>`;
            return;
        }
        const typeLabel = { release: t('x.d_release'), beta: t('x.d_beta'), alpha: t('x.d_alpha') };
        const hybrid = d.classification === 'hybrid' && this.xIsHybridServer();
        const rows = (d.versions || []).map((v) => {
            const deps = (v.dependencies || []).filter((x) => x.type === 'required');
            const depHtml = deps.length ? `<div class="x-deps"><span class="x-muted">${esc(t('x.d_deps'))}:</span> ` + deps.map((x) =>
                `<span class="x-dep ${x.installed ? 'ok' : ''}">${esc(x.title)} <em>${esc(x.installed ? t('x.d_dep_inst') : t('x.d_dep_add'))}</em></span>`).join(' ') + '</div>' : '';
            const isCurrent = d.installed_version_id && d.installed_version_id === v.id;
            const mc = (v.game_versions || []);
            const mcText = mc.length > 3 ? `${mc[0]} – ${mc[mc.length - 1]}` : mc.join(', ');
            return `<div class="x-version">
                <div class="x-version-main"><strong>${esc(v.version_number || v.name)}</strong>
                    <span class="x-vtype ${esc(v.version_type)}">${esc(typeLabel[v.version_type] || v.version_type)}</span>
                    <span class="x-muted">${esc(mcText)} · ${esc((v.loaders || []).join(', '))} · ${esc(fmtDate(v.date_published))} · ${esc(fmtSize(v.size))}</span>
                    ${depHtml}</div>
                ${isCurrent ? `<span class="x-tag x-current">${esc(t('x.d_current'))}</span>`
                    : `<button class="btn btn-success x-version-install" data-vid="${esc(v.id)}">${esc(t('x.install'))}</button>`}
            </div>`;
        }).join('');
        const links = Object.entries(d.links || {}).map(([k, url]) => /^https?:\/\//.test(url)
            ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(k.replace('_url', ''))}</a>` : '').join(' · ');
        body.innerHTML = `
            <div class="x-detail-head">${iconTile(d.icon_url, d.title, 64)}
                <div><h3 id="x-modal-title">${esc(d.title)}</h3>
                    <p class="x-muted">${esc(d.description || '')}</p>
                    <div class="x-detail-meta"><span>&#8681; ${esc(t('x.d_downloads', { n: compactNumber(d.downloads) }))}</span>
                        ${d.license ? `<span>${esc(d.license)}</span>` : ''}
                        <a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(t('x.d_open'))}</a> ${links ? '· ' + links : ''}</div>
                    <div class="x-card-tags">${(d.tags || []).map((c) => `<span class="x-tag">${esc(c.replace(/-/g, ' '))}</span>`).join('')}</div>
                </div></div>
            ${d.compatible ? '' : `<div class="x-note x-warn">${esc(t('x.d_incompatible', { sw: d.server.software, v: d.server.version }))}</div>`}
            <div class="x-detail-opts">
                <label class="x-check"><input type="checkbox" id="x-with-deps" checked><span>${esc(t('x.d_with_deps'))}</span></label>
                ${hybrid ? `<label class="x-check"><span>${esc(t('x.d_target'))}</span>
                    <select class="form-control x-select" id="x-target"><option value="plugins">plugins/</option><option value="mods">mods/</option></select></label>` : ''}
            </div>
            <h4 class="x-section">${esc(t('x.d_versions'))}</h4>
            <div class="x-versions">${rows || `<div class="x-empty"><p>${esc(t('x.none'))}</p></div>`}</div>
            <h4 class="x-section">${esc(t('x.d_about'))}</h4>
            <div class="x-body">${miniMarkdown(d.body)}</div>`;
        body.querySelectorAll('.x-version-install').forEach((btn) => btn.addEventListener('click', async () => {
            const target = $('x-target') ? $('x-target').value : null;
            const ok = await this.xInstall(d.project_id, btn.dataset.vid, target, $('x-with-deps').checked, btn, d.installed_file);
            if (ok) this.xCloseDetail();
        }));
    };
    P.xCloseDetail = function () { $('x-modal').classList.remove('open'); };

    P.xInstall = async function (projectId, versionId, target, withDeps, btn, replaceFile) {
        const server = this.getServer(this.activeServerId);
        if (!server) return false;
        const label = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = t('x.installing'); }
        try {
            const res = await xreq('POST', `/api/servers/${server.id}/ext/install`, {
                project_id: projectId, version_id: versionId || null, target: target || null,
                with_dependencies: withDeps !== false, replace_file: replaceFile || null,
            });
            const main = (res.installed || []).filter((i) => i.role === 'main');
            const deps = (res.installed || []).filter((i) => i.role === 'dependency');
            this.showToast(t('x.toast_installed', { names: main.map((i) => i.title).join(', ') }), 'success');
            if (deps.length) this.showToast(t('x.toast_dep', { n: deps.length }) + ': ' + deps.map((i) => i.title).join(', '), 'success');
            if ((res.skipped || []).length) this.showToast(t('x.toast_skipped', { names: res.skipped.map((i) => i.title).join(', ') }), 'warn');
            (res.installed || []).forEach((i) => this.addLog(server, 'INFO', `[CraftControl] ${i.filename} -> ${i.directory}`));
            const st = this.xState();
            const ids = new Set((res.installed || []).map((i) => i.project_id));
            st.results.forEach((r) => { if (ids.has(r.project_id)) r.installed = true; });
            if (btn && btn.classList.contains('x-install-btn')) {
                btn.className = 'btn x-install-btn x-is-installed';
                btn.innerHTML = `&#10003; ${esc(t('x.installed'))}`;
            }
            this.xMarkRestart(server);
            await this.loadInstalledExtensions(server);
            return true;
        } catch (err) {
            this.showToast(t('toast.install_fail', { e: err.message }), 'error');
            if (btn) { btn.disabled = false; btn.textContent = label; }
            return false;
        }
    };
    // Alte Signatur bleibt nutzbar (z.B. aus dem Upload-Pfad).
    P.installExtension = function (projectId, _name, btn) { return this.xInstall(projectId, null, null, true, btn); };

    P.loadInstalledExtensions = async function (server) {
        if (!server) return;
        let data = { items: [], directories: [], updates: 0, modrinth_ok: true };
        try {
            data = await xreq('GET', `/api/servers/${server.id}/ext/installed`);
        } catch (err) {
            console.warn('ext/installed failed:', err);
        }
        server._ext = data;
        server.installedExtensions = (data.items || []).map((it) => ({ id: it.filename, name: it.filename, size: it.size }));
        if (server.id === this.activeServerId) this.renderInstalledExtensionsList(server);
    };

    P.renderInstalledExtensionsList = function (server) {
        const panel = $('installed-plugins-panel');
        if (!panel) return;
        const data = server._ext || { items: [], directories: [], updates: 0, modrinth_ok: true };
        const items = data.items || [];
        $('x-installed-count').textContent = String(items.length);
        const pill = $('x-update-pill');
        pill.style.display = data.updates ? '' : 'none';
        pill.textContent = t('x.updates_n', { n: data.updates });
        const all = $('x-update-all');
        all.style.display = data.updates ? '' : 'none';
        all.textContent = t('x.update_all', { n: data.updates });
        $('x-installed-dirs').textContent = (data.directories || []).join('  ');
        $('x-modrinth-down').style.display = data.modrinth_ok === false ? '' : 'none';

        if (!items.length) {
            panel.innerHTML = `<div class="x-empty"><p>${esc(t('x.inst_empty'))}</p></div>`;
            return;
        }
        panel.innerHTML = items.map((it, idx) => {
            const title = it.project ? it.project.title : it.filename.replace(/\.jar(\.disabled)?$/, '');
            const sub = it.project
                ? `${esc(it.version_number || '')} · <span title="${esc(it.filename)}">${esc(it.filename)}</span>`
                : `${esc(t('x.inst_unknown'))} · ${esc(it.filename)}`;
            const state = it.update
                ? `<button class="btn btn-primary x-row-update" data-idx="${idx}">&#8679; ${esc(t('x.update_to', { v: it.update.version_number || '' }))}</button>`
                : (it.project ? `<span class="x-tag x-current">${esc(t('x.up_to_date'))}</span>` : '');
            return `<div class="x-row ${it.enabled ? '' : 'x-row-off'}">
                ${iconTile(it.project && it.project.icon_url, title, 38)}
                <div class="x-row-main"><strong>${esc(title)}</strong>${it.enabled ? '' : ` <span class="x-tag">${esc(t('x.inst_disabled'))}</span>`}
                    <div class="x-muted x-ellipsis">${sub} · ${esc(fmtSize(it.size))}</div></div>
                <div class="x-row-actions">${state}
                    <label class="toggle-switch" title="${esc(t('x.enable'))}"><input type="checkbox" class="x-row-toggle" data-idx="${idx}" ${it.enabled ? 'checked' : ''} aria-label="${esc(t('x.enable'))}: ${esc(title)}"><span class="toggle-slider"></span></label>
                    <button class="btn btn-danger btn-circle x-row-del" data-idx="${idx}" title="${esc(t('x.remove'))}" aria-label="${esc(t('x.remove'))}: ${esc(title)}">&times;</button>
                </div></div>`;
        }).join('');
        panel.querySelectorAll('.x-row-update').forEach((b) => b.addEventListener('click', () => this.xUpdate(items[+b.dataset.idx].filename, b)));
        panel.querySelectorAll('.x-row-toggle').forEach((c) => c.addEventListener('change', () => this.xToggle(items[+c.dataset.idx], c.checked)));
        panel.querySelectorAll('.x-row-del').forEach((b) => b.addEventListener('click', () => this.uninstallExtension(items[+b.dataset.idx].filename)));
    };

    P.xUpdate = async function (filename, btn) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        if (btn) { btn.disabled = true; btn.textContent = t('x.installing'); }
        $('x-update-all').disabled = true;
        try {
            const res = await xreq('POST', `/api/servers/${server.id}/ext/update`, { filename: filename || null });
            if ((res.updated || []).length) {
                this.showToast(t('x.toast_updated', { names: res.updated.map((u) => `${u.title} ${u.version_number || ''}`.trim()).join(', ') }), 'success');
                this.xMarkRestart(server);
            } else {
                this.showToast(t('x.toast_no_updates'), 'success');
            }
            (res.failed || []).forEach((f) => this.showToast(`${f.filename}: ${f.reason}`, 'error'));
        } catch (err) {
            this.showToast(t('toast.install_fail', { e: err.message }), 'error');
        }
        $('x-update-all').disabled = false;
        await this.loadInstalledExtensions(server);
    };

    P.xToggle = async function (item, enabled) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        try {
            await xreq('POST', `/api/servers/${server.id}/ext/installed/toggle`, { filename: item.filename, enabled });
            const name = item.project ? item.project.title : item.filename;
            this.showToast(t(enabled ? 'x.toast_toggled_on' : 'x.toast_toggled_off', { name }), 'success');
            this.xMarkRestart(server);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
        await this.loadInstalledExtensions(server);
    };

    P.uninstallExtension = async function (filename) {
        const server = this.getServer(this.activeServerId);
        if (!server || !filename) return;
        if (!confirm(t('x.remove_confirm', { name: filename }))) return;
        try {
            await xreq('DELETE', `/api/servers/${server.id}/ext/installed?` + qs({ filename }));
            this.showToast(t('toast.removed', { name: filename }), 'warn');
            this.xMarkRestart(server);
        } catch (err) {
            this.showToast(t('toast.remove_fail', { e: err.message }), 'error');
        }
        await this.loadInstalledExtensions(server);
        const st = this.xState();
        if (st.tab === 'browse') this.xBrowse(false);
    };

    /* ----------------------------------------------- Software wirklich setzen */
    P.saveSoftwareConfig = async function () {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        const activeCard = document.querySelector('.software-card.active h4');
        const software = activeCard ? activeCard.innerText.trim() : server.software;
        const version = $('select-mc-version').value;
        const ram = parseInt($('input-allocated-ram').value, 10);
        if (software === server.software && version === server.version && ram === server.ramMax) {
            this.showToast(t('x.sw_unchanged'), 'warn');
            return;
        }
        if (!confirm(t('x.sw_confirm', { sw: software, v: version, ram }))) return;
        const btn = document.querySelector('#panel-software button[onclick*="saveSoftwareConfig"]');
        if (btn) btn.disabled = true;
        try {
            await xreq('PUT', `/api/servers/${server.id}/config`, { software, version, ram });
            await this.refreshServer(server.id);
            const fresh = this.getServer(server.id) || server;
            $('dash-server-software-label').innerText = `${fresh.software} ${fresh.version}`;
            this.syncAllUIs();
            this.renderSoftwareCards(fresh.software);
            this.refreshLogs(server.id);
            this.showToast(t('x.sw_applied', { sw: software, v: version, ram }), 'success');
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        } finally {
            if (btn) btn.disabled = false;
        }
    };

    /* ------------------------------------------------------- Datei-Browser */
    P.loadFilesIndex = function () {
        if (!this._fs || this._fs.server !== this.activeServerId) {
            this._fs = { server: this.activeServerId, path: '/', file: null, dirty: false };
            this.xFsResetEditor();
        }
        return this.xFsOpenDir(this._fs.path);
    };

    P.xFsResetEditor = function () {
        const ta = $('file-editor-textarea');
        if (!ta) return;
        ta.value = '';
        ta.disabled = true;
        $('file-editor-name').textContent = t('files.none_selected');
        $('file-editor-path').textContent = t('x.fs_pick');
        $('btn-file-save').disabled = true;
        $('file-editor-hint').style.display = 'none';
        if (this._fs) { this._fs.file = null; this._fs.dirty = false; }
    };

    P.xFsMarkDirty = function (dirty) {
        if (!this._fs || !this._fs.file) return;
        this._fs.dirty = dirty;
        $('btn-file-save').disabled = !dirty;
        const name = this._fs.file.split('/').pop();
        $('file-editor-name').textContent = dirty ? `${name} • ${t('x.fs_unsaved')}` : name;
    };

    P.xFsConfirmDiscard = function () {
        if (!this._fs || !this._fs.dirty) return true;
        return confirm(t('x.fs_discard', { name: this._fs.file.split('/').pop() }));
    };

    P.xFsOpenDir = async function (path) {
        const server = this.getServer(this.activeServerId);
        const list = $('file-list-container');
        if (!server || !list) return;
        let data;
        try {
            data = await xreq('GET', `/api/servers/${server.id}/fs?` + qs({ path: path || '/' }));
        } catch (err) {
            this.showToast(t('toast.files_fail', { e: err.message }), 'error');
            if (path && path !== '/') return this.xFsOpenDir('/');
            list.innerHTML = `<div class="x-empty x-error"><p>${esc(err.message)}</p></div>`;
            return;
        }
        this._fs.path = data.path;
        const parts = data.path.split('/').filter(Boolean);
        let acc = '';
        $('x-fs-crumbs').innerHTML = `<button class="x-crumb" data-path="/">${esc(server.name)}</button>` + parts.map((p) => {
            acc += '/' + p;
            return `<span class="x-crumb-sep">/</span><button class="x-crumb" data-path="${esc(acc)}">${esc(p)}</button>`;
        }).join('');
        $('x-fs-crumbs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.xFsOpenDir(b.dataset.path)));

        const up = data.parent !== null && data.parent !== undefined
            ? `<div class="x-fs-row x-fs-up" data-up="1"><span class="x-fs-ico">&#8617;</span><span class="x-fs-name">.. (${esc(t('x.fs_up'))})</span></div>` : '';
        const rows = (data.entries || []).map((e, i) => `
            <div class="x-fs-row ${this._fs.file === this.xFsJoin(data.path, e.name) ? 'active' : ''}" data-idx="${i}" tabindex="0">
                <span class="x-fs-ico">${e.type === 'dir' ? '&#128193;' : '&#128196;'}</span>
                <span class="x-fs-main"><span class="x-fs-name" title="${esc(e.name)}">${esc(e.name)}</span>
                    <span class="x-fs-sub x-muted">${e.type === 'dir' ? '' : esc(fmtSize(e.size)) + ' · '}${esc(fmtDate(e.mtime))}</span></span>
                <span class="x-fs-ops">
                    ${e.type === 'file' ? `<button class="x-fs-op" data-op="download" title="${esc(t('x.fs_download'))}" aria-label="${esc(t('x.fs_download'))}: ${esc(e.name)}">&#8681;</button>` : ''}
                    <button class="x-fs-op" data-op="rename" title="${esc(t('x.fs_rename'))}" aria-label="${esc(t('x.fs_rename'))}: ${esc(e.name)}">&#9998;</button>
                    <button class="x-fs-op x-danger" data-op="delete" title="${esc(t('x.fs_delete'))}" aria-label="${esc(t('x.fs_delete'))}: ${esc(e.name)}">&times;</button>
                </span>
            </div>`).join('');
        list.innerHTML = up + (rows || `<div class="x-empty"><p>${esc(t('x.fs_empty'))}</p></div>`);
        const upRow = list.querySelector('[data-up]');
        if (upRow) upRow.addEventListener('click', () => this.xFsOpenDir(data.parent));
        list.querySelectorAll('.x-fs-row[data-idx]').forEach((row) => {
            const entry = data.entries[+row.dataset.idx];
            const full = this.xFsJoin(data.path, entry.name);
            const open = () => (entry.type === 'dir' ? this.xFsOpenDir(full) : this.openFile(full));
            row.addEventListener('click', (e) => {
                const op = e.target.closest('.x-fs-op');
                if (!op) return open();
                if (op.dataset.op === 'download') this.xFsDownload(full);
                if (op.dataset.op === 'rename') this.xFsRename(full, entry.name);
                if (op.dataset.op === 'delete') this.xFsDelete(full, entry.name);
            });
            row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) open(); });
        });
    };
    P.xFsJoin = (dir, name) => (dir === '/' ? '' : dir) + '/' + name;

    P.openFile = async function (path) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        if (!this._fs) this._fs = { server: server.id, path: '/', file: null, dirty: false };
        if (!this.xFsConfirmDiscard()) return;
        let data;
        try {
            data = await xreq('GET', `/api/servers/${server.id}/fs/file?` + qs({ path }));
        } catch (err) {
            this.showToast(t('toast.file_fail', { e: err.message }), 'error');
            return;
        }
        this._fs.file = data.path;
        this._fs.dirty = false;
        const ta = $('file-editor-textarea');
        ta.disabled = false;
        ta.value = data.content;
        $('file-editor-name').textContent = data.path.split('/').pop();
        $('file-editor-path').textContent = `/data${data.path} · ${fmtSize(data.size)}`;
        $('btn-file-save').disabled = true;
        const hint = $('file-editor-hint');
        const isConfig = /\.(properties|ya?ml|json|toml|conf|cfg)$/i.test(data.path);
        hint.style.display = isConfig ? '' : 'none';
        hint.textContent = isConfig ? t('x.fs_restart_hint') : '';
        const dir = data.path.split('/').slice(0, -1).join('/') || '/';
        if (dir !== this._fs.path) await this.xFsOpenDir(dir);
        else document.querySelectorAll('#file-list-container .x-fs-row').forEach((r) =>
            r.classList.toggle('active', (r.querySelector('.x-fs-name') || {}).textContent === data.path.split('/').pop()));
    };

    P.saveActiveFile = async function () {
        const server = this.getServer(this.activeServerId);
        if (!server || !this._fs || !this._fs.file) return;
        try {
            await xreq('PUT', `/api/servers/${server.id}/fs/file`, { path: this._fs.file, content: $('file-editor-textarea').value });
            this.xFsMarkDirty(false);
            this.showToast(t('x.fs_saved', { name: this._fs.file.split('/').pop() }), 'success');
            this.xFsOpenDir(this._fs.path);
        } catch (err) {
            this.showToast(t('toast.save_fail', { e: err.message }), 'error');
        }
    };

    P.xFsCreate = async function (kind) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        const name = (prompt(t(kind === 'dir' ? 'x.fs_prompt_dir' : 'x.fs_prompt_file')) || '').trim();
        if (!name) return;
        const full = this.xFsJoin(this._fs.path, name);
        try {
            if (kind === 'dir') await xreq('POST', `/api/servers/${server.id}/fs/mkdir`, { path: full });
            else await xreq('PUT', `/api/servers/${server.id}/fs/file`, { path: full, content: '' });
            await this.xFsOpenDir(this._fs.path);
            if (kind === 'file') this.openFile(full);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
    };

    P.xFsRename = async function (full, oldName) {
        const server = this.getServer(this.activeServerId);
        const name = (prompt(t('x.fs_prompt_rename'), oldName) || '').trim();
        if (!server || !name || name === oldName) return;
        try {
            const res = await xreq('POST', `/api/servers/${server.id}/fs/rename`, { path: full, new_name: name });
            if (this._fs.file === full) { this._fs.file = res.path; this.xFsMarkDirty(this._fs.dirty); }
            this.xFsOpenDir(this._fs.path);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
    };

    P.xFsDelete = async function (full, name) {
        const server = this.getServer(this.activeServerId);
        if (!server || !confirm(t('x.fs_delete_confirm', { name }))) return;
        try {
            await xreq('DELETE', `/api/servers/${server.id}/fs?` + qs({ path: full }));
            if (this._fs.file && (this._fs.file === full || this._fs.file.startsWith(full + '/'))) this.xFsResetEditor();
            this.xFsOpenDir(this._fs.path);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
    };

    P.xFsDownload = async function (full) {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        try {
            const res = await fetch(`${API._base}/api/servers/${server.id}/fs/download?` + qs({ path: full }), { headers: API.authHeaders() });
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText);
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = url;
            a.download = full.split('/').pop();
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
    };

    P.xFsUpload = async function (files) {
        const server = this.getServer(this.activeServerId);
        if (!server || !files.length) return;
        for (const file of files) {
            const form = new FormData();
            form.append('file', file, file.name);
            try {
                await xreq('POST', `/api/servers/${server.id}/fs/upload?` + qs({ path: this._fs.path }), form, true);
                this.showToast(t('x.fs_uploaded', { name: file.name }), 'success');
            } catch (err) {
                this.showToast(t('toast.upload_fail', { e: err.message }), 'error');
            }
        }
        this.xFsOpenDir(this._fs.path);
    };

    /* --------------------------------------------------- Spieler & Zugriff */
    P.xLoadAccess = async function () {
        const server = this.getServer(this.activeServerId);
        if (!server) return;
        let data;
        try {
            data = await xreq('GET', `/api/servers/${server.id}/access`);
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
            return;
        }
        $('x-acc-offline').style.display = data.running ? 'none' : '';
        $('x-acc-sub-whitelist').textContent = t(data.whitelist_enabled ? 'x.acc_wl_on' : 'x.acc_wl_off');
        document.querySelectorAll('#panel-access .x-acc-form input, #panel-access .x-acc-form button').forEach((el) => { el.disabled = !data.running; });
        for (const key of ['whitelist', 'ops', 'banned']) {
            const items = data[key] || [];
            $(`x-acc-count-${key}`).textContent = String(items.length);
            const box = $(`x-acc-list-${key}`);
            box.innerHTML = items.length ? items.map((it, i) => `
                <div class="x-acc-item"><img class="x-head" src="https://mc-heads.net/avatar/${encodeURIComponent(it.name)}/24" alt="" width="24" height="24" loading="lazy" onerror="this.style.visibility='hidden'">
                    <span class="x-acc-name">${esc(it.name)}${it.reason ? `<em class="x-muted"> · ${esc(it.reason)}</em>` : ''}${it.level ? `<em class="x-muted"> · Level ${esc(it.level)}</em>` : ''}</span>
                    <button class="btn btn-danger btn-circle" data-i="${i}" ${data.running ? '' : 'disabled'} title="${esc(t('x.remove'))}" aria-label="${esc(t('x.remove'))}: ${esc(it.name)}">&times;</button></div>`).join('')
                : `<div class="x-muted x-acc-empty">${esc(t('x.acc_empty'))}</div>`;
            box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.xAccessChange(key, 'remove', items[+b.dataset.i].name)));
        }
    };

    P.xAccessChange = async function (list, action, player, reason) {
        const server = this.getServer(this.activeServerId);
        if (!server || !player) return;
        try {
            const res = await xreq('POST', `/api/servers/${server.id}/access`, { list, action, player, reason: reason || null });
            this.showToast(t('x.acc_done', { out: res.output || `${action} ${player}` }), 'success');
        } catch (err) {
            this.showToast(t('toast.error_generic', { e: err.message }), 'error');
        }
        // Der Server schreibt die JSON-Dateien leicht verzoegert.
        setTimeout(() => this.xLoadAccess(), 700);
    };

    /* ------------------------------------------------------ Wrapper/Hooks */
    const origSwitchTab = P.switchTab;
    P.switchTab = function (tabId) {
        if (this.activeTab === 'files' && tabId !== 'files' && this._fs && this._fs.dirty && !this.xFsConfirmDiscard()) return;
        origSwitchTab.call(this, tabId);
        if (tabId === 'access') this.xLoadAccess();
    };

    const origSubmit = P.submitConsoleCommand;
    P.submitConsoleCommand = function () {
        const value = ($('console-cmd-input').value || '').trim();
        if (value) {
            this._cmdHistory = (this._cmdHistory || []).filter((c) => c !== value).concat(value).slice(-50);
            this._cmdIndex = undefined;
        }
        return origSubmit.call(this);
    };

    const origShowDashboard = P.showDashboard;
    P.showDashboard = async function (serverId) {
        if (this._px) { this._px.tab = 'browse'; this._px.category = ''; }
        const search = $('search-plugin-input');
        if (search) search.value = '';
        await origShowDashboard.call(this, serverId);
        this.xRenderRestartBanner();
    };

    const origPower = P._powerAction;
    P._powerAction = async function (serverId, action) {
        const server = this.getServer(serverId);
        if (server && (action === 'restart' || action === 'start')) server._needsRestart = false;
        this.xRenderRestartBanner();
        return origPower.call(this, serverId, action);
    };

    /* --------------------------------------------------------------- start */
    mountHeaderButton();
    mountPluginsPanel();
    mountFilesPanel();
    mountAccessTab();
    mountConsoleExtras();
    mountSoftwareNote();
    mountDetailModal();
    applyTranslations();

    xreq('GET', '/api/app/info').then((info) => {
        window.__ccInfo = info;
        if (window.app && app.activeTab === 'plugins') app.xRenderCategoryChips();
    }).catch(() => { window.__ccInfo = { categories: [] }; });
})();
