/**
 * Internet Download Manager (IDM) Clone - v6.43.19
 * Realm DB Schema Definitions
 * Compatible with Realm JavaScript SDK (Node / Electron / React Native / Realm Web)
 */

const RealmSchemas = {
  SegmentChunkSchema: {
    name: 'SegmentChunk',
    embedded: true,
    properties: {
      id: 'string',
      connectionIndex: 'int',
      startByte: 'double',
      endByte: 'double',
      currentByte: 'double',
      status: 'string' // 'active', 'completed', 'idle'
    }
  },

  DownloadItemSchema: {
    name: 'DownloadItem',
    primaryKey: 'id',
    properties: {
      id: 'string',
      filename: 'string',
      url: 'string',
      savePath: 'string',
      size: 'double',
      downloadedBytes: 'double',
      status: 'string', // 'Downloading', 'Paused', 'Complete', 'Error', 'Queued'
      speed: 'double', // bytes/sec
      timeLeft: 'string',
      queueId: 'string?',
      category: 'string', // 'Music', 'Video', 'Programs', 'Documents', 'Compressed', etc.
      description: 'string?',
      resumeSupported: { type: 'bool', default: true },
      connectionCount: { type: 'int', default: 8 },
      segmentsJson: 'string?', // Stores connection chunk progress
      createdAt: 'date',
      completedAt: 'date?',
      lastModified: 'string?',
      error: 'string?'
    }
  },

  CategorySchema: {
    name: 'Category',
    primaryKey: 'id',
    properties: {
      id: 'string',
      name: 'string',
      nameAr: 'string',
      icon: 'string',
      defaultFolder: 'string',
      extensions: 'string' // comma-separated extensions
    }
  },

  QueueSchema: {
    name: 'Queue',
    primaryKey: 'id',
    properties: {
      id: 'string',
      name: 'string',
      isDefault: { type: 'bool', default: false },
      startTime: { type: 'string', default: '23:30' },
      stopTime: { type: 'string', default: '06:30' },
      maxConcurrentFiles: { type: 'int', default: 4 },
      whenDoneAction: { type: 'string', default: 'nothing' }, // 'nothing', 'hang_up', 'shutdown', 'exit_idm', 'force_close'
      fileIdsJson: { type: 'string', default: '[]' },
      active: { type: 'bool', default: false }
    }
  },

  GrabberProjectSchema: {
    name: 'GrabberProject',
    primaryKey: 'id',
    properties: {
      id: 'string',
      name: 'string',
      startUrl: 'string',
      projectTemplate: 'string',
      saveFolder: 'string',
      depth: { type: 'int', default: 2 },
      fileTypes: 'string',
      convertLinksToLocal: { type: 'bool', default: true },
      discoveredFilesJson: { type: 'string', default: '[]' },
      status: 'string', // 'idle', 'exploring', 'completed'
      createdAt: 'date'
    }
  },

  SiteLoginSchema: {
    name: 'SiteLogin',
    primaryKey: 'id',
    properties: {
      id: 'string',
      sitePattern: 'string',
      username: 'string',
      password: 'string'
    }
  },

  AppSettingsSchema: {
    name: 'AppSettings',
    primaryKey: 'id',
    properties: {
      id: 'string',
      theme: { type: 'string', default: 'classic' }, // 'classic' | 'dark'
      language: { type: 'string', default: 'ar' }, // 'ar' | 'en'
      makeBigText: { type: 'bool', default: false },
      startWithWindows: { type: 'bool', default: true },
      advancedBrowserIntegration: { type: 'bool', default: true },
      clipboardMonitoring: { type: 'bool', default: true },
      startIEMonitor: { type: 'bool', default: false },
      fileTypesExtensions: { 
        type: 'string', 
        default: '3GP 7Z AAC ACE AIF ARJ ASF AVI BIN BZ2 EXE GZ GZIP IMG ISO LZH M4A M4V MKV MOV MP3 MP4 MPA MPE MPEG MPG MSI MSU OGG OGV PDF PLJ PPS PPT PPTX QT R0* R1* RA RAR RM RMVB SEA SIT SITX TAR TIF TIFF TS WAV WMA WMV Z ZIP' 
      },
      exceptionsList: { type: 'string', default: '*.tonec.com\n*.google.com/recaptcha/*' },
      connectionType: { type: 'string', default: 'High Speed (Direct/LAN/Wi-Fi/4G/5G)' },
      maxConnections: { type: 'int', default: 8 },
      downloadLimitsEnabled: { type: 'bool', default: false },
      downloadLimitSize: { type: 'int', default: 40 }, // MB
      downloadLimitHours: { type: 'int', default: 1 },
      defaultDownloadDir: { type: 'string', default: 'C:\\Downloads' },
      tempDir: { type: 'string', default: 'C:\\Users\\IDM\\AppData\\Local\\Temp' },
      silentMode: { type: 'bool', default: false },
      startDownloadImmediately: { type: 'bool', default: false },
      showQueuePanel: { type: 'bool', default: true },
      ignoreTimeChanges: { type: 'bool', default: true },
      userAgent: { type: 'string', default: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Tonec IDM/6.43.19' },
      proxyEnabled: { type: 'bool', default: false },
      proxyHost: { type: 'string', default: '' },
      proxyPort: { type: 'int', default: 8080 },
      proxyExceptions: { type: 'string', default: '<local>' },
      soundEventsJson: { 
        type: 'string', 
        default: JSON.stringify({
          downloadComplete: true,
          downloadError: true,
          queueComplete: true
        }) 
      }
    }
  }
};

// Export for Node/Electron/CommonJS and Browser Window
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealmSchemas;
} else if (typeof window !== 'undefined') {
  window.RealmSchemas = RealmSchemas;
}
