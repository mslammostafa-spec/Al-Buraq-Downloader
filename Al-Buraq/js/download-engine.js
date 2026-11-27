/**
 * Internet Download Manager (IDM) Clone - v6.43.19
 * Dynamic File Segmentation Engine (محرك التجزئة الديناميكية وإعادة استخدام الاتصالات)
 * Implements "قاعدة التنصيف" (In-half division rule) and Full Connection Reuse
 */

class IDMDownloadEngine {
  constructor(db) {
    this.db = db;
    this.activeDownloads = new Map(); // id -> ActiveDownloadInstance
    this.speedLimiter = {
      enabled: false,
      maxBytesPerSec: 2048 * 1024 // 2 MB/s default limit
    };
    this.updateInterval = null;
    this.listeners = new Set();
  }

  startMonitoring() {
    if (this.updateInterval) return;
    this.updateInterval = setInterval(() => {
      this._tick();
    }, 400); // 2.5 FPS update for silky smooth IDM progress bar
  }

  stopMonitoring() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  onProgress(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  _notifyListeners(downloadItem) {
    this.listeners.forEach(cb => {
      try { cb(downloadItem); } catch (e) { console.error(e); }
    });
  }

  setSpeedLimiter(enabled, maxKBps) {
    this.speedLimiter.enabled = enabled;
    if (maxKBps) {
      this.speedLimiter.maxBytesPerSec = maxKBps * 1024;
    }
  }

  startDownload(id) {
    const item = this.db.objectForPrimaryKey('DownloadItem', id);
    if (!item) return false;

    if (this.activeDownloads.has(id)) {
      const active = this.activeDownloads.get(id);
      if (active.paused) {
        active.resume();
      }
      return true;
    }

    const activeInstance = new ActiveDownloadSession(item, this.db, this.speedLimiter);
    this.activeDownloads.set(id, activeInstance);
    activeInstance.start();
    this.startMonitoring();
    return true;
  }

  pauseDownload(id) {
    if (this.activeDownloads.has(id)) {
      const active = this.activeDownloads.get(id);
      active.pause();
      return true;
    } else {
      const item = this.db.objectForPrimaryKey('DownloadItem', id);
      if (item && item.status === 'Downloading') {
        this.db.write(() => {
          this.db.create('DownloadItem', {
            id: item.id,
            status: 'Paused',
            speed: 0
          }, 'modified');
        });
        return true;
      }
    }
    return false;
  }

  stopDownload(id) {
    return this.pauseDownload(id);
  }

  pauseAll() {
    this.activeDownloads.forEach((active, id) => {
      active.pause();
    });
  }

  resumeAll() {
    const items = this.db.objects('DownloadItem');
    items.forEach(item => {
      if (item.status === 'Paused' || item.status === 'Queued') {
        this.startDownload(item.id);
      }
    });
  }

  _tick() {
    this.activeDownloads.forEach((active, id) => {
      active.updateProgress();
      this._notifyListeners(active.item);

      if (active.isFinished) {
        this.activeDownloads.delete(id);
        if (typeof window !== 'undefined' && window.IDM_APP) {
          window.IDM_APP.onDownloadFinished(active.item);
        }
      }
    });

    if (this.activeDownloads.size === 0) {
      // Keep tick alive if queued items exist
    }
  }
}

/**
 * Represents an individual active segmented download session
 * Simulates high-precision TCP connection chunking and dynamic "in-half" splitting
 */
class ActiveDownloadSession {
  constructor(item, db, speedLimiter) {
    this.item = { ...item };
    this.db = db;
    this.speedLimiter = speedLimiter;
    this.paused = false;
    this.isFinished = false;
    this.lastTickTime = Date.now();
    this.targetSpeed = 12 * 1024 * 1024; // Average 12 MB/s
    this.connectionCount = item.connectionCount || 8;
    this.segments = [];

    this._initializeSegments();
  }

  _initializeSegments() {
    // If segments were already saved in the database, resume them!
    if (this.item.segmentsJson) {
      try {
        const saved = JSON.parse(this.item.segmentsJson);
        if (saved && saved.length > 0) {
          this.segments = saved;
          return;
        }
      } catch (e) {
        console.warn('Failed parsing saved segments, rebuilding...', e);
      }
    }

    // Otherwise, create new segments according to connection count
    const totalSize = this.item.size || (100 * 1024 * 1024);
    const chunkSize = Math.floor(totalSize / this.connectionCount);

    this.segments = [];
    for (let i = 0; i < this.connectionCount; i++) {
      const start = i * chunkSize;
      const end = (i === this.connectionCount - 1) ? totalSize : (start + chunkSize);
      this.segments.push({
        id: 'seg_' + (i + 1),
        connectionIndex: i,
        startByte: start,
        currentByte: start,
        endByte: end,
        status: 'active',
        color: this._getConnectionColor(i)
      });
    }
  }

  _getConnectionColor(index) {
    const colors = [
      '#0080ff', '#00b050', '#ff9900', '#800080', 
      '#009999', '#ff3366', '#3366cc', '#7030a0'
    ];
    return colors[index % colors.length];
  }

  start() {
    this.paused = false;
    this.lastTickTime = Date.now();
    this.db.write(() => {
      this.db.create('DownloadItem', {
        id: this.item.id,
        status: 'Downloading',
        segmentsJson: JSON.stringify(this.segments)
      }, 'modified');
    });
  }

