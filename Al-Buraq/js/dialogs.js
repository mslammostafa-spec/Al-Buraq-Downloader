/**
 * Internet Download Manager (IDM) Clone - v6.43.19
 * Dialogs & Modal Controllers
 */

class IDMDialogManager {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    this.engine = app.engine;
    this.currentInspectedDownloadId = null;
    this.pendingDownloadData = null;

    this.initEventListeners();
  }

  initEventListeners() {
    // Close modal on close buttons or click on overlay backdrop
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.getAttribute('data-close');
        this.closeModal(modalId);
      });
    });

    document.querySelectorAll('.idm-modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          this.closeModal(overlay.id);
        }
      });
    });

    // 1. Add URL Modal
    const addUrlAuthCheck = document.getElementById('add-url-auth-check');
    const addUrlAuthFields = document.getElementById('add-url-auth-fields');
    if (addUrlAuthCheck && addUrlAuthFields) {
      addUrlAuthCheck.addEventListener('change', () => {
        addUrlAuthFields.style.display = addUrlAuthCheck.checked ? 'block' : 'none';
      });
    }

    const btnAddUrlOk = document.getElementById('btn-add-url-ok');
    if (btnAddUrlOk) {
      btnAddUrlOk.addEventListener('click', () => this.handleConfirmAddUrl());
    }

    // 2. Download File Info / Save As Modal
    const btnFileInfoStart = document.getElementById('btn-file-info-start');
    if (btnFileInfoStart) {
      btnFileInfoStart.addEventListener('click', () => this.handleStartDownloadFromInfo());
    }

    const btnFileInfoLater = document.getElementById('btn-file-info-later');
    if (btnFileInfoLater) {
      btnFileInfoLater.addEventListener('click', () => this.handleDownloadLaterFromInfo());
    }

    const btnFileInfoPreview = document.getElementById('btn-file-info-preview');
    if (btnFileInfoPreview) {
      btnFileInfoPreview.addEventListener('click', () => {
        this.openModal('modal-zip-preview');
      });
    }

    // 3. Progress Dialog Controls
    const btnProgressPause = document.getElementById('btn-progress-pause');
    if (btnProgressPause) {
      btnProgressPause.addEventListener('click', () => {
        if (!this.currentInspectedDownloadId) return;
        const item = this.db.objectForPrimaryKey('DownloadItem', this.currentInspectedDownloadId);
        if (item && item.status === 'Downloading') {
          this.engine.pauseDownload(this.currentInspectedDownloadId);
          btnProgressPause.textContent = 'Resume (استئناف)';
        } else if (item && item.status === 'Paused') {
          this.engine.startDownload(this.currentInspectedDownloadId);
          btnProgressPause.textContent = 'Pause (إيقاف مؤقت)';
        }
      });
    }

    const btnProgressCancel = document.getElementById('btn-progress-cancel');
    if (btnProgressCancel) {
      btnProgressCancel.addEventListener('click', () => {
        if (this.currentInspectedDownloadId) {
          this.engine.stopDownload(this.currentInspectedDownloadId);
        }
        this.closeModal('modal-download-progress');
      });
    }

    const btnProgressToggleDetails = document.getElementById('btn-progress-toggle-details');
    const segContainer = document.getElementById('segmentation-container');
    if (btnProgressToggleDetails && segContainer) {
      btnProgressToggleDetails.addEventListener('click', () => {
        const isHidden = segContainer.style.display === 'none';
        segContainer.style.display = isHidden ? 'block' : 'none';
        btnProgressToggleDetails.textContent = isHidden ? 'Hide details (إخفاء التفاصيل)' : 'Show details (عرض التفاصيل)';
      });
    }

    // 4. Options Dialog - 9 Tabs Navigation
    document.querySelectorAll('.idm-tab-btn').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.idm-tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.idm-tab-content').forEach(c => c.classList.remove('active'));

        tabBtn.classList.add('active');
        const targetId = tabBtn.getAttribute('data-tab');
        const targetContent = document.getElementById(targetId);
        if (targetContent) targetContent.classList.add('active');
      });
    });

    const btnOptionsSave = document.getElementById('btn-options-save');
    const btnOptionsApply = document.getElementById('btn-options-apply');
    if (btnOptionsSave) {
      btnOptionsSave.addEventListener('click', () => {
        this.saveOptionsSettings();
        this.closeModal('modal-options');
      });
    }
    if (btnOptionsApply) {
      btnOptionsApply.addEventListener('click', () => {
        this.saveOptionsSettings();
      });
    }

    // Sound tests inside options tab 9
    const btnSoundTestComplete = document.getElementById('btn-sound-test-complete');
    if (btnSoundTestComplete) {
      btnSoundTestComplete.addEventListener('click', () => this.app.playTone('complete'));
    }
    const btnSoundTestError = document.getElementById('btn-sound-test-error');
    if (btnSoundTestError) {
      btnSoundTestError.addEventListener('click', () => this.app.playTone('error'));
    }
    const btnSoundTestQueue = document.getElementById('btn-sound-test-queue');
    if (btnSoundTestQueue) {
      btnSoundTestQueue.addEventListener('click', () => this.app.playTone('queue'));
    }

    // 5. Video Sniffer Demo Controls
    const btnSnifferDropdown = document.getElementById('btn-video-sniffer-dropdown');
    const snifferMenu = document.getElementById('video-sniffer-menu');
    if (btnSnifferDropdown && snifferMenu) {
      btnSnifferDropdown.addEventListener('click', (e) => {
        e.stopPropagation();
        snifferMenu.style.display = (snifferMenu.style.display === 'block') ? 'none' : 'block';
      });
    }

    document.querySelectorAll('.idm-sniffer-opt').forEach(opt => {
      opt.addEventListener('click', () => {
        const filename = opt.getAttribute('data-name');
        const size = parseInt(opt.getAttribute('data-size'), 10);
        const format = opt.getAttribute('data-format');
        const url = `https://stream.server.org/video/${filename}`;
        
        if (snifferMenu) snifferMenu.style.display = 'none';
        this.closeModal('modal-video-sniffer');

        this.openDownloadInfoForUrl(url, {
          filename,
          size,
          category: 'Video',
          description: `Captured Stream: ${format} with IDM Auto Muxing & TS conversion`
        });
      });
    });

    // 6. Speed Limiter Modal
    const btnSaveSpeedLimiter = document.getElementById('btn-save-speed-limiter');
    if (btnSaveSpeedLimiter) {
      btnSaveSpeedLimiter.addEventListener('click', () => {
        const enabled = document.getElementById('limiter-enable-checkbox').checked;
        const speedKB = parseInt(document.getElementById('limiter-speed-kb').value, 10) || 1024;
        this.engine.setSpeedLimiter(enabled, speedKB);
        this.app.updateSpeedLimiterUI(enabled, speedKB);
        this.closeModal('modal-speed-limiter');
      });
    }

    // 7. Scheduler Dialog Controls
    const btnSchedStartNow = document.getElementById('btn-sched-start-now');
    if (btnSchedStartNow) {
      btnSchedStartNow.addEventListener('click', () => {
        this.app.engine.resumeAll();
        alert('تم تشغيل طابور التحميل بنجاح.');
        this.closeModal('modal-scheduler');
      });
    }

    // 8. Grabber Dialog Controls
    const btnGrabberStartExpl = document.getElementById('grabber-btn-start-exploring');
    if (btnGrabberStartExpl) {
      btnGrabberStartExpl.addEventListener('click', () => {
        alert('جاري استكشاف الروابط الداخلية وتنفيذ أكواد JavaScript واستخراج الوسائط...');
      });
    }

    const btnGrabberAddMain = document.getElementById('grabber-btn-add-to-main');
    if (btnGrabberAddMain) {
      btnGrabberAddMain.addEventListener('click', () => {
        // Add sample grabber files into main IDM list
        const sampleGrabbed = [
          {
            id: 'grabbed_' + Date.now(),
            filename: 'website_assets_pack.zip',
            url: 'https://example.com/assets/website_assets_pack.zip',
            savePath: 'C:\\Downloads\\Compressed\\website_assets_pack.zip',
            size: 45000000,
            downloadedBytes: 0,
            status: 'Queued',
            speed: 0,
            timeLeft: '--:--',
            queueId: 'queue_main',
            category: 'Compressed',
            description: 'IDM Grabber Extracted File'
          }
        ];
        this.db.write(() => {
          sampleGrabbed.forEach(item => this.db.create('DownloadItem', item, 'modified'));
        });
        alert('تمت إضافة الملفات المحددة من الزاحف إلى قائمة التنزيلات الرئيسية بنجاح.');
        this.closeModal('modal-grabber');
        this.app.renderDownloadsTable();
      });
    }
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
    }
  }

  // Add URL Flow
  openAddUrlModal(presetUrl = '') {
    const input = document.getElementById('add-url-input');
    if (input) {
      input.value = presetUrl || 'https://releases.ubuntu.com/24.04/ubuntu-24.04-desktop-amd64.iso';
    }
    this.openModal('modal-add-url');
  }

  handleConfirmAddUrl() {
    const url = document.getElementById('add-url-input').value.trim();
    if (!url) return;

    this.closeModal('modal-add-url');

    // Auto-detect filename, category, and file size
    const filename = this._extractFilenameFromUrl(url);
    const category = this._guessCategoryFromFilename(filename);
    const size = this._estimateFileSize(filename);

    this.openDownloadInfoForUrl(url, {
      filename,
      category,
      size,
      description: `Downloaded via IDM 6.43`
    });
  }

  openDownloadInfoForUrl(url, options = {}) {
    this.pendingDownloadData = {
      url,
      filename: options.filename || this._extractFilenameFromUrl(url),
      category: options.category || 'Compressed',
      size: options.size || (150 * 1024 * 1024),
      description: options.description || ''
    };

    document.getElementById('file-info-url').value = url;
    document.getElementById('file-info-category').value = this.pendingDownloadData.category;
    document.getElementById('file-info-size').value = this.app.formatBytes(this.pendingDownloadData.size);
    document.getElementById('file-info-save-as').value = `C:\\Downloads\\${this.pendingDownloadData.category}\\${this.pendingDownloadData.filename}`;
    document.getElementById('file-info-description').value = this.pendingDownloadData.description;

    this.openModal('modal-file-info');
  }

  handleStartDownloadFromInfo() {
    if (!this.pendingDownloadData) return;

    const category = document.getElementById('file-info-category').value;
    const saveAs = document.getElementById('file-info-save-as').value;
    const description = document.getElementById('file-info-description').value;

    const newItem = {
      id: 'dl_' + Date.now(),
      filename: this.pendingDownloadData.filename,
      url: this.pendingDownloadData.url,
      savePath: saveAs,
      size: this.pendingDownloadData.size,
      downloadedBytes: 0,
      status: 'Downloading',
      speed: 0,
      timeLeft: 'Calculating...',
      queueId: 'queue_main',
      category: category,
      description: description,
      resumeSupported: true,
      connectionCount: 8,
      createdAt: new Date()
    };

    this.db.write(() => {
      this.db.create('DownloadItem', newItem, 'modified');
    });

    this.closeModal('modal-file-info');
    this.engine.startDownload(newItem.id);
    this.app.renderDownloadsTable();
    this.openProgressDialog(newItem.id);
  }

  handleDownloadLaterFromInfo() {
    if (!this.pendingDownloadData) return;

    const category = document.getElementById('file-info-category').value;
    const saveAs = document.getElementById('file-info-save-as').value;
    const description = document.getElementById('file-info-description').value;

    const newItem = {
      id: 'dl_' + Date.now(),
      filename: this.pendingDownloadData.filename,
      url: this.pendingDownloadData.url,
      savePath: saveAs,
      size: this.pendingDownloadData.size,
      downloadedBytes: 0,
      status: 'Queued',
      speed: 0,
      timeLeft: '--:--',
      queueId: 'queue_main',
      category: category,
      description: description,
      resumeSupported: true,
      connectionCount: 8,
      createdAt: new Date()
    };

    this.db.write(() => {
      this.db.create('DownloadItem', newItem, 'modified');
    });

    this.closeModal('modal-file-info');
    this.app.renderDownloadsTable();
  }

  // Progress Dialog Display with Realtime Dynamic Segmentation
  openProgressDialog(downloadId) {
    this.currentInspectedDownloadId = downloadId;
    const item = this.db.objectForPrimaryKey('DownloadItem', downloadId);
    if (!item) return;

    this.updateProgressDialogView(item);
    this.openModal('modal-download-progress');
  }

  updateProgressDialogView(item) {
    if (this.currentInspectedDownloadId !== item.id) return;

    const percent = item.size > 0 ? ((item.downloadedBytes / item.size) * 100).toFixed(1) : 0;
    
    // Header & title
    document.getElementById('progress-dialog-title').textContent = `${percent}% ${item.filename}`;
    document.getElementById('progress-dialog-url').textContent = item.url;
    document.getElementById('progress-dialog-main-fill').style.width = `${percent}%`;

    // Metrics
    document.getElementById('progress-metric-status').textContent = (item.status === 'Downloading') ? 'Receiving data...' : item.status;
    document.getElementById('progress-metric-filesize').textContent = this.app.formatBytes(item.size);
    document.getElementById('progress-metric-downloaded').textContent = `${this.app.formatBytes(item.downloadedBytes)} (${percent}%)`;
    document.getElementById('progress-metric-speed').textContent = `${(item.speed / (1024 * 1024)).toFixed(1)} MB/s`;
    document.getElementById('progress-metric-timeleft').textContent = item.timeLeft || '00:00:00';
    document.getElementById('progress-metric-resume').textContent = item.resumeSupported ? 'Yes (مدعوم)' : 'No (غير مدعوم)';

    // Pause/Resume button label
    const btnPause = document.getElementById('btn-progress-pause');
    if (btnPause) {
      btnPause.textContent = (item.status === 'Downloading') ? 'Pause (إيقاف مؤقت)' : 'Resume (استئناف)';
    }

    // Render Dynamic Segmentation Bars Chart (الشكل 2 و 11)
    this._renderSegmentationChart(item);
  }

  _renderSegmentationChart(item) {
    const container = document.getElementById('connections-chart-container');
    if (!container) return;

    let segments = [];
    if (item.segmentsJson) {
      try { segments = JSON.parse(item.segmentsJson); } catch (e) {}
    }

    if (!segments || segments.length === 0) {
      container.innerHTML = '<div style="font-size:11px;color:#888;padding:10px;">Connecting to server and allocating segments...</div>';
      return;
    }

    let html = '';
    const totalSize = item.size || 1;

    segments.forEach((seg, idx) => {
      const segStartPercent = (seg.startByte / totalSize) * 100;
      const segWidthPercent = Math.max(0.5, ((seg.endByte - seg.startByte) / totalSize) * 100);
      const downloadedInSeg = Math.max(0, seg.currentByte - seg.startByte);
      const segFillPercent = Math.min(100, (downloadedInSeg / Math.max(1, (seg.endByte - seg.startByte))) * 100);

      html += `
        <div class="idm-connection-row" title="Connection #${idx + 1}: ${this.app.formatBytes(seg.currentByte)} of ${this.app.formatBytes(seg.endByte)}">
          <div class="idm-conn-chunk" style="left: ${segStartPercent}%; width: ${segWidthPercent}%; background: ${seg.color || '#0080ff'}; opacity: 0.85;">
            <div style="height: 100%; width: ${segFillPercent}%; background: #2ecc71;"></div>
          </div>
          <!-- Pink resume marker line as detailed on page 5 and 11 of specification -->
          <div class="idm-pink-resume-marker" style="left: ${segStartPercent}%;"></div>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  showCompleteDialog(item) {
    document.getElementById('complete-file-name').textContent = item.filename;
    document.getElementById('complete-file-details').textContent = 
      `اكتمل التنزيل بنجاح. الحجم: ${this.app.formatBytes(item.size)} في ${item.savePath}`;
    this.openModal('modal-download-complete');
  }

  saveOptionsSettings() {
    const settings = {
      id: 'current_settings',
      startWithWindows: document.getElementById('opt-start-windows').checked,
      advancedBrowserIntegration: document.getElementById('opt-adv-integration').checked,
      clipboardMonitoring: document.getElementById('opt-capture-clipboard').checked,
      fileTypesExtensions: document.getElementById('opt-file-extensions').value,
      connectionType: document.getElementById('opt-conn-type').value,
      maxConnections: parseInt(document.getElementById('opt-max-connections').value, 10),
      downloadLimitsEnabled: document.getElementById('opt-download-limits-enable').checked,
      defaultDownloadDir: document.getElementById('opt-default-dir').value,
      tempDir: document.getElementById('opt-temp-dir').value,
      silentMode: document.getElementById('opt-silent-mode').checked,
      ignoreTimeChanges: document.getElementById('opt-ignore-time-changes').checked,
      userAgent: document.getElementById('opt-user-agent').value
    };

    this.db.write(() => {
      this.db.create('AppSettings', settings, 'modified');
    });

    alert('تم حفظ إعدادات البرنامج في قاعدة بيانات Realm DB بنجاح.');
  }

  _extractFilenameFromUrl(url) {
    try {
      const parts = url.split('/');
      const last = parts[parts.length - 1].split('?')[0];
      return last || 'downloaded_file.bin';
    } catch (e) {
      return 'file_' + Date.now();
    }
  }

  _guessCategoryFromFilename(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const categories = this.db.objects('Category');
    for (const cat of categories) {
      const extList = cat.extensions.toLowerCase().split(',');
      if (extList.includes(ext)) {
        return cat.name;
      }
    }
    return 'Compressed';
  }

  _estimateFileSize(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    if (ext === 'iso') return 4500 * 1024 * 1024;
    if (ext === 'mp4' || ext === 'mkv') return 850 * 1024 * 1024;
    if (ext === 'exe' || ext === 'msi') return 120 * 1024 * 1024;
    if (ext === 'pdf') return 15 * 1024 * 1024;
    return 65 * 1024 * 1024;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IDMDialogManager };
} else if (typeof window !== 'undefined') {
  window.IDMDialogManager = IDMDialogManager;
}
