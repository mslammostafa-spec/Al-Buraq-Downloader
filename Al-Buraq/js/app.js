/**
 * Internet Download Manager (IDM) Clone - v6.43.19
 * Main Application Orchestrator
 */

class IDMApp {
  constructor() {
    this.db = window.IDM_DB;
    this.engine = new window.IDMDownloadEngine(this.db);
    this.dialogs = null;
    this.audioCtx = null;

    this.selectedDownloadIds = new Set();
    this.currentCategoryFilter = 'all';
    this.currentStatusFilter = null;
    this.searchQuery = '';
    this.sortColumn = 'createdAt';
    this.sortReverse = true;
  }

  async init() {
    console.log('[IDM] Booting Internet Download Manager 6.43 Build 19 Engine...');
    await this.db.init();

    this.dialogs = new window.IDMDialogManager(this);
    this._initAudioContext();
    this._bindDOMEvents();
    this._bindEngineEvents();
    this._applyStoredSettings();
    this.renderSidebarBadges();
    this.renderDownloadsTable();

    // Start background queue and engine monitoring
    this.engine.startMonitoring();
    console.log('[IDM] Ready. All systems nominal.');
  }

  _initAudioContext() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    } catch (e) {
      console.warn('Web Audio not available', e);
    }
  }

  playTone(type) {
    if (!this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);

    if (type === 'complete') {
      // Classic IDM cheerful melodic chime (C5 -> E5 -> G5)
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.12); // E5
      osc.frequency.setValueAtTime(783.99, now + 0.24); // G5
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (type === 'error') {
      // Error double-thud
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(140, now + 0.15);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else {
      // Gentle chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  _bindDOMEvents() {
    // Top Menus click & hover handling
    document.querySelectorAll('.idm-menu-item').forEach(menu => {
      menu.addEventListener('click', (e) => {
        e.stopPropagation();
        const isActive = menu.classList.contains('active');
        document.querySelectorAll('.idm-menu-item').forEach(m => m.classList.remove('active'));
        if (!isActive) menu.classList.add('active');
      });
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.idm-menu-item').forEach(m => m.classList.remove('active'));
      this._hideContextMenu();
    });

    // 1. Menu Item Actions
    document.getElementById('menu-add-url').addEventListener('click', () => this.dialogs.openAddUrlModal());
    document.getElementById('menu-add-batch').addEventListener('click', () => {
      const urls = prompt('أدخل روابط التحميل (رابط في كل سطر):', 'https://example.com/file1.zip\nhttps://example.com/file2.zip');
      if (urls) {
        urls.split('\n').map(u => u.trim()).filter(Boolean).forEach(u => {
          this.dialogs.openDownloadInfoForUrl(u);
        });
      }
    });
    document.getElementById('menu-add-clipboard').addEventListener('click', async () => {
      try {
        if (navigator.clipboard) {
          const text = await navigator.clipboard.readText();
          if (text && text.startsWith('http')) {
            this.dialogs.openAddUrlModal(text);
            return;
          }
        }
      } catch (e) {}
      this.dialogs.openAddUrlModal();
    });
    document.getElementById('menu-grabber-wizard').addEventListener('click', () => this.dialogs.openModal('modal-grabber'));
    document.getElementById('menu-export-db').addEventListener('click', () => {
      const json = this.db.exportDatabase();
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `idm-realm-database-backup-${Date.now()}.json`;
      a.click();
    });
    document.getElementById('menu-exit').addEventListener('click', () => {
      if (confirm('هل تريد بالتأكيد إغلاق تطبيق IDM؟')) {
        window.close();
      }
    });

    // Downloads menu actions
    document.getElementById('menu-resume-all').addEventListener('click', () => this.engine.resumeAll());
    document.getElementById('menu-stop-all').addEventListener('click', () => this.engine.pauseAll());
    document.getElementById('menu-delete-completed').addEventListener('click', () => this.deleteCompletedDownloads());
    document.getElementById('menu-speed-limiter').addEventListener('click', () => this.dialogs.openModal('modal-speed-limiter'));
    document.getElementById('menu-scheduler').addEventListener('click', () => this.dialogs.openModal('modal-scheduler'));
    document.getElementById('menu-options').addEventListener('click', () => this.dialogs.openModal('modal-options'));

    // View menu actions
    document.getElementById('menu-toggle-dark').addEventListener('click', () => this.toggleDarkMode());
    document.getElementById('menu-toggle-sidebar').addEventListener('click', () => this.toggleSidebar());
    document.getElementById('menu-toggle-language').addEventListener('click', () => this.toggleLanguage());
    document.getElementById('menu-toggle-bigtext').addEventListener('click', () => this.toggleBigText());
    document.getElementById('menu-video-sniffer-demo').addEventListener('click', () => this.dialogs.openModal('modal-video-sniffer'));

    // Help menu actions
    document.getElementById('menu-about').addEventListener('click', () => this.dialogs.openModal('modal-about'));
    document.getElementById('menu-check-update').addEventListener('click', () => {
      alert('أنت تستخدم أحدث إصدار: Internet Download Manager 6.43 Build 19 (تحديث 25 نوفمبر 2026).');
    });

    // 2. Toolbar 9-Buttons Actions
    document.getElementById('btn-add-url').addEventListener('click', () => this.dialogs.openAddUrlModal());
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeSelected());
    document.getElementById('btn-stop').addEventListener('click', () => this.pauseSelected());
    document.getElementById('btn-stop-all').addEventListener('click', () => this.engine.pauseAll());
    document.getElementById('btn-delete').addEventListener('click', () => this.deleteSelected());
    document.getElementById('btn-delete-completed').addEventListener('click', () => this.deleteCompletedDownloads());
    document.getElementById('btn-options').addEventListener('click', () => this.dialogs.openModal('modal-options'));
    document.getElementById('btn-scheduler').addEventListener('click', () => this.dialogs.openModal('modal-scheduler'));
    document.getElementById('btn-tell-friend').addEventListener('click', () => {
      alert('شارك برنامج IDM مع أصدقائك عبر الرابط: https://www.internetdownloadmanager.com');
    });

    // Extra toolbar buttons
    document.getElementById('btn-video-sniffer-pill').addEventListener('click', () => this.dialogs.openModal('modal-video-sniffer'));
    document.getElementById('btn-speed-limiter-pill').addEventListener('click', () => this.dialogs.openModal('modal-speed-limiter'));
    document.getElementById('quick-search-input').addEventListener('input', (e) => {
      this.searchQuery = e.target.value.toLowerCase();
      this.renderDownloadsTable();
    });

    // Window controls (Titlebar)
    document.getElementById('btn-minimize').addEventListener('click', () => {
      if (window.electronAPI) window.electronAPI.minimize();
    });
    document.getElementById('btn-maximize').addEventListener('click', () => {
      if (window.electronAPI) window.electronAPI.maximize();
    });
    document.getElementById('btn-close').addEventListener('click', () => {
      if (window.electronAPI) window.electronAPI.close();
      else if (confirm('إغلاق IDM؟')) window.close();
    });

    // Sidebar Category Filter Clicks
    document.querySelectorAll('.idm-tree-node').forEach(node => {
      node.addEventListener('click', () => {
        document.querySelectorAll('.idm-tree-node').forEach(n => n.classList.remove('selected'));
        node.classList.add('selected');

        const cat = node.getAttribute('data-category');
        const filter = node.getAttribute('data-filter');

        if (cat) {
          this.currentCategoryFilter = cat;
          this.currentStatusFilter = null;
        } else if (filter) {
          this.currentCategoryFilter = 'all';
          this.currentStatusFilter = filter;
        }
        this.renderDownloadsTable();
      });
    });

    // Table Header Sorting
    document.querySelectorAll('#idm-downloads-table th').forEach(th => {
      th.addEventListener('click', () => {
        const col = th.getAttribute('data-sort');
        if (!col) return;
        if (this.sortColumn === col) {
          this.sortReverse = !this.sortReverse;
        } else {
          this.sortColumn = col;
          this.sortReverse = false;
        }
        this.renderDownloadsTable();
      });
    });

    // Context Menu Actions
    const ctx = document.getElementById('table-context-menu');
    document.getElementById('ctx-resume').addEventListener('click', () => this.resumeSelected());
    document.getElementById('ctx-pause').addEventListener('click', () => this.pauseSelected());
    document.getElementById('ctx-stop').addEventListener('click', () => this.pauseSelected());
    document.getElementById('ctx-delete').addEventListener('click', () => this.deleteSelected());
    document.getElementById('ctx-copy-url').addEventListener('click', () => {
      const firstId = Array.from(this.selectedDownloadIds)[0];
      if (firstId) {
        const item = this.db.objectForPrimaryKey('DownloadItem', firstId);
        if (item && navigator.clipboard) {
          navigator.clipboard.writeText(item.url);
          alert('تم نسخ الرابط إلى الحافظة: ' + item.url);
        }
      }
    });
    document.getElementById('ctx-properties').addEventListener('click', () => {
      const firstId = Array.from(this.selectedDownloadIds)[0];
      if (firstId) {
        const item = this.db.objectForPrimaryKey('DownloadItem', firstId);
        if (item) {
          alert(`خصائص التحميل:\n\nاسم الملف: ${item.filename}\nالرابط: ${item.url}\nالمسار: ${item.savePath}\nالحجم: ${this.formatBytes(item.size)}\nتاريخ الإضافة: ${new Date(item.createdAt).toLocaleString()}`);
        }
      }
    });

    // Resizable Splitter
    this._initSplitter();
  }

  _initSplitter() {
    const splitter = document.getElementById('idm-splitter');
    const sidebar = document.getElementById('idm-sidebar-panel');
    let isDragging = false;

    splitter.addEventListener('mousedown', (e) => {
      isDragging = true;
      document.body.style.cursor = 'col-resize';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const isRtl = document.body.classList.contains('rtl-dir');
      let newWidth = isRtl ? (window.innerWidth - e.clientX) : e.clientX;
      if (newWidth > 140 && newWidth < 500) {
        sidebar.style.width = newWidth + 'px';
      }
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        document.body.style.cursor = '';
      }
    });
  }

  _bindEngineEvents() {
    this.engine.onProgress((updatedItem) => {
      this.updateTableRow(updatedItem);
      if (this.dialogs.currentInspectedDownloadId === updatedItem.id) {
        this.dialogs.updateProgressDialogView(updatedItem);
      }
      this.updateStatusBar();
    });
  }

  onDownloadFinished(item) {
    this.playTone('complete');
    this.renderSidebarBadges();
    this.renderDownloadsTable();

    const showDialog = document.getElementById('progress-check-on-complete').checked;
    if (showDialog) {
      this.dialogs.showCompleteDialog(item);
    }
  }

  _applyStoredSettings() {
    const settings = this.db.objectForPrimaryKey('AppSettings', 'current_settings');
    if (settings) {
      if (settings.theme === 'dark') {
        document.body.classList.add('dark-mode');
        document.getElementById('dark-mode-check').style.display = 'inline';
      } else {
        document.body.classList.remove('dark-mode');
        document.getElementById('dark-mode-check').style.display = 'none';
      }

      if (settings.makeBigText) {
        document.body.classList.add('big-text');
      }

      if (settings.language === 'en') {
        document.body.classList.remove('rtl-dir');
        document.body.dir = 'ltr';
      }
    }
  }

  toggleDarkMode() {
    const isDark = document.body.classList.toggle('dark-mode');
    document.getElementById('dark-mode-check').style.display = isDark ? 'inline' : 'none';
    this.db.write(() => {
      this.db.create('AppSettings', {
        id: 'current_settings',
        theme: isDark ? 'dark' : 'classic'
      }, 'modified');
    });
  }

  toggleSidebar() {
    const sidebar = document.getElementById('idm-sidebar-panel');
    const splitter = document.getElementById('idm-splitter');
    const isVisible = sidebar.style.display !== 'none';
    sidebar.style.display = isVisible ? 'none' : 'block';
    splitter.style.display = isVisible ? 'none' : 'block';
    document.getElementById('sidebar-check').style.display = isVisible ? 'none' : 'inline';
  }

  toggleLanguage() {
    const isRtl = document.body.classList.contains('rtl-dir');
    if (isRtl) {
      document.body.classList.remove('rtl-dir');
      document.body.dir = 'ltr';
    } else {
      document.body.classList.add('rtl-dir');
      document.body.dir = 'rtl';
    }
    this.db.write(() => {
      this.db.create('AppSettings', {
        id: 'current_settings',
        language: isRtl ? 'en' : 'ar'
      }, 'modified');
    });
  }

  toggleBigText() {
    const isBig = document.body.classList.toggle('big-text');
    this.db.write(() => {
      this.db.create('AppSettings', {
        id: 'current_settings',
        makeBigText: isBig
      }, 'modified');
    });
  }

  updateSpeedLimiterUI(enabled, speedKB) {
    const pill = document.getElementById('btn-speed-limiter-pill');
    if (pill) {
      if (enabled) {
        pill.classList.add('active');
        pill.textContent = `⚡ محدد السرعة: ${speedKB} KB/s`;
      } else {
        pill.classList.remove('active');
        pill.textContent = `⚡ محدد السرعة: معطل`;
      }
    }
  }

  // Sidebar badge counts
  renderSidebarBadges() {
    const items = this.db.objects('DownloadItem');
    document.getElementById('badge-all').textContent = items.length;

    const countByCat = (c) => items.filter(i => i.category === c).length;
    document.getElementById('badge-music').textContent = countByCat('Music');
    document.getElementById('badge-video').textContent = countByCat('Video');
    document.getElementById('badge-programs').textContent = countByCat('Programs');
    document.getElementById('badge-documents').textContent = countByCat('Documents');
    document.getElementById('badge-compressed').textContent = countByCat('Compressed');

    document.getElementById('badge-unfinished').textContent = items.filter(i => i.status !== 'Complete').length;
    document.getElementById('badge-finished').textContent = items.filter(i => i.status === 'Complete').length;
  }

  // Table Rendering
  renderDownloadsTable() {
    const tbody = document.getElementById('downloads-tbody');
    if (!tbody) return;

    let items = this.db.objects('DownloadItem');

    // Filter by Category
    if (this.currentCategoryFilter !== 'all') {
      items = items.filter(i => i.category === this.currentCategoryFilter);
    }

    // Filter by Status / Special Node
    if (this.currentStatusFilter === 'unfinished') {
      items = items.filter(i => i.status !== 'Complete');
    } else if (this.currentStatusFilter === 'finished') {
      items = items.filter(i => i.status === 'Complete');
    }

    // Filter by Search Query
    if (this.searchQuery) {
      items = items.filter(i => 
        i.filename.toLowerCase().includes(this.searchQuery) || 
        (i.description && i.description.toLowerCase().includes(this.searchQuery))
      );
    }

    // Sort items
    items.sort((a, b) => {
      let valA = a[this.sortColumn];
      let valB = b[this.sortColumn];
      if (valA < valB) return this.sortReverse ? 1 : -1;
      if (valA > valB) return this.sortReverse ? -1 : 1;
      return 0;
    });

    tbody.innerHTML = '';
    items.forEach(item => {
      const tr = this._createTableRowElement(item);
      tbody.appendChild(tr);
    });

    this.updateToolbarButtons();
    this.updateStatusBar();
  }

  _createTableRowElement(item) {
    const tr = document.createElement('tr');
    tr.id = `row-${item.id}`;
    tr.setAttribute('data-id', item.id);
    if (this.selectedDownloadIds.has(item.id)) {
      tr.classList.add('selected');
    }

    const percent = item.size > 0 ? ((item.downloadedBytes / item.size) * 100).toFixed(1) : 0;
    const isComplete = item.status === 'Complete';
    const isPaused = item.status === 'Paused';

    tr.innerHTML = `
      <td>
        <span style="margin-right: 6px;">${this._getFileIcon(item.filename)}</span>
        <span>${item.filename}</span>
      </td>
      <td style="text-align: right;">${this.formatBytes(item.size)}</td>
      <td>
        <div class="idm-status-cell">
          <div class="idm-progress-bg">
            <div class="idm-progress-fill ${isComplete ? 'complete' : ''} ${isPaused ? 'paused' : ''}" style="width: ${percent}%;"></div>
          </div>
          <span class="idm-progress-text">${isComplete ? 'Complete' : percent + '%'}</span>
        </div>
      </td>
      <td>${item.timeLeft || '--:--'}</td>
      <td style="text-align: right;">${item.speed > 0 ? (item.speed / (1024 * 1024)).toFixed(1) + ' MB/s' : ''}</td>
      <td style="text-align: center;">${item.queueId ? '1' : ''}</td>
      <td>${item.description || ''}</td>
    `;

    // Row click selection
    tr.addEventListener('click', (e) => {
      if (!e.ctrlKey && !e.shiftKey) {
        this.selectedDownloadIds.clear();
      }
      if (this.selectedDownloadIds.has(item.id)) {
        this.selectedDownloadIds.delete(item.id);
      } else {
        this.selectedDownloadIds.add(item.id);
      }
      this._updateRowSelectionsUI();
      this.updateToolbarButtons();
    });

    // Double-click: open progress dialog or open file if completed
    tr.addEventListener('dblclick', () => {
      if (item.status === 'Complete') {
        this.dialogs.showCompleteDialog(item);
      } else {
        this.dialogs.openProgressDialog(item.id);
      }
    });

    // Right-click context menu
    tr.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!this.selectedDownloadIds.has(item.id)) {
        this.selectedDownloadIds.clear();
        this.selectedDownloadIds.add(item.id);
        this._updateRowSelectionsUI();
        this.updateToolbarButtons();
      }
      this._showContextMenu(e.clientX, e.clientY);
    });

    return tr;
  }

  updateTableRow(item) {
    const row = document.getElementById(`row-${item.id}`);
    if (!row) return;

    const percent = item.size > 0 ? ((item.downloadedBytes / item.size) * 100).toFixed(1) : 0;
    const isComplete = item.status === 'Complete';
    const isPaused = item.status === 'Paused';

    const fill = row.querySelector('.idm-progress-fill');
    if (fill) {
      fill.style.width = `${percent}%`;
      fill.className = `idm-progress-fill ${isComplete ? 'complete' : ''} ${isPaused ? 'paused' : ''}`;
    }

    const text = row.querySelector('.idm-progress-text');
    if (text) {
      text.textContent = isComplete ? 'Complete' : percent + '%';
    }

    const cells = row.querySelectorAll('td');
    if (cells.length >= 6) {
      cells[3].textContent = item.timeLeft || '--:--';
      cells[4].textContent = item.speed > 0 ? (item.speed / (1024 * 1024)).toFixed(1) + ' MB/s' : '';
    }
  }

  _updateRowSelectionsUI() {
    document.querySelectorAll('#downloads-tbody tr').forEach(tr => {
      const id = tr.getAttribute('data-id');
      if (this.selectedDownloadIds.has(id)) {
        tr.classList.add('selected');
      } else {
        tr.classList.remove('selected');
      }
    });
  }

  updateToolbarButtons() {
    const hasSelection = this.selectedDownloadIds.size > 0;
    const btnResume = document.getElementById('btn-resume');
    const btnStop = document.getElementById('btn-stop');
    const btnDelete = document.getElementById('btn-delete');

    btnResume.disabled = !hasSelection;
    btnStop.disabled = !hasSelection;
    btnDelete.disabled = !hasSelection;
  }

  updateStatusBar() {
    const items = this.db.objects('DownloadItem');
    const active = items.filter(i => i.status === 'Downloading');
    let totalSpeedBytes = 0;
    active.forEach(i => totalSpeedBytes += (i.speed || 0));

    document.getElementById('status-total-count').textContent = `إجمالي الملفات: ${items.length}`;
    document.getElementById('status-active-count').textContent = `التحميلات الجارية: ${active.length}`;
    document.getElementById('status-total-speed').textContent = 
      `السرعة الكلية: ${(totalSpeedBytes / (1024 * 1024)).toFixed(1)} MB/s`;
  }

  _showContextMenu(x, y) {
    const ctx = document.getElementById('table-context-menu');
    ctx.style.display = 'block';

    // Boundary detection
    if (x + 190 > window.innerWidth) x = window.innerWidth - 195;
    if (y + 240 > window.innerHeight) y = window.innerHeight - 245;

    ctx.style.left = `${x}px`;
    ctx.style.top = `${y}px`;
  }

  _hideContextMenu() {
    const ctx = document.getElementById('table-context-menu');
    if (ctx) ctx.style.display = 'none';
  }

  // Toolbar Actions on Selected Items
  resumeSelected() {
    this.selectedDownloadIds.forEach(id => {
      this.engine.startDownload(id);
    });
    this.renderDownloadsTable();
  }

  pauseSelected() {
    this.selectedDownloadIds.forEach(id => {
      this.engine.pauseDownload(id);
    });
    this.renderDownloadsTable();
  }

  deleteSelected() {
    if (this.selectedDownloadIds.size === 0) return;
    if (confirm(`هل أنت متأكد من حذف ${this.selectedDownloadIds.size} ملف من قائمة التنزيلات؟`)) {
      this.db.write(() => {
        this.selectedDownloadIds.forEach(id => {
          const item = this.db.objectForPrimaryKey('DownloadItem', id);
          if (item) this.db.delete(item);
        });
      });
      this.selectedDownloadIds.clear();
      this.renderSidebarBadges();
      this.renderDownloadsTable();
    }
  }

  deleteCompletedDownloads() {
    const completed = this.db.objects('DownloadItem').filter(i => i.status === 'Complete');
    if (completed.length === 0) {
      alert('لا توجد ملفات مكتملة لحذفها.');
      return;
    }
    if (confirm(`حذف جميع الملفات المكتملة (${completed.length} ملف)؟`)) {
      this.db.write(() => {
        completed.forEach(item => this.db.delete(item));
      });
      this.renderSidebarBadges();
      this.renderDownloadsTable();
    }
  }

  formatBytes(bytes) {
    if (bytes === 0 || isNaN(bytes)) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  _getFileIcon(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    if (['zip', 'rar', '7z', 'tar', 'gz', 'iso'].includes(ext)) return '📦';
    if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'ts'].includes(ext)) return '🎬';
    if (['mp3', 'wav', 'aac', 'flac'].includes(ext)) return '🎵';
    if (['pdf', 'doc', 'docx', 'xls', 'txt'].includes(ext)) return '📄';
    if (['exe', 'msi', 'apk'].includes(ext)) return '💻';
    return '📁';
  }
}

// Instantiate and Boot App on DOMContentLoaded
window.addEventListener('DOMContentLoaded', () => {
  window.IDM_APP = new IDMApp();
  window.IDM_APP.init();
});
