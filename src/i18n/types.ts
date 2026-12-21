import type { QuickLinksText } from "./sections/quickLinks.ts";

export type LocaleCode = "zh-CN" | "en";

export type Translations = {
  /** Native language name shown in the locale picker. */
  localeLabel: string;
  /** BCP-47 tag handed to Intl for dates and numbers. */
  localeTag: string;
  quickLinks: QuickLinksText;

  common: {
    close: string;
    retry: string;
    refresh: string;
    clear: string;
    saved: string;
    connecting: string;
    noMessages: string;
  };
  messages: {
    title: string;
    sources: string;
    wechat: string;
    mail: string;
    qqMail: string;
    qqNotifications: string;
    telegram: string;
    wechatReminders: string;
    newReminder: string;
    newMessage: string;
    popupNewMessage: string;
    popupCount: (count: number) => string;
    newMail: string;
    wechatPreview: string;
    openNewMail: string;
    newMailLabel: string;
    sourceLabels: {
      qq: string;
      wechat: string;
      qqMail: string;
      telegram: string;
    };
    collapsedTask: (title: string) => string;
    expand: (label: string) => string;
    openPreview: (text: string, source: string) => string;
    badge: (count: number, wechat: boolean) => string;
    label: (text: string) => string;
    qqPreview: (title: string, body: string) => string;
  };
  dsh: {
    pageTitle: string;
    justNow: string;
    minutesAgo: (minutes: number) => string;
    hoursAgo: (hours: number) => string;
    back: string;
    you: string;
    me: string;
    tool: string;
    emptyMessages: string;
    thinking: string;
    emptySessions: string;
  };
  qq: {
    desktopOnly: string;
    receive: string;
    title: string;
    pause: string;
    resume: string;
    allow: string;
    allowLabel: string;
    grant: string;
    settings: string;
    retry: string;
    retryLabel: string;
    recent: string;
    open: string;
    refresh: string;
    clear: string;
    list: string;
    status: {
      disabled: string;
      waiting: string;
      listening: string;
      permissionDenied: string;
      permissionRequired: string;
      error: string;
    };
    openNotification: (title: string) => string;
  };
  wechat: {
    desktopOnly: string;
    receive: string;
    pause: string;
    open: string;
    noReminders: string;
    status: {
      disabled: string;
      waiting: string;
      listening: string;
      error: string;
    };
  };
  mail: {
    savePreferencesFailed: string;
    desktopConnect: string;
    desktopRead: string;
    changed: string;
    openLinkFailed: string;
    openFailed: string;
    helpFailed: string;
    reader: string;
    back: string;
    webHint: string;
    openWeb: string;
    body: string;
    loading: string;
    emptyHtml: string;
    emptyText: string;
    notice: string;
    remoteImages: string;
    remoteImagesOn: string;
    remoteImagesOff: string;
    loadRemoteImages: string;
    remoteImagesBlocked: (count: number) => string;
    receive: string;
    pause: string;
    resume: string;
    help: string;
    helpLabel: string;
    open: string;
    openLabel: string;
    refresh: string;
    refreshLabel: string;
    disconnect: string;
    disconnectLabel: string;
    email: string;
    emailPlaceholder: string;
    authorizationCode: string;
    authorizationPlaceholder: string;
    connect: string;
    inbox: string;
    syncing: string;
    empty: string;
    status: {
      disconnected: string;
      connecting: string;
      connected: string;
      paused: string;
      authRequired: string;
      error: string;
    };
    lastSynced: (time: string) => string;
    readMessage: (subject: string, unread: boolean) => string;
  };
  fileShelf: {
    title: string;
    emptyTitle: string;
    emptyHint: string;
    copy: string;
    copied: string;
    open: string;
    reveal: string;
    pin: string;
    unpin: string;
    remove: string;
    clear: string;
    confirmClear: string;
    missing: string;
    unreachable: string;
  };

  translator: {
    label: string;
    title: string;
    subtitle: string;
    settings: string;
    closeLabel: string;
    credentialHint: string;
    secret: string;
    replaceSecret: string;
    enterSecret: string;
    saveSecret: string;
    deleteSecret: string;
    shortcut: string;
    pressShortcut: string;
    shortcutHint: string;
    direction: string;
    auto: string;
    zhEn: string;
    enZh: string;
    chinese: string;
    english: string;
    bilingual: string;
    source: string;
    limit: string;
    placeholder: string;
    paste: string;
    result: string;
    copy: string;
    copied: string;
    clearSource: string;
    loading: string;
    emptyResult: string;
    configureSecret: string;
    configureService: string;
    panelPlaceholder: string;
    enterHint: string;
    translate: string;
    emptyClipboard: string;
    emptySource: string;
    tooLong: string;
    clipboard: (text: string) => string;
  };

  island: {
    appName: string;
    focusing: (taskTitle: string) => string;
    pendingTodos: (count: number) => string;
      solving: (elapsed: string) => string;
    openMusic: string;
    collapse: string;
    collapseIsland: string;
    minimizeToTray: string;
    resetPosition: string;
    resetPositionLabel: string;
    editor: string;
    todoList: string;
    music: string;
    clipboardHistory: string;
    layoutEditor: string;
  };

  agent: {
    running: (provider: string) => string;
    failed: (provider: string) => string;
    stale: (provider: string) => string;
    idleOrDone: string;
    panelTitle: string;
    usage: string;
    fiveHour: string;
    weekly: string;
    remaining: (percent: string) => string;
    resetsAt: (time: string) => string;
    noUsage: string;
    balance: string;
    noBalance: string;
    sessions: string;
    noSessions: string;
    noSessionsHint: string;
    clickHint: string;
    noUsageShort: string;
    updatedAt: string;
    plan: string;
    hooks: string;
    installHooks: string;
    installingHooks: string;
    hooksInstalled: string;
    hooksHint: string;
    hooksFailed: string;
    dshPending: string;
    approvalTitle: string;
    approvalQuestion: string;
    approvalQuestionHint: string;
    approvalAllow: string;
    approvalDeny: string;
    approvalAllowAlways: string;
    approvalTerminal: string;
    approvalSubmitting: string;
    approvalFailed: string;
    phase: {
      running: string;
      completed: string;
      failed: string;
      stale: string;
      idle: string;
    };
  };

  notebook: {
    sectionLabel: string;
    backToToday: string;
    saveToday: string;
    saveTodayMarkdown: string;
    reviewSaved: string;
    tasksTab: string;
    dailyTab: string;
    reviewTab: string;
    openDailyNote: string;
    backToTasks: string;
    notebookCards: string;
    twoColumnTimeline: string;
    openCount: (count: number) => string;
    addTaskFor: (date: string) => string;
    reviewTodos: string;
    addTaskHint: string;
    dailyPlaceholder: string;
    dailyNoteLabel: string;
  };

  archive: {
    noSavedLists: string;
    eyebrow: string;
    noTasks: string;
    summaryDays: (days: number) => string;
    summaryDone: (done: number, total: number) => string;
    summaryTime: (duration: string) => string;
    savedAt: (time: string) => string;
    cardStats: (done: number, total: number, duration: string) => string;
  };

  calendar: {
    title: string;
    today: string;
    previousMonth: string;
    nextMonth: string;
    weekdays: string[];
    monthLabel: (year: number, month: number) => string;
  };

  music: {
    playerLabel: string;
    controlFailed: string;
    noMedia: string;
    unknownArtist: string;
    previous: string;
    previousTrack: string;
    play: string;
    pause: string;
    next: string;
    nextTrack: string;
    shuffle: string;
    repeatOne: string;
    repeatAll: string;
    repeatOff: string;
    seek: string;
    settingsTitle: string;
    settingsHint: string;
    openSettings: string;
    closeSettings: string;
    reorderSource: string;
    removeSource: string;
    noSources: string;
      plugin: {
        title: string;
        install: string;
        retry: string;
        manual: string;
        details: string;
        untested: string;
        disclosure: string;
        unsupported: string;
        openFailed: string;
        closeAndRetry: string;
        restarting: string;
        restart: string;
        openPlugins: string;
        verifying: string;
        copying: string;
        downloading: string;
        confirmRemove: string;
        uninstall: string;
        license: string;
        player: string;
        notice: string;
        keptForeignLoader: string;
        preserved: string;
        states: {
          none: string;
          loaderOnly: string;
          installed: string;
          foreignLoader: string;
          unknown: string;
        };
        success: string;
        removed: string;
        restarted: string;
        manualReady: string;
        needsClose: string;
        userDeclined: string;
        legacyConflict: string;
        network: string;
        hashMismatch: string;
        busy: string;
        io: string;
        blocked: string;
        driveUnavailable: string;
        loaderExists: string;
      };
  };

  todo: {
    done: string;
    undone: string;
    empty: string;
    emptyReview: string;
    complete: string;
    markIncomplete: string;
    /** Screen-reader label pairing an action with the task it targets. */
    actionOnTask: (action: string, taskTitle: string) => string;
    editTitle: string;
    start: string;
    stop: string;
    delete: string;
    deleteTask: (taskTitle: string) => string;
    reorder: string;
    reorderTask: (taskTitle: string) => string;
      pin: string;
      unpin: string;
      timer: (duration: string) => string;
  };

  battery: {
    title: string;
    laptop: string;
    charging: string;
    discharging: string;
    plugged: string;
    unsupported: string;
    wireless: string;
    wirelessEmpty: string;
    loading: string;
  };

  reminders: {
    title: string;
    eventPlaceholder: string;
    date: string;
    time: string;
    repeat: string;
    once: string;
    daily: string;
    add: string;
    empty: string;
    errorTitle: string;
    errorPast: string;
    deleteNamed: (title: string) => string;
    enableNamed: (title: string) => string;
    disableNamed: (title: string) => string;
    enabled: string;
    disabled: string;
    alertTitle: string;
    dismiss: string;
    snooze: string;
    autoHint: string;
    everyDay: string;
    countdown: string;
    nextLabel: string;
    collapsed: (title: string) => string;
  };

  clipboard: {
    title: string;
    favoriteCount: (count: number) => string;
    expandShortcut: string;
    clear: string;
    confirmClear: string;
    clearHistory: string;
    segments: string;
    all: string;
    favorites: string;
    kindText: string;
    kindImage: string;
    kindFile: string;
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    emptyAll: string;
    emptyFavorites: string;
    emptySearch: string;
    copyBack: string;
    copy: string;
    copied: string;
    favorite: string;
    unfavorite: string;
    favoriteItem: string;
    unfavoriteItem: string;
    delete: string;
    confirmDelete: string;
    deleteItem: string;
    notePlaceholder: string;
    noteInputLabel: string;
    saveNote: string;
    cancelEdit: string;
    cancelEditNote: string;
    editNote: (note: string) => string;
    editNoteLabel: string;
    addNote: string;
    addNoteLabel: string;
    noteFallback: string;
  };

  settings: {
    messageReception: string;
    title: string;
    reset: string;

    categories: {
      label: string;
      general: string;
      appearance: string;
      notifications: string;
      integrations: string;
      about: string;
    };

    behavior: {
      title: string;
    };

    project: {
      title: string;
      star: string;
      starHint: string;
      latestRelease: string;
      latestReleaseHint: string;
      openFailed: string;
      update: {
        title: string;
        hint: string;
        versionLabel: (version: string) => string;
        check: string;
        checking: string;
        upToDate: (version: string) => string;
        available: (version: string) => string;
        download: string;
        downloading: (percent: number) => string;
        downloadingUnknown: string;
        installing: string;
        done: string;
        ready: (version: string) => string;
        readyHint: string;
        restart: string;
        later: string;
        updateTodo: string;
        updateNow: string;
        updateDownloading: (percent: number) => string;
        error: string;
        errorDetail: (reason: string) => string;
        unavailable: string;
      };
    };

    language: {
      title: string;
      label: string;
    };

    appearance: {
      font: string;
      fontLabel: string;
      systemFont: string;
      pixelFont: string;
      title: string;
      classic: string;
      liquidGlass: string;
      liquidGlassUnavailable: string;
      glassStrength: string;
    };

    layout: {
      collapsedScale: string;
      expandedScale: string;
      showCollapsedText: string;
      showIdleTodoCount: string;
      title: string;
      opacity: string;
      marginY: string;
      launchAtStartup: string;
      showTitle: string;
      autoTuck: string;
      messagePopup: string;
      messagePopupSeconds: string;
      autoTuckSeconds: string;
    };

    todo: {
    done: string;
    undone: string;
      title: string;
      carryOverIncomplete: string;
      enableReorder: string;
      rotateTodos: string;
      audioBadgeDrag: string;
      rotationSeconds: string;
    };

    agent: {
      title: string;
      install: string;
      installing: string;
      installed: string;
      currentStatus: string;
      clearStatusFor: (provider: string) => string;
      clearing: string;
      clearStatus: string;
      scriptsDir: string;
    };

    clipboard: {
      title: string;
      enabled: string;
      captureImages: string;
      maxItems: string;
      shortcut: string;
      shortcutEnabled: string;
      pressKeys: string;
    };

    colors: {
      title: string;
      taskText: string;
      pulse: string;
      islandBackground: string;
      todoPaper: string;
      pulseBrightness: string;
    };

    presets: {
      title: string;
      saveCurrent: string;
      empty: string;
      nameLabel: string;
      defaultName: (index: number) => string;
      rename: string;
      defaultPreset: string;
      apply: string;
      delete: string;
      deleteNamed: (name: string) => string;
    };

    save: {
      title: string;
      folder: string;
      folderLabel: string;
      folderPlaceholder: string;
      saved: string;
      save: string;
    };
  };
};