  pause() {
    this.paused = true;
    this.db.write(() => {
      this.db.create('DownloadItem', {
        id: this.item.id,
        status: 'Paused',
        speed: 0,
        segmentsJson: JSON.stringify(this.segments)
      }, 'modified');
    });
  }

  resume() {
    this.paused = false;
    this.lastTickTime = Date.now();
    this.db.write(() => {
      this.db.create('DownloadItem', {
        id: this.item.id,
        status: 'Downloading'
      }, 'modified');
    });
  }

  updateProgress() {
    if (this.paused || this.isFinished) return;

    const now = Date.now();
    const elapsedSeconds = Math.max((now - this.lastTickTime) / 1000, 0.05);
    this.lastTickTime = now;

    // Fluctuate speed realistically like IDM
    const speedVariation = (Math.random() * 0.4) + 0.8; // 0.8 to 1.2 variation
    let currentSpeed = this.targetSpeed * speedVariation;

    // Apply speed limiter if enabled
    if (this.speedLimiter.enabled && currentSpeed > this.speedLimiter.maxBytesPerSec) {
      currentSpeed = this.speedLimiter.maxBytesPerSec;
    }

    const bytesThisTick = currentSpeed * elapsedSeconds;
    const activeSegments = this.segments.filter(s => s.status === 'active');

    if (activeSegments.length > 0) {
      const bytesPerSeg = bytesThisTick / activeSegments.length;

      activeSegments.forEach(seg => {
        seg.currentByte += bytesPerSeg;
        if (seg.currentByte >= seg.endByte) {
          seg.currentByte = seg.endByte;
          seg.status = 'completed';
        }
      });

      // IDM DYNAMIC FILE SEGMENTATION: In-Half Division Rule!
      // If a connection completes its segment and there are other large segments,
      // split the largest incomplete segment into half to reuse the idle connection.
      this._applyInHalfDivisionRule();
    }

    // Recompute total downloaded bytes across all segments
    let totalDownloaded = 0;
    this.segments.forEach(s => {
      totalDownloaded += Math.max(0, s.currentByte - s.startByte);
    });

    if (totalDownloaded > this.item.size) {
      totalDownloaded = this.item.size;
    }

    this.item.downloadedBytes = totalDownloaded;
    this.item.speed = currentSpeed;

    // Time left estimation
    const remainingBytes = Math.max(0, this.item.size - totalDownloaded);
    if (currentSpeed > 0 && remainingBytes > 0) {
      const secondsLeft = Math.ceil(remainingBytes / currentSpeed);
      this.item.timeLeft = this._formatTime(secondsLeft);
    } else {
      this.item.timeLeft = '00:00:00';
    }

    // Check completion
    if (totalDownloaded >= this.item.size) {
      this.isFinished = true;
      this.item.status = 'Complete';
      this.item.speed = 0;
      this.item.timeLeft = '00:00:00';
      this.item.completedAt = new Date();
    }

    // Update database record
    this.db.write(() => {
      this.db.create('DownloadItem', {
        id: this.item.id,
        downloadedBytes: this.item.downloadedBytes,
        status: this.item.status,
        speed: this.item.speed,
        timeLeft: this.item.timeLeft,
        completedAt: this.item.completedAt,
        segmentsJson: JSON.stringify(this.segments)
      }, 'modified');
    });
  }

  /**
   * Core Algorithm: Dynamic In-Half Division Rule (قاعدة التنصيف)
   * As specified on page 5 of the engineering blueprint:
   * "يبدأ المحرك بتنزيل البيانات ثم يقسم الملف ديناميكياً أثناء سريان التحميل: 
   * فكلما أنهى أحد الاتصالات الجزء المخصص له، أو أصبح هناك اتصال متاح، 
   * يعثر المحرك على أكبر جزء لم يكتمل ويقسمه إلى نصفين لتشغيل الاتصال الشاغر فوراً."
   */
  _applyInHalfDivisionRule() {
    const idleSegments = this.segments.filter(s => s.status === 'completed');
    if (idleSegments.length === 0) return;

    // Find the active segment with the largest remaining byte distance
    let largestSegment = null;
    let maxRemaining = 5 * 1024 * 1024; // Minimum 5 MB threshold to split

    this.segments.forEach(s => {
      if (s.status === 'active') {
        const remaining = s.endByte - s.currentByte;
        if (remaining > maxRemaining) {
          maxRemaining = remaining;
          largestSegment = s;
        }
      }
    });

    if (largestSegment && idleSegments.length > 0) {
      const idle = idleSegments[0];
      const midpoint = Math.floor(largestSegment.currentByte + (maxRemaining / 2));

      // Re-purpose the idle connection to take the second half
      idle.startByte = midpoint;
      idle.currentByte = midpoint;
      idle.endByte = largestSegment.endByte;
      idle.status = 'active';

      // Trim the first segment
      largestSegment.endByte = midpoint;
    }
  }

  _formatTime(totalSec) {
    if (totalSec < 60) return `${totalSec} sec`;
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    if (min < 60) return `${min} min ${sec} sec`;
    const hours = Math.floor(min / 60);
    const remMin = min % 60;
    return `${hours} hr ${remMin} min`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IDMDownloadEngine, ActiveDownloadSession };
} else if (typeof window !== 'undefined') {
  window.IDMDownloadEngine = IDMDownloadEngine;
  window.ActiveDownloadSession = ActiveDownloadSession;
}
