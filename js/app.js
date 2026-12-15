/**
 * NetMap — Main Application Entry Point
 * Bootstraps Konva Map Engine, Devices, Cables, Drawing Tool, Topology Visualizer, Search & Storage
 */

import { stateManager } from './core/state-manager.js';
import { eventBus } from './core/event-bus.js';
import { coordinateSystem } from './map/coordinate-system.js';
import { MapEngine } from './map/map-engine.js';
import { Toolbar } from './ui/toolbar.js';
import { StatusBar } from './ui/status-bar.js';
import { DeviceManager } from './devices/device-manager.js';
import { DevicePalette } from './ui/device-palette.js';
import { PropertiesPanel } from './ui/properties-panel.js';
import { RoomDocumentationPanel } from './ui/room-doc-panel.js';
import { DeviceLayersPanel } from './ui/device-layers-panel.js';
import { CableManager } from './connections/cable-manager.js';
import { CableDrawingTool } from './connections/cable-drawing-tool.js';
import { ConnectionPanel } from './ui/connection-panel.js';
import { ViewportNavigator } from './ui/viewport-navigator.js';
import { SearchEngine } from './search/search-engine.js';
import { SearchUI } from './search/search-ui.js';
import { TopologyModal } from './topology/topology-modal.js';
import { IpVlanModal } from './ui/ip-vlan-modal.js';
import { LayerControls } from './ui/layer-controls.js';
import { ProjectStorage } from './storage/project-storage.js';
import { JsonImporterExporter } from './storage/json-importer-exporter.js';
import { authManager } from './storage/auth-manager.js';
import { ExportModal } from './ui/export-modal.js';
import { ProjectModal } from './ui/project-modal.js';
import { AuthModal } from './ui/auth-modal.js';
import { HistoryManager } from './core/history-manager.js';
import { ContextMenu } from './ui/context-menu.js';
import { CustomDeviceModal } from './ui/custom-device-modal.js';
import { MikrotikQuickInsertModal } from './ui/mikrotik-quick-insert-modal.js';
import { MapScaleModal } from './ui/map-scale-modal.js';
import { Map3DEngine } from './map/map-3d-engine.js';
import { Room3DModal } from './ui/room-3d-modal.js';
import { Object3DModal } from './ui/object-3d-modal.js';
import { Device3DModelModal } from './ui/device-3d-modal.js';
import { PortPickerModal } from './ui/port-picker-modal.js';
import { DeviceDetailModal } from './ui/device-detail-modal.js';
import { BuildStudioPalette } from './ui/build-studio-palette.js';
import { NetworkSimulator } from './simulation/network-simulator.js';
import { TerminalSessionEngine } from './simulation/terminal-session-engine.js';
import { PacketTracerPanel } from './ui/packet-tracer-panel.js';
import { PtDeviceWindow } from './ui/pt-device-window.js';
import { PacketTracerTopologyEngine } from './topology/packet-tracer-canvas.js';
import { JobsheetEngine } from './learning/jobsheet-engine.js';
import { JobsheetPanel } from './ui/jobsheet-panel.js';
import { OnboardingModal } from './ui/onboarding-modal.js';
import { FeatureTour } from './ui/feature-tour.js';
import { WorkspaceController } from './core/workspace-controller.js';
import { showConfirmDialog, showAlertDialog, isAppDialogOpen } from './ui/confirm-modal.js';
import { clamp, isMobileTouchDevice } from './utils/helpers.js';

class NetMapApp {
  constructor() {
    this.mapEngine = null;
    this.toolbar = null;
    this.statusBar = null;
    this.deviceManager = null;
    this.cableManager = null;
    this.cableDrawingTool = null;
    this.devicePalette = null;
    this.propertiesPanel = null;
    this.connectionPanel = null;
    this.viewportNavigator = null;
    this.searchEngine = null;
    this.searchUI = null;
    this.topologyModal = null;
    this.ipVlanModal = null;
    this.layerControls = null;
    this.contextMenu = null;
    this.customDeviceModal = null;
    this.mikrotikQuickInsertModal = null;
    this.mapScaleModal = null;
    this.map3DEngine = null;
    this.room3DModal = null;
    this.object3DModal = null;
    this.device3DModelModal = null;
    this.deviceDetailModal = null;
    this.projectStorage = null;
    this.authManager = authManager;
    this.authModal = null;
    this.exportModal = null;
    this.projectModal = null;
    this.historyManager = null;
    this.buildStudioPalette = null;
    this.networkSimulator = null;
    this.packetTracerPanel = null;
    this.workspaceController = null;
  }

  async init() {
    console.info('[NetMap] Initializing Application (Phase 5 — Storage & Export Engine)...');

    // 1. Render initial Lucide Icons
    this.renderIcons();

    // 2. Initialize Status Bar
    this.statusBar = new StatusBar();

    // 3. Initialize Map Engine & Konva Stage
    try {
      this.mapEngine = new MapEngine('konva-stage-container');
      await this.mapEngine.init();
      console.info('[NetMap] Map Engine initialized successfully.');
    } catch (err) {
      console.error('[NetMap] Failed to initialize Map Engine:', err);
      return;
    }

    // 4. Initialize Toolbar & HUD bindings
    this.toolbar = new Toolbar(this.mapEngine);

    // 5. Initialize Viewport Navigator (Smooth Camera)
    this.viewportNavigator = new ViewportNavigator(
      this.mapEngine.stage,
      this.mapEngine.mapDimensions
    );

    // 6. Initialize Device Manager
    this.deviceManager = new DeviceManager({
      deviceLayer: this.mapEngine.layers.deviceLayer,
      naturalWidth: this.mapEngine.mapDimensions.width,
      naturalHeight: this.mapEngine.mapDimensions.height
    });

    // 7. Initialize Cable Manager
    this.cableManager = new CableManager({
      deviceManager: this.deviceManager,
      connectionLayer: this.mapEngine.layers.connectionLayer,
      interactionLayer: this.mapEngine.layers.interactionLayer,
      naturalWidth: this.mapEngine.mapDimensions.width,
      naturalHeight: this.mapEngine.mapDimensions.height
    });

    // 8. Initialize Project Storage (Multi-User Server/Account + IndexedDB backup)
    this.projectStorage = new ProjectStorage({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      authManager: this.authManager
    });

    // 9. Initialize Cable Drawing Tool
    this.cableDrawingTool = new CableDrawingTool({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      stage: this.mapEngine.stage,
      interactionLayer: this.mapEngine.layers.interactionLayer,
      naturalWidth: this.mapEngine.mapDimensions.width,
      naturalHeight: this.mapEngine.mapDimensions.height
    });

    // 10. Initialize UI Panels (Left Palette & Right Properties)
    const paletteContainer = document.getElementById('device-palette-container');
    if (paletteContainer) {
      this.devicePalette = new DevicePalette(paletteContainer);
    }

    const propertiesContainer = document.getElementById('properties-panel-container');
    if (propertiesContainer) {
      this.propertiesPanel = new PropertiesPanel(propertiesContainer, this.deviceManager, {
        getMap3DEngine: () => this.map3DEngine,
        getPacketTracerCanvas: () => this.packetTracerCanvas
      });
      this.connectionPanel = new ConnectionPanel(propertiesContainer, this.cableManager, this.deviceManager);
      this.roomDocPanel = new RoomDocumentationPanel({
        container: propertiesContainer,
        deviceManager: this.deviceManager,
        cableManager: this.cableManager,
        getMap3DEngine: () => this.map3DEngine,
        getRoom3DModal: () => this.room3DModal,
        getProjectStorage: () => this.projectStorage
      });
    }

    const layersPanelContainer = document.getElementById('device-layers-panel-container');
    if (layersPanelContainer) {
      this.deviceLayersPanel = new DeviceLayersPanel({
        container: layersPanelContainer,
        deviceManager: this.deviceManager,
        viewportNavigator: this.viewportNavigator,
        getMap3DEngine: () => this.map3DEngine
      });
    }

    // 11. Initialize Search Engine & Search UI
    this.searchEngine = new SearchEngine(this.deviceManager, this.cableManager);
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) {
      this.searchUI = new SearchUI({
        inputElement: searchInput,
        searchEngine: this.searchEngine,
        viewportNavigator: this.viewportNavigator,
        deviceManager: this.deviceManager
      });
    }

    // 12. Initialize Modals (Topology, IP/VLAN, Export, Project)
    this.topologyModal = new TopologyModal({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      viewportNavigator: this.viewportNavigator
    });

    this.ipVlanModal = new IpVlanModal({
      deviceManager: this.deviceManager,
      viewportNavigator: this.viewportNavigator
    });

    this.exportModal = new ExportModal({
      projectStorage: this.projectStorage,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      stage: this.mapEngine.stage,
      interactionLayer: this.mapEngine.layers.interactionLayer,
      getMap3DEngine: () => this.map3DEngine
    });

    this.projectModal = new ProjectModal({
      projectStorage: this.projectStorage,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });

    // 13. Initialize Layer Controls & Sub-Filters
    this.layerControls = new LayerControls({
      mapLayers: this.mapEngine.layers,
      mapEngine: this.mapEngine,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });

    // 13b. Setup Selection Focus Mode (Dim map background on object click)
    this.mapEngine.setupSelectionFocusListeners(this.deviceManager, this.cableManager);

    // 14. Initialize History Manager (Undo / Redo with Ctrl+Z / Ctrl+Y)
    this.historyManager = new HistoryManager({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });

    // 14b. Initialize Floating Context Menu (Right-Click Shortcuts & Direct Deletion)
    this.contextMenu = new ContextMenu({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      viewportNavigator: this.viewportNavigator,
      mapEngine: this.mapEngine,
      stage: this.mapEngine.stage
    });

    // 14c. Initialize Custom Device Modal
    this.customDeviceModal = new CustomDeviceModal({
      deviceManager: this.deviceManager,
      devicePalette: this.devicePalette,
      mapEngine: this.mapEngine
    });

    // 14c-2. Initialize MikroTik Quick & Batch Insert Modal
    this.mikrotikQuickInsertModal = new MikrotikQuickInsertModal({
      deviceManager: this.deviceManager,
      mapEngine: this.mapEngine
    });

    // 14d. Initialize Map Scale Calibration Modal
    this.mapScaleModal = new MapScaleModal({
      cableManager: this.cableManager,
      naturalWidth: this.mapEngine.naturalWidth,
      naturalHeight: this.mapEngine.naturalHeight
    });

    // 14e. Initialize 3D Map Engine (Three.js, lazy WebGL on first 3D switch) & 3D Room Modal
    const map3dContainer = document.getElementById('map-3d-container');
    this.map3DEngine = new Map3DEngine({
      container: map3dContainer,
      mapEngine: this.mapEngine,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });
    this.layerControls?.setMap3DEngine?.(this.map3DEngine);
    this.room3DModal = new Room3DModal({
      deviceManager: this.deviceManager,
      map3DEngine: this.map3DEngine
    });
    this.object3DModal = new Object3DModal({
      deviceManager: this.deviceManager,
      map3DEngine: this.map3DEngine
    });
    this.device3DModelModal = new Device3DModelModal({
      deviceManager: this.deviceManager,
      map3DEngine: this.map3DEngine
    });
    this.portPickerModal = new PortPickerModal({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });
    this.deviceDetailModal = new DeviceDetailModal({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      viewportNavigator: this.viewportNavigator
    });
    this.authModal = new AuthModal({
      authManager: this.authManager,
      projectStorage: this.projectStorage,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      historyManager: this.historyManager,
      onSeedSample: () => this.seedSampleTopology()
    });

    // 14f. Initialize Dual-Workspace Mode (Studio Bangunan 3D vs Lab Engineering Jaringan) & Packet Tracer
    const buildStudioContainer = document.getElementById('build-studio-palette-container');
    if (buildStudioContainer) {
      this.buildStudioPalette = new BuildStudioPalette({
        container: buildStudioContainer,
        map3DEngine: this.map3DEngine,
        room3DModal: this.room3DModal,
        object3DModal: this.object3DModal
      });
    }
    this.networkSimulator = new NetworkSimulator({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      map3DEngine: this.map3DEngine
    });
    this.terminalEngine = new TerminalSessionEngine({
      simulator: this.networkSimulator,
      deviceManager: this.deviceManager,
      getJobsheetEngine: () => this.jobsheetEngine
    });
    this.ptDeviceWindow = new PtDeviceWindow({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      simulator: this.networkSimulator,
      terminalEngine: this.terminalEngine,
      getDevice3DModelModal: () => this.device3DModelModal,
      getJobsheetEngine: () => this.jobsheetEngine
    });
    const topoContainer = document.getElementById('topology-workspace-container');
    this.packetTracerCanvas = new PacketTracerTopologyEngine({
      container: topoContainer,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      simulator: this.networkSimulator,
      ptDeviceWindow: this.ptDeviceWindow,
      devicePalette: this.devicePalette,
      getJobsheetEngine: () => this.jobsheetEngine
    });
    this.toolbar?.setPacketTracerCanvas?.(this.packetTracerCanvas);
    this.setup3DControls();
    this.packetTracerPanel = new PacketTracerPanel({
      simulator: this.networkSimulator,
      deviceManager: this.deviceManager,
      map3DEngine: this.map3DEngine
    });
    this.workspaceController = new WorkspaceController({
      map3DEngine: this.map3DEngine,
      buildStudioPalette: this.buildStudioPalette,
      packetTracerPanel: this.packetTracerPanel,
      ptDeviceWindow: this.ptDeviceWindow,
      packetTracerCanvas: this.packetTracerCanvas,
      deviceManager: this.deviceManager,
      cableManager: this.cableManager
    });
    this.workspaceController.init();

    eventBus.on('modal:open-device-3d-model', ({ deviceId } = {}) => {
      if (deviceId) this.device3DModelModal?.show?.(deviceId);
    });

    // 14g. Initialize Guided SMK Jobsheet Auto-Grader, 5-Level Basic Syllabus, Quick-Start & Feature Tour
    this.jobsheetEngine = new JobsheetEngine({
      deviceManager: this.deviceManager,
      cableManager: this.cableManager,
      projectStorage: this.projectStorage,
      getMap3DEngine: () => this.map3DEngine,
      getSimulator: () => this.networkSimulator,
      getPacketTracerCanvas: () => this.packetTracerCanvas
    });
    this.jobsheetPanel = new JobsheetPanel({
      jobsheetEngine: this.jobsheetEngine,
      projectStorage: this.projectStorage,
      getMap3DEngine: () => this.map3DEngine,
      getWorkspaceController: () => this.workspaceController
    });
    this.onboardingModal = new OnboardingModal({
      getJobsheetPanel: () => this.jobsheetPanel,
      getWorkspaceController: () => this.workspaceController,
      getAuthModal: () => this.authModal,
      getMap3DEngine: () => this.map3DEngine
    });
    this.featureTour = new FeatureTour({
      authManager: this.authManager,
      getAuthModal: () => this.authModal
    });
    this.setupPhase9Controls();

    // Global reference for modal coordination
    window.__netmapApp = this;

    // 15. Bind Modal & Action Trigger Buttons
    document.getElementById('btn-navbar-auth')?.addEventListener('click', () => {
      this.authModal?.show('login');
    });
    eventBus.on('auth:changed', () => this.updateAuthNavbarUI());
    eventBus.on('auth:workspace-mode-changed', () => this.updateAuthNavbarUI());
    eventBus.on('workspace:remote-updated', async ({ updatedBy }) => {
      if (this.authManager.getWorkspaceMode() === 'main' && !this.projectStorage.hasPendingSave) {
        await this.projectStorage.loadActiveWorkspaceProject();
        this.historyManager?.initBaseline?.();
        this.updateAuthNavbarUI();
        console.info(`[NetMap] Server Utama diperbarui oleh @${updatedBy || 'teknisi'}.`);
      }
    });
    document.getElementById('btn-open-topology')?.addEventListener('click', () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      this.topologyModal.show();
    });

    document.getElementById('btn-open-ip-vlan')?.addEventListener('click', () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      this.ipVlanModal.show();
    });

    document.getElementById('btn-open-export')?.addEventListener('click', () => {
      this.exportModal.show();
    });

    document.getElementById('btn-open-project')?.addEventListener('click', () => {
      this.projectModal.show();
    });

    document.getElementById('btn-undo')?.addEventListener('click', () => {
      this.historyManager.undo();
    });

    document.getElementById('btn-redo')?.addEventListener('click', () => {
      this.historyManager.redo();
    });

    this.setupQuickSaveAndNewCanvasControls();

    // 16. Setup Canvas Drag & Drop and Placement Handlers
    this.setupCanvasPlacementHandlers();

    // 17. Setup Device & Cable Counters
    this.setupDataCounters();

    // 18. Setup Keyboard Shortcuts
    this.setupKeyboardShortcuts();

    // 19. Restore from IndexedDB or seed initial campus data
    await this.loadOrSeedProject();
    this.projectStorage?.syncSessionModeFromAuth?.();
    this.workspaceController?.syncSessionGuardBanner?.();
    if (stateManager.getViewMode() === 'topology') {
      this.packetTracerCanvas?.activate?.();
    }

    // 20. Final icon rendering, toolbar overflow guard, PWA & Mobile Landscape/Fullscreen UX
    this.renderIcons();
    this.setupToolbarResponsiveFit();
    this.setupPwaSupport();
    this.setupMobileExperience();

    // Land directly on the active workspace (Simulasi Jaringan + Mode Topologi) without auto-opening Welcome modal
    console.info('[NetMap] Phase 9 Application ready. Complete NetMap MVP operational.');
  }

  /**
   * Bind Phase 9 controls: Master/Sandbox Guard Banner, Jobsheet triggers, Quick-Start & Shortcuts.
   */
  setupPhase9Controls() {
    const openBasicSyllabus = () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      this.jobsheetPanel?.show('basic');
    };
    const openJobsheet = () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      this.jobsheetPanel?.show('catalog');
    };
    const openForkDialog = () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      this.jobsheetPanel?.openSandboxForkDialog?.();
    };

    document.getElementById('btn-open-basic-syllabus')?.addEventListener('click', openBasicSyllabus);
    document.getElementById('btn-open-feature-tour')?.addEventListener('click', () => {
      this.featureTour?.start?.({ force: true });
    });
    document.getElementById('btn-3d-jobsheet')?.addEventListener('click', openJobsheet);
    document.getElementById('btn-open-jobsheet')?.addEventListener('click', openJobsheet);
    document.getElementById('btn-banner-open-jobsheet')?.addEventListener('click', openJobsheet);
    document.getElementById('btn-banner-fork-sandbox')?.addEventListener('click', openForkDialog);
    document.getElementById('btn-banner-reset-sandbox')?.addEventListener('click', () => {
      this.projectStorage?.resetPracticeSandbox?.();
    });
    document.getElementById('btn-banner-return-master')?.addEventListener('click', () => {
      this.projectStorage?.returnToMasterProject?.();
    });

    document.getElementById('btn-open-welcome')?.addEventListener('click', () => {
      this.onboardingModal?.showWelcome?.();
    });
    document.getElementById('btn-open-shortcuts')?.addEventListener('click', () => {
      this.onboardingModal?.showShortcuts?.();
    });

    // Quick-toggle triggers & 4-tier quality selector + Ultra Day/Night inside 'Tampilan 3D' popover
    const QUALITY_TIERS = ['lite', 'standard', 'high', 'ultra'];
    const QUALITY_LABELS = {
      lite: 'Hemat HP',
      standard: 'Standar',
      high: 'Tinggi',
      ultra: 'Ultra Tinggi'
    };
    const QUALITY_SHORT_LABELS = {
      lite: 'Hemat',
      standard: 'Standar',
      high: 'Tinggi',
      ultra: 'Ultra'
    };
    const QUALITY_DESC_FALLBACK = {
      lite: 'Hemat GPU & baterai: tanpa bayangan, DPR 1.0x, tekstur ringan',
      standard: 'Seimbang: bayangan 1024px, DPR 1.5x, tekstur 4x',
      high: 'Shadow halus 2048px, ACES Tone Mapping, Refleksi PBR, Tekstur 8x',
      ultra: 'Rata Kanan: Shadow 4096px, Tekstur PBR Detail, Perbukitan, Awan, Matahari & Mode Malam'
    };
    const applyBadgeToneClass = (el, q, isNight) => {
      if (!el) return;
      el.classList.remove('is-lite', 'is-standard', 'is-high', 'is-ultra', 'is-ultra-night');
      el.classList.add(q === 'ultra' && isNight ? 'is-ultra-night' : `is-${q}`);
    };
    const syncQuickQualityUi = (overrideQuality = null, overrideTime = null) => {
      const q = overrideQuality || this.map3DEngine?.getGraphicsQuality?.() || 'standard';
      const timeOfDay = overrideTime || this.map3DEngine?.getUltraTimeOfDay?.() || 'day';
      const isUltra = q === 'ultra';
      const isNightActive = isUltra && timeOfDay === 'night';

      const label = QUALITY_LABELS[q] || 'Standar';
      const shortLabel = QUALITY_SHORT_LABELS[q] || 'Standar';
      const fullModeBadgeText = isNightActive ? `${shortLabel} · Malam` : shortLabel;

      const quickBtn = document.getElementById('btn-3d-quality-quick');
      const quickLbl = quickBtn?.querySelector?.('span');
      if (quickLbl) quickLbl.textContent = isNightActive ? 'Kualitas: Ultra (Malam)' : `Kualitas: ${label}`;
      if (quickBtn) {
        quickBtn.classList.toggle('active', q === 'high' || q === 'ultra');
      }

      // Live active quality badge on the 'Tampilan 3D' toolbar button
      const toolbarBadge = document.getElementById('hud-3d-active-quality-badge');
      if (toolbarBadge) {
        toolbarBadge.textContent = fullModeBadgeText;
        applyBadgeToneClass(toolbarBadge, q, isNightActive);
      }

      // Active quality indicator pill right above the 4 preset buttons
      const activePill = document.getElementById('hud-3d-quality-active-pill');
      if (activePill) {
        activePill.textContent = `Aktif: ${fullModeBadgeText}`;
        applyBadgeToneClass(activePill, q, isNightActive);
      }

      // Highlight the exact active preset button (use getAttribute to avoid dataset hyphen-digit bug!)
      document.querySelectorAll('#hud-3d-quality-pills [data-quality-3d]').forEach((pill) => {
        const pillTier = pill.getAttribute('data-quality-3d');
        const isSel = pillTier === q;
        pill.classList.toggle('active', isSel);
        pill.classList.toggle('is-night-active', isSel && isNightActive);
        pill.setAttribute('aria-checked', String(isSel));
      });

      const descEl = document.getElementById('hud-3d-quality-desc');
      if (descEl) {
        const profileDesc = this.map3DEngine?.getGraphicsQualityProfile?.(q)?.desc || QUALITY_DESC_FALLBACK[q] || '';
        descEl.textContent = profileDesc;
      }

      // Live WebGL GPU hardware readout + Windows Hybrid Graphics (iGPU vs RTX) hint
      const gpuBox = document.getElementById('hud-3d-gpu-status');
      const gpuNameEl = document.getElementById('hud-3d-gpu-name');
      const gpuTierEl = document.getElementById('hud-3d-gpu-tier');
      const gpuTipEl = document.getElementById('hud-3d-gpu-tip');
      const gpuInfo = this.map3DEngine?.getActiveGpuRendererInfo?.();
      if (gpuBox && gpuInfo?.rawRenderer) {
        gpuBox.hidden = false;
        if (gpuNameEl) gpuNameEl.textContent = `GPU: ${gpuInfo.displayName}`;
        if (gpuTierEl) {
          gpuTierEl.textContent = gpuInfo.isDedicatedGpu ? 'Diskrit' : (gpuInfo.isIntegratedGpu ? 'iGPU' : 'Aktif');
          gpuTierEl.classList.toggle('is-dgpu', Boolean(gpuInfo.isDedicatedGpu));
          gpuTierEl.classList.toggle('is-igpu', Boolean(gpuInfo.isIntegratedGpu));
        }
        if (gpuTipEl) {
          const isMobile = isMobileTouchDevice();
          gpuTipEl.hidden = !(gpuInfo.isIntegratedGpu && !isMobile);
        }
      }

      // Ultra-only Day / Night selector state
      const timeSection = document.getElementById('hud-3d-ultra-time-section');
      const timeTag = document.getElementById('hud-3d-ultra-time-tag');
      const timeHint = document.getElementById('hud-3d-ultra-time-hint');
      if (timeSection) timeSection.classList.toggle('is-locked', !isUltra);
      if (timeTag) {
        timeTag.textContent = isUltra ? (isNightActive ? 'Aktif: Malam' : 'Aktif: Siang') : 'Khusus Ultra';
        timeTag.classList.toggle('is-unlocked', isUltra);
        timeTag.classList.toggle('is-night', isNightActive);
      }
      document.querySelectorAll('#hud-3d-ultra-time-pills [data-ultra-time]').forEach((btn) => {
        const mode = btn.getAttribute('data-ultra-time');
        const isActiveTime = isUltra ? (mode === timeOfDay) : (mode === 'day');
        btn.disabled = !isUltra;
        btn.classList.toggle('active', isActiveTime && isUltra);
        btn.setAttribute('aria-checked', String(isActiveTime && isUltra));
      });
      if (timeHint) {
        timeHint.textContent = !isUltra
          ? 'Aktifkan preset Ultra untuk membuka Mode Malam.'
          : (isNightActive
            ? 'Malam Ultra: Langit berbintang, cahaya bulan, lampu kampus & jendela menyala.'
            : 'Siang Ultra: Matahari cerah, awan bergerak & lanskap perbukitan sekitar.');
      }

      const badge3d = document.getElementById('badge-menu-3d-quality');
      if (badge3d) badge3d.textContent = isNightActive ? 'Ultra · Malam' : label;
    };
    this._sync3dQualityUi = syncQuickQualityUi;
    syncQuickQualityUi();

    document.getElementById('btn-3d-building-labels-quick')?.addEventListener('click', (e) => {
      if (!this.map3DEngine) return;
      const next = !Boolean(this.map3DEngine.showBuildingSignboards);
      this.map3DEngine.setShowBuildingSignboards(next);
      e.currentTarget?.classList?.toggle('active', next);
    });
    document.getElementById('btn-3d-quality-quick')?.addEventListener('click', () => {
      if (!this.map3DEngine) return;
      const cur = this.map3DEngine.getGraphicsQuality?.() || 'standard';
      const next = QUALITY_TIERS[(QUALITY_TIERS.indexOf(cur) + 1) % QUALITY_TIERS.length];
      this.map3DEngine.setGraphicsQuality?.(next);
      syncQuickQualityUi(next);
    });
    document.querySelectorAll('#hud-3d-quality-pills [data-quality-3d]').forEach((pill) => {
      pill.addEventListener('click', () => {
        if (!this.map3DEngine) return;
        const targetQ = pill.getAttribute('data-quality-3d') || 'standard';
        this.map3DEngine.setGraphicsQuality?.(targetQ);
        syncQuickQualityUi(targetQ);
      });
    });
    document.querySelectorAll('#hud-3d-ultra-time-pills [data-ultra-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.map3DEngine) return;
        if (this.map3DEngine.getGraphicsQuality?.() !== 'ultra') return;
        const targetTime = btn.getAttribute('data-ultra-time') === 'night' ? 'night' : 'day';
        this.map3DEngine.setUltraTimeOfDay?.(targetTime);
        syncQuickQualityUi('ultra', targetTime);
      });
    });
    document.getElementById('btn-3d-pop-display')?.addEventListener('click', () => {
      syncQuickQualityUi();
    });
    eventBus.on('map3d:quality-changed', (payload) => syncQuickQualityUi(payload?.quality));
    eventBus.on('map3d:time-of-day-changed', (payload) => syncQuickQualityUi(payload?.quality, payload?.timeOfDay));

    eventBus.on('ui:open-sandbox-fork', openForkDialog);
    eventBus.on('auth:changed', () => {
      this.projectStorage?.syncSessionModeFromAuth?.();
      this.workspaceController?.syncSessionGuardBanner?.();
    });
    eventBus.on('auth:workspace-mode-changed', () => {
      this.projectStorage?.syncSessionModeFromAuth?.();
      this.workspaceController?.syncSessionGuardBanner?.();
    });
  }

  setupToolbarResponsiveFit() {
    const toolbar = document.getElementById('app-toolbar');
    if (!toolbar) return;

    this._lastToolbarWidth = 0;
    const runSync = () => this.syncToolbarLayoutFit();

    window.addEventListener('resize', runSync);
    eventBus.on('workspace:changed', () => requestAnimationFrame(runSync));
    eventBus.on('auth:changed', () => requestAnimationFrame(runSync));
    if (typeof ResizeObserver !== 'undefined') {
      this._toolbarResizeObserver = new ResizeObserver(() => {
        const w = toolbar.clientWidth;
        if (w !== this._lastToolbarWidth) {
          this._lastToolbarWidth = w;
          runSync();
        }
      });
      this._toolbarResizeObserver.observe(toolbar);
    }
    if (document.fonts?.ready) {
      document.fonts.ready.then(runSync).catch(() => { });
    }
    requestAnimationFrame(runSync);
  }

  syncToolbarLayoutFit() {
    const toolbar = document.getElementById('app-toolbar');
    if (!toolbar) return;

    const isCoarsePointer = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    const isMobileViewport = typeof window !== 'undefined' && (window.innerWidth || 0) <= 1024;
    const isMobileHorizontalScroll =
      Boolean(document.body?.classList?.contains('is-mobile-touch')) ||
      isCoarsePointer ||
      isMobileViewport;

    const compactStages = [
      'tb-compact-brand',
      'tb-compact-zoom',
      'tb-compact-modes',
      'tb-compact-view',
      'tb-compact-extras',
      'tb-compact-auth'
    ];
    const allStages = [...compactStages, 'tb-wrap'];
    toolbar.classList.remove(...allStages);

    const available = toolbar.clientWidth;
    if (!available) return;

    const stagesToApply = isMobileHorizontalScroll ? compactStages : allStages;

    const rightEdgeBtn =
      document.getElementById('btn-toggle-fullscreen') ||
      document.getElementById('btn-navbar-settings');
    const isOverflowing = () => {
      if (toolbar.scrollWidth > available + 1) return true;
      if (rightEdgeBtn && rightEdgeBtn.getBoundingClientRect().right > available - 2) return true;
      return false;
    };

    for (const cls of stagesToApply) {
      if (!isOverflowing()) break;
      toolbar.classList.add(cls);
    }
  }

  renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  updateAuthNavbarUI() {
    const btn = document.getElementById('btn-navbar-auth');
    const labelEl = document.getElementById('navbar-auth-label');
    const badgeEl = document.getElementById('navbar-auth-ws-badge');
    const isAuth = this.authManager.isAuthenticated();
    const user = this.authManager.getCurrentUser();
    const wsMode = this.authManager.getWorkspaceMode();
    const isPublic = !isAuth && this.authManager.isPublicPreviewActive?.();

    btn?.classList.toggle('is-authenticated', isAuth);
    if (labelEl) {
      labelEl.textContent = isAuth
        ? (user?.displayName || user?.username || 'Teknisi')
        : (isPublic ? 'Lihat Publik' : 'Mode Tamu');
    }
    const mobAuthLabel = document.getElementById('mob-auth-label');
    if (mobAuthLabel) {
      mobAuthLabel.textContent = isAuth
        ? (user?.username || 'Teknisi')
        : (isPublic ? 'Publik' : 'Masuk');
    }
    document.getElementById('btn-mob-auth')?.classList.toggle('active', isAuth);
    if (badgeEl) {
      badgeEl.textContent = isAuth
        ? (wsMode === 'personal'
          ? 'Akun Saya'
          : (this.authManager.isMainWorkspaceUnlocked?.() ? 'Server Utama' : 'Terkunci'))
        : (isPublic ? 'Read-Only' : 'Masuk');
    }
    const newCanvasNavBtn = document.getElementById('btn-navbar-new-canvas');
    if (newCanvasNavBtn) {
      newCanvasNavBtn.style.display = (!isAuth || stateManager.isStudentSandbox?.()) ? 'inline-flex' : 'none';
    }
    const tourMenuBtn = document.getElementById('btn-open-feature-tour');
    if (tourMenuBtn) {
      tourMenuBtn.style.display = isAuth ? 'flex' : 'none';
    }
    const status = !isAuth
      ? (isPublic ? 'public-readonly' : (this.projectStorage?.hasSavedGuestCanvas?.() ? 'guest-saved' : 'guest'))
      : (!this.authManager.canWriteActiveWorkspace?.()
        ? 'readonly-main'
        : (this.projectStorage.hasPendingSave ? 'saving' : 'saved'));
    this.projectStorage?.updateStatusIndicator(status);
    this.syncToolbarLayoutFit();
  }

  /**
   * Bind Quick Save (auto export .JSON) & New Blank Canvas actions in top bar & Pengaturan.
   */
  setupQuickSaveAndNewCanvasControls() {
    document.getElementById('btn-navbar-save-json')?.addEventListener('click', () => {
      this.handleQuickSaveAndExportJson();
    });
    document.getElementById('btn-settings-save-json')?.addEventListener('click', () => {
      this.handleQuickSaveAndExportJson();
    });
    document.getElementById('btn-navbar-new-canvas')?.addEventListener('click', () => {
      this.handleCreateNewBlankCanvas();
    });
    document.getElementById('btn-settings-new-canvas')?.addEventListener('click', () => {
      this.toolbar?.closeNavbarDropdowns?.();
      this.handleCreateNewBlankCanvas();
    });

    const importBtn = document.getElementById('btn-settings-import-json');
    const importInput = document.getElementById('input-settings-import-json');
    importBtn?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const res = await JsonImporterExporter.importJson(file);
      importInput.value = '';
      if (!res.isValid || !res.project) {
        await showAlertDialog({
          title: 'File JSON Tidak Valid',
          message: (res.errors || []).join('\n') || 'Format berkas proyek tidak dikenali.',
          tone: 'danger'
        });
        return;
      }
      this.projectStorage.deserializeProject(res.project);
      if (!this.authManager.isAuthenticated() && !this.authManager.isPublicPreviewActive?.()) {
        this.projectStorage.saveGuestCanvasToLocal();
      } else if (this.authManager.canWriteActiveWorkspace?.() || stateManager.isStudentSandbox?.()) {
        await this.projectStorage.saveCurrentProject();
      }
      this.historyManager?.initBaseline?.();
      this.toolbar?.closeNavbarDropdowns?.();
    });
  }

  async handleQuickSaveAndExportJson() {
    await this.projectStorage.saveAndExportJson();
    const labelIds = [
      ['label-navbar-save-json', 'Simpan (.JSON)', 'Tersimpan (.JSON)!'],
      ['label-settings-save-json', 'Simpan Proyek (.JSON)', 'Tersimpan & Diunduh!']
    ];
    labelIds.forEach(([id, defaultText, okText]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = okText;
      clearTimeout(el._saveFlashTimer);
      el._saveFlashTimer = setTimeout(() => {
        el.textContent = defaultText;
      }, 1600);
    });
  }

  async handleCreateNewBlankCanvas() {
    const isAuth = this.authManager.isAuthenticated();
    const isSandbox = Boolean(stateManager.isStudentSandbox?.());
    if (isAuth && !isSandbox && !this.authManager.canWriteActiveWorkspace?.()) {
      await showAlertDialog({
        title: 'Server Utama Terkunci',
        message: 'Server Utama sedang terkunci (Read-Only). Gunakan Sandbox Praktik atau buka kunci password server.',
        tone: 'info'
      });
      return;
    }

    const hasContent =
      (this.deviceManager?.getAllDevices?.()?.length || 0) > 0 ||
      (this.cableManager?.getAllConnections?.()?.length || 0) > 0 ||
      (stateManager.getRooms3d?.()?.length || 0) > 0 ||
      (stateManager.getObjects3d?.()?.length || 0) > 0 ||
      (stateManager.getRoads3d?.()?.length || 0) > 0;

    if (hasContent) {
      const ok = await showConfirmDialog({
        title: 'Buat Kanvas Baru?',
        message: 'Seluruh objek di kanvas saat ini akan dihapus.',
        tip: 'Klik Simpan (.JSON) terlebih dahulu bila ingin menyimpan cadangan file.',
        confirmText: 'Buat Kanvas Baru',
        danger: true
      });
      if (!ok) return;
    }

    if (!isAuth) {
      if (this.authManager.isPublicPreviewActive?.()) {
        this.authManager.setPublicPreviewMode(false);
      }
      this.projectStorage.createNewGuestBlankCanvas('SmartSchool NetMap');
    } else {
      this.projectStorage.clearCanvasToEmpty('SmartSchool NetMap');
      await this.projectStorage.saveCurrentProject();
    }
    this.historyManager?.initBaseline?.();
    this.updateAuthNavbarUI();
  }

  /**
   * Check active session:
   * - Guest (not logged in): muat rancangan terakhir dari localStorage browser (sampai user klik Kanvas Baru)
   * - Logged in: muat workspace aktif (Server Utama atau Akun Pribadi)
   */
  async loadOrSeedProject() {
    this._restoredGuestCanvas = false;
    try {
      await this.authManager.initSession();
      this.updateAuthNavbarUI();

      if (!this.authManager.isAuthenticated()) {
        const guestRes = this.projectStorage.loadGuestCanvasFromLocal();
        if (guestRes.loaded) {
          const p = guestRes.projectData || {};
          this._restoredGuestCanvas =
            (p.devices?.length || 0) > 0 ||
            (p.rooms3d?.length || 0) > 0 ||
            (p.objects3d?.length || 0) > 0 ||
            (p.roads3d?.length || 0) > 0;
          console.info('[NetMap] Mode Tamu: data kanvas dipulihkan dari localStorage browser.');
        } else {
          console.info('[NetMap] Mode Tamu aktif: kanvas dimulai kosong.');
          this.projectStorage.clearCanvasToEmpty('SmartSchool NetMap');
        }
      } else {
        const res = await this.projectStorage.loadActiveWorkspaceProject();
        if (res.loaded) {
          console.info(`[NetMap] Workspace "${res.workspaceKey}" berhasil dimuat.`);
        } else {
          console.info(`[NetMap] Workspace "${res.workspaceKey || 'main'}" masih kosong siap dikerjakan.`);
        }
      }
    } catch (err) {
      console.warn('[NetMap] Gagal memuat session/workspace awal, mulai kanvas kosong:', err);
      this.projectStorage.clearCanvasToEmpty('SmartSchool NetMap');
    }

    this.updateAuthNavbarUI();
    // Initialize baseline snapshot for undo / redo history stack
    this.historyManager?.initBaseline();
  }

  /**
   * Setup HTML5 Drag-and-Drop and Click-to-Place on Canvas Viewport
   */
  setupCanvasPlacementHandlers() {
    const viewport = document.getElementById('map-viewport');
    if (!viewport) return;

    // Handle HTML5 Drag Over
    viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });

    // Handle HTML5 Drop
    viewport.addEventListener('drop', (e) => {
      e.preventDefault();
      const rawData = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
      if (!rawData) return;

      try {
        const itemData = JSON.parse(rawData);
        const rect = viewport.getBoundingClientRect();
        const screenPointer = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top
        };

        const stage = this.mapEngine.stage;
        const norm = coordinateSystem.screenToNormalized(screenPointer, stage, true);

        // Strip template internal IDs so it generates a fresh device instance ID
        const deviceData = { ...itemData, position: { x: norm.x, y: norm.y } };
        delete deviceData.templateId;
        delete deviceData.isCustom;
        delete deviceData.id;

        const newDevice = this.deviceManager.addDevice(deviceData);

        // Automatically select the placed device
        this.deviceManager.selectDevice(newDevice.id);
      } catch (err) {
        console.error('[NetMap] Failed to handle drop on canvas:', err);
      }
    });

    // Handle Click-to-Place in Add Device mode (supports both 2D stage and 3D floor/building placement)
    eventBus.on('canvas:place-device', ({ normalizedX, normalizedY, customDeviceData, elevationMeters }) => {
      const currentMode = stateManager.getMode();
      if (currentMode === 'add-device') {
        const customTmpl = customDeviceData || this.devicePalette?.activeCustomTemplateToPlace;
        let deviceData;

        if (customTmpl) {
          deviceData = {
            ...customTmpl,
            position: { x: normalizedX, y: normalizedY }
          };
          delete deviceData.templateId;
          delete deviceData.isCustom;
          delete deviceData.id;
        } else {
          const typeToPlace = this.devicePalette?.activeTypeToPlace || 'router';
          deviceData = {
            type: typeToPlace,
            position: { x: normalizedX, y: normalizedY }
          };
        }

        if (typeof elevationMeters === 'number' && Number.isFinite(elevationMeters)) {
          deviceData.spatial3d = { ...(deviceData.spatial3d || {}), elevationMeters };
        }

        const newDevice = this.deviceManager.addDevice(deviceData);
        this.deviceManager.selectDevice(newDevice.id);
        if (!this.devicePalette?.multiPlaceMode) {
          stateManager.setMode('select');
        }
      }
    });

    // Handle Deselect on Empty Canvas Click
    eventBus.on('canvas:clicked-empty', () => {
      this.deviceManager.deselectDevice();
      this.cableManager.deselectConnection();
    });

    // Handle 2D Box/Marquee Selection
    eventBus.on('canvas:marquee-select', ({ minNormX, maxNormX, minNormY, maxNormY, additive }) => {
      const matchedIds = [];
      this.deviceManager.getAllDevices().forEach((dev) => {
        if (dev.layerVisible === false) return;
        const px = dev.position?.x ?? 0;
        const py = dev.position?.y ?? 0;
        if (px >= minNormX && px <= maxNormX && py >= minNormY && py <= maxNormY) {
          matchedIds.push(dev.id);
        }
      });

      if (matchedIds.length > 0) {
        this.cableManager.deselectConnection();
        this.deviceManager.selectMultipleDevices(matchedIds, { additive });
      } else if (!additive) {
        this.deviceManager.deselectDevice();
        this.cableManager.deselectConnection();
      }
    });
  }

  setup3DControls() {
    const btnTopology = document.getElementById('btn-view-topology');
    const btn2d = document.getElementById('btn-view-2d');
    const btn3d = document.getElementById('btn-view-3d');
    const topoContainer = document.getElementById('topology-workspace-container');
    const konvaContainer = document.getElementById('konva-stage-container');
    const map3dContainer = document.getElementById('map-3d-container');
    const hud3d = document.getElementById('hud-3d-controls');
    const hud3dHints = document.getElementById('hud-3d-hints');
    const hud2dZoom = document.querySelector('.map-hud-controls');
    const hudCompass = document.getElementById('hud-compass');

    let didInitial2dFit = false;
    const applyViewMode = (mode) => {
      const isTopology = mode === 'topology';
      const is3d = mode === '3d';
      const is2d = !is3d && !isTopology;

      btnTopology?.classList.toggle('active', isTopology);
      btn2d?.classList.toggle('active', is2d);
      btn3d?.classList.toggle('active', is3d);

      topoContainer?.classList.toggle('hidden', !isTopology);
      if (topoContainer) topoContainer.style.display = isTopology ? 'block' : 'none';

      konvaContainer?.classList.toggle('hidden', !is2d);
      if (konvaContainer) konvaContainer.style.display = is2d ? '' : 'none';
      const showZoomHud = is2d || isTopology;
      hud2dZoom?.classList.toggle('hidden', !showZoomHud);
      if (hud2dZoom) hud2dZoom.style.display = showZoomHud ? '' : 'none';
      hudCompass?.classList.toggle('hidden', !is2d);
      if (hudCompass) hudCompass.style.display = is2d ? '' : 'none';

      map3dContainer?.classList.toggle('hidden', !is3d);
      if (map3dContainer) map3dContainer.style.display = is3d ? 'block' : 'none';
      hud3d?.classList.toggle('hidden', !is3d);
      if (hud3d) hud3d.style.display = is3d ? 'flex' : 'none';
      if (is3d) {
        this._apply3dHudMinimizeState?.();
      }
      hud3dHints?.classList.toggle('hidden', !is3d);
      if (hud3dHints) hud3dHints.style.display = is3d ? 'flex' : 'none';
      const hud3dSimInspector = document.getElementById('hud-3d-sim-inspector');
      if (!is3d && hud3dSimInspector) {
        hud3dSimInspector.classList.add('hidden');
        hud3dSimInspector.style.display = 'none';
      }
      const hud3dAvatarBar = document.getElementById('hud-3d-avatar-bar');
      if (!is3d && hud3dAvatarBar) {
        hud3dAvatarBar.classList.add('hidden');
        hud3dAvatarBar.style.display = 'none';
      }

      if (isTopology) {
        this.map3DEngine?.deactivate();
        this.packetTracerCanvas?.activate?.();
      } else if (is3d) {
        this.packetTracerCanvas?.deactivate?.();
        this.map3DEngine?.activate();
        const coverageToggle = document.getElementById('filter-toggle-coverage');
        if (coverageToggle) {
          this.map3DEngine?.setShowCoverage(Boolean(coverageToggle.checked));
        }
      } else {
        this.packetTracerCanvas?.deactivate?.();
        this.map3DEngine?.deactivate();
        if (this.mapEngine?.stage && konvaContainer) {
          requestAnimationFrame(() => {
            const w = konvaContainer.offsetWidth || 0;
            const h = konvaContainer.offsetHeight || 0;
            if (w > 0 && h > 0) {
              this.mapEngine.stage.width(w);
              this.mapEngine.stage.height(h);
              if (!didInitial2dFit) {
                didInitial2dFit = true;
                this.mapEngine.interactions?.fitToScreen?.(30);
              } else {
                this.mapEngine.stage.batchDraw();
                eventBus.emit('viewport:changed', {
                  scale: this.mapEngine.stage.scaleX(),
                  x: this.mapEngine.stage.x(),
                  y: this.mapEngine.stage.y()
                });
              }
            }
          });
        }
      }
    };

    // Enforce initial view state immediately on boot
    applyViewMode(stateManager.getViewMode());

    btnTopology?.addEventListener('click', () => {
      if (stateManager.getWorkspaceMode?.() === 'build') return;
      stateManager.setViewMode('topology');
    });
    btn2d?.addEventListener('click', () => stateManager.setViewMode('2d'));
    btn3d?.addEventListener('click', () => stateManager.setViewMode('3d'));

    eventBus.on('viewmode:changed', ({ viewMode }) => {
      applyViewMode(viewMode);
    });

    // SketchUp Navigation Tool Buttons (Orbit, Pan, Zoom, Look, Move, Rotate, Box Select, Draw 3D)
    const navToolButtons = [
      { id: 'btn-3d-tool-orbit', tool: 'orbit' },
      { id: 'btn-3d-tool-pan', tool: 'pan' },
      { id: 'btn-3d-tool-zoom', tool: 'zoom' },
      { id: 'btn-3d-tool-look', tool: 'look' },
      { id: 'btn-3d-tool-move', tool: 'move' },
      { id: 'btn-3d-tool-rotate', tool: 'rotate' },
      { id: 'btn-3d-tool-box', tool: 'box' },
      { id: 'btn-3d-tool-draw3d', tool: 'draw3d' },
      { id: 'btn-3d-tool-road', tool: 'road3d' }
    ];
    navToolButtons.forEach(({ id, tool }) => {
      document.getElementById(id)?.addEventListener('click', () => {
        this.map3DEngine?.setNavTool(tool);
        if (tool === 'draw3d') {
          this.object3DModal?.show();
        }
      });
    });
    eventBus.on('map3d:navtool-changed', ({ tool }) => {
      navToolButtons.forEach((b) => {
        document.getElementById(b.id)?.classList.toggle('active', b.tool === tool);
      });
    });

    // Camera preset buttons & SketchUp Zoom Extents
    document.getElementById('btn-3d-extents')?.addEventListener('click', () => {
      this.map3DEngine?.zoomExtents();
    });

    const presetButtons = [
      { id: 'btn-3d-iso', preset: 'iso' },
      { id: 'btn-3d-top', preset: 'top' },
      { id: 'btn-3d-front', preset: 'front' },
      { id: 'btn-3d-side', preset: 'side' },
      { id: 'btn-3d-focus', preset: 'focus' }
    ];
    presetButtons.forEach(({ id, preset }) => {
      document.getElementById(id)?.addEventListener('click', () => {
        presetButtons.forEach((b) => document.getElementById(b.id)?.classList.remove('active'));
        document.getElementById(id)?.classList.add('active');
        this.map3DEngine?.setCameraPreset(preset);
      });
    });

    // Simulator Auto-Focus on Device Click toggle
    const btnAutoFocus = document.getElementById('btn-3d-autofocus');
    if (btnAutoFocus && this.map3DEngine) {
      btnAutoFocus.classList.toggle('active', Boolean(this.map3DEngine.autoFocusOnClick));
      btnAutoFocus.addEventListener('click', () => {
        const nextState = this.map3DEngine.toggleAutoFocusOnClick();
        btnAutoFocus.classList.toggle('active', nextState);
      });
    }

    // Object scale multiplier
    document.getElementById('select-3d-scale')?.addEventListener('change', (e) => {
      const val = Number(e.target.value) || 1;
      this.map3DEngine?.setDeviceScaleMultiplier(val);
    });

    // 3D Cable diameter multiplier (1.0 = matched to port socket size)
    document.getElementById('select-3d-cable-size')?.addEventListener('change', (e) => {
      const val = Number(e.target.value) || 1;
      this.map3DEngine?.setCableDiameterMultiplier(val);
    });

    // Explode overlapping devices toggle
    let exploded = false;
    const btnExplode = document.getElementById('btn-3d-explode');
    btnExplode?.addEventListener('click', () => {
      exploded = !exploded;
      btnExplode.classList.toggle('active', exploded);
      this.map3DEngine?.setExplodeStacks(exploded);
    });

    // Labels toggle (synced bidirectionally with layer:annotations)
    const btnLabels = document.getElementById('btn-3d-labels');
    if (btnLabels) {
      btnLabels.classList.toggle('active', stateManager.state?.layers?.annotations !== false);
      btnLabels.addEventListener('click', () => {
        const cur = this.map3DEngine
          ? Boolean(this.map3DEngine.showLabels)
          : stateManager.state?.layers?.annotations !== false;
        const next = !cur;
        btnLabels.classList.toggle('active', next);
        if (this.map3DEngine) {
          this.map3DEngine.setShowLabels(next);
        } else {
          stateManager.toggleLayer('annotations', next);
        }
      });
    }

    // 1-Click Building X-Ray Mode toggle (Shortcut: X)
    const btnXray = document.getElementById('btn-3d-xray');
    btnXray?.addEventListener('click', () => {
      this.map3DEngine?.toggleBuildingXrayMode?.();
    });

    // Mode Teknisi (Roblox-like 3D character walker), FPP & Roblox Shift Lock toggles
    const btnAvatar = document.getElementById('btn-3d-avatar');
    const btnFpp = document.getElementById('btn-3d-fpp');
    const btnShiftLock = document.getElementById('btn-3d-shift-lock');
    const pillShiftLock = document.getElementById('hud-3d-shiftlock-pill');
    btnAvatar?.addEventListener('click', () => {
      this.map3DEngine?.toggleAvatarMode();
    });
    btnFpp?.addEventListener('click', () => {
      if (!this.map3DEngine) return;
      if (this.map3DEngine.avatarMode && this.map3DEngine.avatarPerspective === 'fpp') {
        this.map3DEngine.setAvatarPerspective('tpp');
      } else {
        this.map3DEngine.setAvatarPerspective('fpp');
      }
    });
    btnShiftLock?.addEventListener('click', () => {
      this.map3DEngine?.toggleShiftLock?.();
    });
    pillShiftLock?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.map3DEngine?.toggleShiftLock?.();
    });

    // Minimize / Expand toggles for #hud-3d-controls and #hud-3d-hints (persisted in localStorage)
    const CONTROLS_MIN_KEY = 'netmap_hud3d_controls_min';
    const HINTS_MIN_KEY = 'netmap_hud3d_hints_min';
    const btnToggleControls = document.getElementById('btn-3d-toggle-controls');
    const btnToggleHints = document.getElementById('btn-3d-toggle-hints');
    const btnMenuToggle3dNav = document.getElementById('btn-menu-toggle-3d-nav');
    const btnMenuToggle3dHints = document.getElementById('btn-menu-toggle-3d-hints');
    document.getElementById('btn-settings-open-doors')?.addEventListener('click', () => {
      this.map3DEngine?.setAllInteractiveDoorsOpen?.(true);
    });
    document.getElementById('btn-settings-close-doors')?.addEventListener('click', () => {
      this.map3DEngine?.setAllInteractiveDoorsOpen?.(false);
    });

    // 4-Tier 3D Graphics Quality ('lite' -> 'standard' -> 'high' -> 'ultra') in Settings dropdown
    const btn3dQuality = document.getElementById('btn-settings-3d-quality');
    const QUALITY_CYCLE = ['lite', 'standard', 'high', 'ultra'];
    this._sync3dQualityUi?.();
    btn3dQuality?.addEventListener('click', () => {
      if (!this.map3DEngine) return;
      const cur = this.map3DEngine.getGraphicsQuality?.() || 'standard';
      const next = QUALITY_CYCLE[(QUALITY_CYCLE.indexOf(cur) + 1) % QUALITY_CYCLE.length];
      this.map3DEngine.setGraphicsQuality?.(next);
      this._sync3dQualityUi?.(next);
    });

    // Direct 1-tap open simulator from 3D Port Inspector (#hud-3d-sim-inspector)
    eventBus.on('modal:open-simulator', ({ deviceId = null, tab = 'winbox' } = {}) => {
      if (stateManager.getWorkspaceMode?.() === 'build') {
        this.map3DEngine?.showStatusHint?.('Simulasi & CLI dinonaktifkan saat Mode Edit Bangunan. Pindah ke Simulasi Jaringan untuk mengaksesnya.');
        return;
      }
      this.packetTracerPanel?.show?.(tab || 'winbox', deviceId || null);
    });
    const badgeMenu3dNav = document.getElementById('badge-menu-3d-nav');
    const badgeMenu3dHints = document.getElementById('badge-menu-3d-hints');

    let isControlsMinimized = false;
    let isHintsMinimized = false;
    try {
      isControlsMinimized = localStorage.getItem(CONTROLS_MIN_KEY) === '1';
      isHintsMinimized = localStorage.getItem(HINTS_MIN_KEY) === '1';
    } catch { /* ignore storage errors */ }

    const applyHudMinimizeState = () => {
      hud3d?.classList.toggle('is-minimized', isControlsMinimized);
      if (btnToggleControls) {
        btnToggleControls.setAttribute('aria-expanded', String(!isControlsMinimized));
        btnToggleControls.title = isControlsMinimized
          ? 'Tampilkan Bar Navigasi 3D'
          : 'Minimize Bar Navigasi 3D';
      }
      if (badgeMenu3dNav) {
        badgeMenu3dNav.textContent = isControlsMinimized ? 'Minimal' : 'Tampil';
      }

      hud3dHints?.classList.toggle('is-minimized', isHintsMinimized);
      if (btnToggleHints) {
        btnToggleHints.setAttribute('aria-expanded', String(!isHintsMinimized));
        btnToggleHints.title = isHintsMinimized
          ? 'Tampilkan Panduan Kontrol 3D'
          : 'Minimize Panduan Kontrol 3D';
      }
      if (badgeMenu3dHints) {
        badgeMenu3dHints.textContent = isHintsMinimized ? 'Minimal' : 'Tampil';
      }
    };

    const toggleControlsMin = () => {
      const currentlyMin = hud3d ? hud3d.classList.contains('is-minimized') : isControlsMinimized;
      this.set3DControlsMinimized(!currentlyMin);
    };

    this._apply3dHudMinimizeState = applyHudMinimizeState;
    this.set3DControlsMinimized = (minimized) => {
      isControlsMinimized = Boolean(minimized);
      try { localStorage.setItem(CONTROLS_MIN_KEY, isControlsMinimized ? '1' : '0'); } catch { /* ignore */ }
      applyHudMinimizeState();
      return isControlsMinimized;
    };

    const toggleHintsMin = () => {
      isHintsMinimized = !isHintsMinimized;
      try { localStorage.setItem(HINTS_MIN_KEY, isHintsMinimized ? '1' : '0'); } catch { /* ignore */ }
      applyHudMinimizeState();
    };

    applyHudMinimizeState();
    btnToggleControls?.addEventListener('click', toggleControlsMin);
    btnToggleHints?.addEventListener('click', toggleHintsMin);
    btnMenuToggle3dNav?.addEventListener('click', toggleControlsMin);
    btnMenuToggle3dHints?.addEventListener('click', toggleHintsMin);

    // Rooms, 3D Object Studio & Device 3D Model Modals
    document.getElementById('btn-3d-rooms')?.addEventListener('click', () => {
      this.room3DModal?.show();
    });
    this.map3DEngine?.bindRoomLockButton?.();
    this.map3DEngine?.syncRoomLockUI?.();
    document.getElementById('btn-3d-objects')?.addEventListener('click', () => {
      this.object3DModal?.toggle();
    });
    document.getElementById('btn-3d-device-models')?.addEventListener('click', () => {
      this.device3DModelModal?.show();
    });

    // Focus single device in 3D from PropertiesPanel
    eventBus.on('map3d:focus-device', ({ deviceId }) => {
      if (stateManager.getViewMode() !== '3d') {
        stateManager.setViewMode('3d');
      }
      setTimeout(() => {
        this.map3DEngine?.focusOnDevice(deviceId);
      }, 60);
    });

    // Focus single building / room in 3D from SearchUI or Building Documentation Card
    eventBus.on('map3d:focus-room', ({ roomId }) => {
      if (!roomId) return;
      if (stateManager.getViewMode() !== '3d') {
        stateManager.setViewMode('3d');
      }
      setTimeout(() => {
        this.map3DEngine?.focusOnRoom3d?.(roomId);
      }, 60);
    });
  }

  setupDataCounters() {
    const updateCounters = () => {
      const devCount = this.deviceManager.getAllDevices().length;
      const cabCount = this.cableManager.getAllConnections().length;

      const countBadge = document.getElementById('hud-device-count-badge');
      const countStatus = document.getElementById('status-device-count');

      if (countBadge) countBadge.textContent = `${devCount} Perangkat • ${cabCount} Link Kabel`;
      if (countStatus) countStatus.textContent = `${devCount} dev / ${cabCount} links`;
    };

    eventBus.on('device:added', updateCounters);
    eventBus.on('device:deleted', updateCounters);
    eventBus.on('connection:added', updateCounters);
    eventBus.on('connection:deleted', updateCounters);
  }

  setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Don't trigger shortcuts if typing inside a text input, textarea, select, or contentEditable
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      const inputType = tag === 'INPUT' ? String(activeEl.type || 'text').toLowerCase() : '';
      const isTextInput =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(activeEl?.isContentEditable) ||
        (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color', 'submit', 'reset'].includes(inputType));
      if (isTextInput) {
        return;
      }

      // Undo / Redo & Select-All Shortcuts (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, Ctrl+A)
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          this.cableManager?.deselectConnection();
          this.deviceManager?.selectAllDevices({ onlyVisible: true });
          return;
        }
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          if (e.shiftKey) {
            this.historyManager?.redo();
          } else {
            this.historyManager?.undo();
          }
          return;
        }
        if (e.key === 'y' || e.key === 'Y') {
          e.preventDefault();
          this.historyManager?.redo();
          return;
        }
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          this.handleQuickSaveAndExportJson();
          return;
        }
      }

      // Don't trigger map shortcuts while modal dialogs are open
      if (this.deviceDetailModal?.isOpen() || this.authModal?.isOpen() || isAppDialogOpen()) {
        return;
      }

      // Global Shortcut Cheat-Sheet Modal (?)
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        this.onboardingModal?.showShortcuts?.();
        return;
      }

      // Live Z elevation shortcuts in 3D view (PageUp/PageDown in Mode Teknisi or on selected device; ArrowUp/ArrowDown while carrying)
      if (stateManager.getViewMode() === '3d' && !e.ctrlKey && !e.metaKey) {
        const isPgUpDn = (e.key === 'PageUp' || e.key === 'PageDown')
          && (this.map3DEngine?.avatarMode || Boolean(this.deviceManager?.selectedDeviceId));
        const isCarryingArrowZ =
          this.map3DEngine?.avatarMode &&
          (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
          ((Array.isArray(this.map3DEngine.carriedObjects) && this.map3DEngine.carriedObjects.length > 0) ||
            Boolean(this.map3DEngine.activeCablePull));
        if (isPgUpDn || isCarryingArrowZ) {
          e.preventDefault();
          const mag = e.shiftKey ? 0.1 : (e.altKey ? 0.5 : 0.25);
          const sign = (e.key === 'PageUp' || e.key === 'ArrowUp') ? 1 : -1;
          if (this.map3DEngine.activeCablePull) {
            this.map3DEngine.adjustAvatarCablePullElevation(sign * mag);
          } else {
            this.map3DEngine.adjustAvatarTargetOrCarriedElevation(sign * mag);
          }
          return;
        }
      }

      // Arrow key nudging for selected device(s) (or selected 3D object/room / topology elements)
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        !e.ctrlKey && !e.metaKey &&
        this.nudgeSelectionByArrowKey(e)
      ) {
        e.preventDefault();
        return;
      }

      // Interactive Topology Canvas shortcuts when Mode Topologi is active
      if (stateManager.getViewMode() === 'topology' && this.packetTracerCanvas) {
        const lower = e.key.toLowerCase();
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          this.packetTracerCanvas.zoomIn();
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          this.packetTracerCanvas.zoomOut();
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          this.packetTracerCanvas.fitToScreen();
          return;
        }
        if (e.key === '1') {
          e.preventDefault();
          this.packetTracerCanvas.resetView();
          return;
        }
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          if (lower === 's') {
            e.preventDefault();
            this.packetTracerCanvas.setTool('select');
            return;
          }
          if (lower === 'm') {
            e.preventDefault();
            this.packetTracerCanvas.setTool('marquee');
            return;
          }
          if (lower === 'a') {
            e.preventDefault();
            this.packetTracerCanvas.setTool('auto-connect');
            return;
          }
          if (lower === 'c') {
            e.preventDefault();
            this.packetTracerCanvas.setTool('manual-cable');
            return;
          }
          if (lower === 'p') {
            e.preventDefault();
            this.packetTracerCanvas.setTool('simple-pdu');
            return;
          }
          if (lower === 't') {
            e.preventDefault();
            this.packetTracerCanvas.startPlaceElement('text');
            return;
          }
          if (lower === 'z') {
            e.preventDefault();
            this.packetTracerCanvas.startPlaceElement('zone-vlan');
            return;
          }
          if (lower === 'n') {
            e.preventDefault();
            this.packetTracerCanvas.startPlaceElement('note');
            return;
          }
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (this.deleteCurrentSelection()) {
            e.preventDefault();
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          this.packetTracerCanvas.closePopover();
          this.packetTracerCanvas.closePortPopup();
          this.packetTracerCanvas.closeInlineEditor(false);
          if (this.packetTracerCanvas.activeTool !== 'select') {
            this.packetTracerCanvas.setTool('select');
          } else {
            this.deviceManager.deselectDevice();
            this.cableManager.deselectConnection();
            stateManager.deselectTopologyAnnotations?.();
          }
          return;
        }
      }

      // SketchUp-style 3D Navigation Shortcuts when 3D Map is active
      if (stateManager.getViewMode() === '3d') {
        const lower = e.key.toLowerCase();
        if (lower === 'o') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('orbit');
          return;
        }
        if (lower === 'h') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('pan');
          return;
        }
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            this.map3DEngine?.zoomExtents();
          } else {
            this.map3DEngine?.setNavTool('zoom');
          }
          return;
        }
        if (lower === 'l') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('look');
          return;
        }
        if (lower === 'm') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('move');
          return;
        }
        if (lower === 'r') {
          e.preventDefault();
          if (this.map3DEngine?.carriedObjects?.length > 0 || this.map3DEngine?.navTool === 'move') {
            this.map3DEngine?.rotateSelectedIn3D({ dY: e.shiftKey ? -45 : 45 });
          } else {
            this.map3DEngine?.setNavTool('rotate');
          }
          return;
        }
        if (e.key === '[' || e.key === '{') {
          e.preventDefault();
          this.map3DEngine?.rotateSelectedIn3D(e.shiftKey ? { dX: -15 } : { dY: -15 });
          return;
        }
        if (e.key === ']' || e.key === '}') {
          e.preventDefault();
          this.map3DEngine?.rotateSelectedIn3D(e.shiftKey ? { dX: 15 } : { dY: 15 });
          return;
        }
        if ((e.key === '+' || e.key === '=') && stateManager.getSelectedRoom3dId?.()) {
          e.preventDefault();
          this.map3DEngine?.scaleSelectedRoomIn3D(e.shiftKey ? 1.25 : 1.1);
          return;
        }
        if ((e.key === '-' || e.key === '_') && stateManager.getSelectedRoom3dId?.()) {
          e.preventDefault();
          this.map3DEngine?.scaleSelectedRoomIn3D(e.shiftKey ? 0.8 : 0.9);
          return;
        }
        if (
          (e.key === 'PageUp' || e.key === 'PageDown')
          && !this.map3DEngine?.activeCablePull
          && !(this.map3DEngine?.carriedObjects?.length > 0)
        ) {
          const selRoomId = stateManager.getSelectedRoom3dId?.();
          const selObjId = stateManager.getSelectedObject3dId?.();
          const dir = e.key === 'PageUp' ? 1 : -1;
          const step = e.shiftKey ? 0.05 : 0.25;
          if (selRoomId) {
            const r = stateManager.getRoom3dById?.(selRoomId);
            if (r && !this.map3DEngine?.isRoomLocked?.(r)) {
              e.preventDefault();
              const nextElev = Math.max(0, Math.min(40, Math.round(((Number(r.elevationMeters) || 0) + dir * step) * 100) / 100));
              stateManager.updateRoom3d?.(r.id, { elevationMeters: nextElev });
              this.map3DEngine?.showStatusHint?.(`Elevasi Z "${r.name}": ${nextElev.toFixed(2)}m`);
              return;
            }
          } else if (selObjId) {
            const o = stateManager.getObject3dById?.(selObjId);
            if (o && !this.map3DEngine?.isObject3dLocked?.(o)) {
              e.preventDefault();
              const nextElev = Math.max(0, Math.min(40, Math.round(((Number(o.elevationMeters) || 0) + dir * step) * 100) / 100));
              stateManager.updateObject3d?.(o.id, { elevationMeters: nextElev });
              this.map3DEngine?.showStatusHint?.(`Elevasi Z "${o.name}": ${nextElev.toFixed(2)}m`);
              return;
            }
          }
        }
        if (lower === 'b') {
          e.preventDefault();
          if (this.map3DEngine?.avatarMode || e.shiftKey) {
            this.map3DEngine?.toggleBuildMode?.();
          } else {
            this.map3DEngine?.setNavTool('box');
          }
          return;
        }
        if (lower === 'p') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('draw3d');
          this.object3DModal?.show();
          return;
        }
        if (lower === 'n') {
          e.preventDefault();
          this.map3DEngine?.setNavTool('road3d');
          return;
        }
        if (e.key === 'Enter' && this.map3DEngine?.roadBuildState) {
          e.preventDefault();
          this.map3DEngine.finishActiveRoadBuild();
          return;
        }
        if (e.key === 'Backspace' && this.map3DEngine?.navTool === 'road3d' && this.map3DEngine?.roadBuildState) {
          e.preventDefault();
          this.map3DEngine.undoLastRoadBuildPoint();
          return;
        }
        if (lower === 'g' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.map3DEngine?.toggleAvatarMode();
          return;
        }
        if (lower === 'x' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.map3DEngine?.toggleBuildingXrayMode?.();
          return;
        }
        if (lower === 'v' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (this.map3DEngine?.avatarMode) {
            this.map3DEngine.toggleAvatarPerspective();
          } else {
            this.map3DEngine?.setAvatarMode(true, { perspective: 'fpp' });
          }
          return;
        }
        if (/^[1-9]$/.test(e.key) && this.map3DEngine?.avatarMode && this.map3DEngine?.activeCablePull && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          const idx = Number(e.key) - 1;
          const pull = this.map3DEngine.activeCablePull;
          const aim = this.map3DEngine.computeAvatarCableAimTarget();
          const destId = (aim?.kind === 'device' && aim.deviceId && aim.deviceId !== pull.sourceDeviceId)
            ? aim.deviceId
            : (pull.targetDeviceId && pull.targetDeviceId !== pull.sourceDeviceId ? pull.targetDeviceId : null);
          if (destId) {
            const dstPorts = this.map3DEngine.getDevicePortsStatusList(destId);
            const chosen = dstPorts[idx];
            if (chosen && !chosen.occupied) {
              this.map3DEngine.setActiveCablePullTargetPort(destId, chosen.name);
            } else if (chosen?.occupied) {
              this.map3DEngine.showStatusHint(`Port tujuan ${chosen.name} sudah terpakai.`);
            }
          } else {
            const srcPorts = this.map3DEngine.getDevicePortsStatusList(pull.sourceDeviceId);
            const chosen = srcPorts[idx];
            if (chosen) {
              this.map3DEngine.setActiveCablePullSourcePort(chosen.name);
            }
          }
          return;
        }
        if (lower === 'c' && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          if (stateManager.getWorkspaceMode?.() === 'build') return;
          e.preventDefault();
          if (this.map3DEngine.activeCablePull) {
            this.map3DEngine.placeAvatarCableClip({ shiftKey: Boolean(e.shiftKey) });
          } else {
            this.map3DEngine.startAvatarCablePull();
          }
          return;
        }
        if (e.key === 'Backspace' && this.map3DEngine?.avatarMode && this.map3DEngine?.activeCablePull) {
          if (stateManager.getWorkspaceMode?.() === 'build') return;
          e.preventDefault();
          this.map3DEngine.undoAvatarCableClip();
          return;
        }
        if (lower === 'f' && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          if (stateManager.getWorkspaceMode?.() === 'build') return;
          e.preventDefault();
          if (this.map3DEngine.activeCablePull) {
            this.map3DEngine.placeAvatarCableClip({ shiftKey: Boolean(e.shiftKey) });
          } else {
            this.map3DEngine.inspectNearestDeviceFromAvatar();
          }
          return;
        }
        if (lower === 'e' && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (this.map3DEngine.activeCablePull) {
            const pull = this.map3DEngine.activeCablePull;
            const aim = this.map3DEngine.computeAvatarCableAimTarget({ shiftKey: Boolean(e.shiftKey) });
            const destId = (aim?.kind === 'device' && aim.deviceId && aim.deviceId !== pull.sourceDeviceId)
              ? aim.deviceId
              : (pull.targetDeviceId && pull.targetDeviceId !== pull.sourceDeviceId ? pull.targetDeviceId : null);
            const destPort = (aim?.kind === 'device' && aim.deviceId === destId)
              ? (aim.portName || pull.targetPort || '')
              : (pull.targetPort || '');
            if (destId) {
              this.map3DEngine.finishAvatarCablePull(destId, destPort);
            } else {
              this.map3DEngine.placeAvatarCableClip({ shiftKey: Boolean(e.shiftKey), aimTarget: aim });
            }
          } else if (stateManager.getMode() === 'draw-cable' || this.map3DEngine.pendingCableSourceId) {
            this.map3DEngine.showStatusHint?.('Selesaikan atau batalkan penarikan kabel terlebih dahulu sebelum mengangkat perangkat.');
          } else if (this.map3DEngine.carriedObjects?.length > 0 && !e.shiftKey) {
            this.map3DEngine.dropCarriedObjectsFromAvatar({ dropAll: false, useAimTarget: true });
          } else if (typeof this.map3DEngine.interactOrPickupFromAvatar === 'function' && !e.shiftKey) {
            this.map3DEngine.interactOrPickupFromAvatar();
          } else {
            this.map3DEngine.pickupNearestObjectFromAvatar();
          }
          return;
        }
        if (lower === 'q' && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.map3DEngine.dropCarriedObjectsFromAvatar({ dropAll: Boolean(e.shiftKey), useAimTarget: true });
          return;
        }
        if ((e.key === ',' || e.key === '<') && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.map3DEngine.setAvatarMouseSensitivity(
            Math.round((this.map3DEngine.getAvatarMouseSensitivity() - 0.1) * 100) / 100
          );
          return;
        }
        if ((e.key === '.' || e.key === '>') && this.map3DEngine?.avatarMode && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.map3DEngine.setAvatarMouseSensitivity(
            Math.round((this.map3DEngine.getAvatarMouseSensitivity() + 0.1) * 100) / 100
          );
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          this.map3DEngine?.zoomExtents();
          return;
        }
        if (lower === 'd' && e.shiftKey && this.deviceManager?.selectedDeviceId) {
          if (stateManager.getWorkspaceMode?.() === 'build') return;
          e.preventDefault();
          this.deviceDetailModal?.show(this.deviceManager.selectedDeviceId, 'overview');
          return;
        }
        if (['w', 'a', 's', 'd', 'q', 'e'].includes(lower)) {
          return; // Handled smoothly by Map3DEngine walk loop
        }
        if (e.key === 'Escape') {
          if (this.map3DEngine?.activeCablePull) {
            this.map3DEngine.cancelAvatarCablePull();
            return;
          }
          if (this.map3DEngine?.roadBuildState) {
            this.map3DEngine.finishActiveRoadBuild();
            return;
          }
          if (this.map3DEngine?.pendingCableSourceId && !this.map3DEngine.simulatorFocusedDeviceId) {
            this.map3DEngine.pendingCableSourceId = null;
            this.map3DEngine.pendingCableSourcePort = '';
            this.map3DEngine.syncDevices();
            this.map3DEngine.syncCables();
            return;
          }
          if (this.map3DEngine?.simulatorFocusedDeviceId) {
            // Exit port focus cleanly while keeping the device selected for arrow-key adjustment
            this.map3DEngine.exitSimulatorFocus({ restoreCamera: true });
            return;
          }
          this.deviceManager.deselectDevice();
          this.cableManager.deselectConnection();
          stateManager.deselectObject3d?.();
          stateManager.deselectRoom3d?.();
          stateManager.deselectRoad3d?.();
          this.map3DEngine?.setNavTool('orbit');
          return;
        }
      }

      const interactions = this.mapEngine?.interactions;
      if (!interactions) return;

      switch (e.key) {
        case '+':
        case '=':
          e.preventDefault();
          interactions.zoomIn();
          break;
        case '-':
        case '_':
          e.preventDefault();
          interactions.zoomOut();
          break;
        case '0':
          e.preventDefault();
          interactions.fitToScreen(30);
          break;
        case '1':
          e.preventDefault();
          interactions.resetView();
          break;
        case 'v':
        case 'V':
          stateManager.setMode('navigate');
          break;
        case 's':
        case 'S':
          stateManager.setMode('select');
          break;
        case 'a':
        case 'A':
          stateManager.setMode('add-device');
          break;
        case 'c':
        case 'C':
          stateManager.setMode('draw-cable');
          break;
        case 't':
        case 'T':
          e.preventDefault();
          this.topologyModal.show();
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          this.ipVlanModal.show();
          break;
        case 'e':
        case 'E':
          e.preventDefault();
          this.exportModal.show();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          this.projectModal.show();
          break;
        case 'k':
        case 'K':
          e.preventDefault();
          this.mapScaleModal.show();
          break;
        case 'd':
        case 'D':
          if (stateManager.getWorkspaceMode?.() === 'build') break;
          if (!e.ctrlKey && !e.metaKey && this.deviceManager?.selectedDeviceId) {
            e.preventDefault();
            this.deviceDetailModal?.show(this.deviceManager.selectedDeviceId, 'overview');
          }
          break;
        case 'Delete':
        case 'Backspace': {
          if (this.deleteCurrentSelection()) {
            e.preventDefault();
          }
          break;
        }
        case 'Escape':
          this.deviceManager.deselectDevice();
          this.cableManager.deselectConnection();
          stateManager.setMode('navigate');
          break;
      }
    });
  }

  nudgeSelectionByArrowKey(e) {
    const key = e?.key;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return false;

    if (stateManager.getViewMode() === 'topology' && this.packetTracerCanvas) {
      const pxStep = e.shiftKey ? 24 : (e.altKey ? 1 : 8);
      const dxPx = key === 'ArrowLeft' ? -pxStep : (key === 'ArrowRight' ? pxStep : 0);
      const dyPx = key === 'ArrowUp' ? -pxStep : (key === 'ArrowDown' ? pxStep : 0);
      return this.packetTracerCanvas.nudgeTopologySelection(dxPx, dyPx);
    }

    const step = e.shiftKey ? 0.015 : (e.altKey ? 0.001 : 0.004);
    let dx = 0;
    let dy = 0;
    if (key === 'ArrowLeft') dx = -step;
    else if (key === 'ArrowRight') dx = step;
    else if (key === 'ArrowUp') dy = -step;
    else if (key === 'ArrowDown') dy = step;

    let selectedDeviceIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    if (selectedDeviceIds.length === 0 && this.deviceManager?.selectedDeviceId) {
      selectedDeviceIds = [this.deviceManager.selectedDeviceId];
    }

    const hasSelObjOrRoom = stateManager.getViewMode() === '3d' && (
      Boolean(stateManager.getSelectedObject3dId?.()) ||
      Boolean(stateManager.getSelectedRoom3dId?.()) ||
      Boolean(stateManager.getSelectedRoad3dId?.())
    );

    if (selectedDeviceIds.length === 0 && !hasSelObjOrRoom) {
      const fallbackId =
        this.propertiesPanel?.currentDevice?.id ||
        this.map3DEngine?.simulatorFocusedDeviceId ||
        (this.map3DEngine?.avatarMode ? this.map3DEngine?.avatarState?.nearestDeviceId : null) ||
        this.deviceManager?.lastInteractedDeviceId ||
        null;
      if (fallbackId && this.deviceManager?.getDeviceById?.(fallbackId)) {
        this.deviceManager.selectDevice(fallbackId);
        selectedDeviceIds = this.deviceManager.getSelectedDeviceIds();
      }
    }

    if (selectedDeviceIds.length > 0) {
      const moved = this.deviceManager.nudgeSelectedDevices(dx, dy, { syncRenderer: true });
      if (moved.length === 0) {
        this.map3DEngine?.showStatusHint?.('Perangkat yang dipilih terkunci pada Layer.');
        return true;
      }
      if (moved.length === 1 && typeof document !== 'undefined') {
        const coordStatus = document.getElementById('status-coordinates');
        if (coordStatus) {
          coordStatus.textContent = `X: ${moved[0].position.x.toFixed(4)}, Y: ${moved[0].position.y.toFixed(4)}`;
        }
      }
      if (stateManager.getViewMode() === '3d') {
        this.map3DEngine?.syncDevices?.();
        this.map3DEngine?.syncCables?.();
        this.map3DEngine?.flashMoveElevationGuide?.(moved.map((d) => d.id));
        const hint = moved.length === 1
          ? `Posisi "${moved[0].name}" (X: ${moved[0].position.x.toFixed(4)}, Y: ${moved[0].position.y.toFixed(4)}) — Shift=cepat • Alt=halus`
          : `Posisi ${moved.length} perangkat digeser (Shift=cepat • Alt=halus)`;
        this.map3DEngine?.showStatusHint?.(hint);
      }
      return true;
    }

    if (stateManager.getViewMode() === '3d') {
      const selObjId = stateManager.getSelectedObject3dId?.();
      if (selObjId) {
        const obj = stateManager.getObject3dById?.(selObjId);
        if (!obj) return false;
        if (this.map3DEngine?.isObject3dLocked?.(obj)) {
          this.map3DEngine?.showStatusHint?.(`Objek/Ruangan "${obj.name}" sedang dikunci.`);
          return true;
        }
        const prevX = Number(obj.x) || 0;
        const prevY = Number(obj.y) || 0;
        const newX = clamp(Number((prevX + dx).toFixed(4)), 0, 1);
        const newY = clamp(Number((prevY + dy).toFixed(4)), 0, 1);
        const actualDx = newX - prevX;
        const actualDy = newY - prevY;
        stateManager.updateObject3d?.(obj.id, { x: newX, y: newY });

        const mountedMoves = [];
        this.deviceManager?.getAllDevices?.()?.forEach((dev) => {
          if (dev.spatial3d?.mountedOnObjectId === obj.id && !dev.layerLocked && dev.position) {
            mountedMoves.push({
              id: dev.id,
              position: {
                x: clamp(Number((Number(dev.position.x) + actualDx).toFixed(4)), 0, 1),
                y: clamp(Number((Number(dev.position.y) + actualDy).toFixed(4)), 0, 1)
              }
            });
          }
        });
        if (mountedMoves.length > 0) {
          this.deviceManager.moveDeviceGroup(mountedMoves, { syncRenderer: true });
          this.map3DEngine?.syncDevices?.();
          this.map3DEngine?.syncCables?.();
        }
        this.map3DEngine?.showStatusHint?.(`Objek "${obj.name}" (X: ${newX.toFixed(4)}, Y: ${newY.toFixed(4)})`);
        return true;
      }

      const selRoomId = stateManager.getSelectedRoom3dId?.();
      if (selRoomId) {
        const room = stateManager.getRoom3dById?.(selRoomId);
        if (!room) return false;
        if (this.map3DEngine?.isRoomLocked?.(room)) {
          this.map3DEngine?.showStatusHint?.(`Ruangan "${room.name}" sedang dikunci.`);
          return true;
        }
        const newX = clamp(Number(((Number(room.x) || 0) + dx).toFixed(4)), 0, 1);
        const newY = clamp(Number(((Number(room.y) || 0) + dy).toFixed(4)), 0, 1);
        stateManager.updateRoom3d?.(room.id, { x: newX, y: newY });
        this.map3DEngine?.showStatusHint?.(`Ruangan "${room.name}" (X: ${newX.toFixed(4)}, Y: ${newY.toFixed(4)})`);
        return true;
      }

      const selRoadId = stateManager.getSelectedRoad3dId?.();
      if (selRoadId && this.map3DEngine?.getWorldDimensions) {
        const dims = this.map3DEngine.getWorldDimensions();
        return this.map3DEngine.nudgeSelectedRoad3d(dx * (dims.worldW || 100), dy * (dims.worldD || 80));
      }
    }

    return false;
  }

  deleteCurrentSelection() {
    if (stateManager.getViewMode() === 'topology') {
      const selAnnoIds = stateManager.getSelectedTopologyAnnotationIds?.() || [];
      const selDevIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
      if (selAnnoIds.length > 0 && selDevIds.length === 0) {
        stateManager.deleteTopologyAnnotations?.(selAnnoIds);
        return true;
      }
      if (selAnnoIds.length > 0 && selDevIds.length > 0) {
        const devCount = selDevIds.length;
        const annoCount = selAnnoIds.length;
        showConfirmDialog({
          title: 'Hapus Pilihan Topologi',
          message: `Hapus ${devCount} perangkat dan ${annoCount} elemen anotasi terpilih?`,
          tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (!ok) return;
          stateManager.deleteTopologyAnnotations?.(selAnnoIds);
          this.deviceManager.deleteSelectedDevices();
        });
        return true;
      }
    }

    const selectedIds = this.deviceManager?.getSelectedDeviceIds?.() || [];
    if (selectedIds.length > 1) {
      const count = selectedIds.length;
      showConfirmDialog({
        title: 'Hapus Perangkat',
        message: `Hapus ${count} perangkat terpilih beserta seluruh kabelnya?`,
        tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
        confirmText: 'Hapus',
        danger: true
      }).then((ok) => {
        if (ok) this.deviceManager.deleteSelectedDevices();
      });
      return true;
    }
    if (this.deviceManager?.selectedDeviceId) {
      const curDev = this.deviceManager.getDeviceById(this.deviceManager.selectedDeviceId);
      if (curDev) {
        const devId = curDev.id;
        showConfirmDialog({
          title: 'Hapus Perangkat',
          message: `Hapus perangkat "${curDev.name}" beserta seluruh kabelnya?`,
          tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (ok) this.deviceManager.deleteDevice(devId);
        });
      }
      return true;
    }
    if (this.cableManager?.selectedCableId) {
      const curCab = this.cableManager.getConnectionById(this.cableManager.selectedCableId);
      if (curCab) {
        const cabId = curCab.id;
        showConfirmDialog({
          title: 'Hapus Jalur Kabel',
          message: `Hapus jalur kabel "${curCab.name}"?`,
          tip: 'Tindakan ini dapat dibatalkan sewaktu-waktu dengan menekan Ctrl + Z (Undo).',
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (ok) this.cableManager.deleteConnection(cabId);
        });
      }
      return true;
    }
    const selObj3dId = stateManager.getSelectedObject3dId?.();
    if (selObj3dId) {
      const curObj3d = stateManager.getObject3dById?.(selObj3dId);
      if (curObj3d) {
        showConfirmDialog({
          title: 'Hapus Objek 3D',
          message: `Hapus objek 3D "${curObj3d.name || selObj3dId}"?`,
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (ok) stateManager.deleteObject3d(selObj3dId);
        });
      }
      return true;
    }
    const selRoom3dId = stateManager.getSelectedRoom3dId?.();
    if (selRoom3dId) {
      const curRoom3d = stateManager.getRoom3dById?.(selRoom3dId);
      if (curRoom3d) {
        showConfirmDialog({
          title: 'Hapus Ruangan 3D',
          message: `Hapus ruangan 3D "${curRoom3d.name || selRoom3dId}"?`,
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (ok) stateManager.deleteRoom3d?.(selRoom3dId);
        });
      }
      return true;
    }
    const selRoad3dId = stateManager.getSelectedRoad3dId?.();
    if (selRoad3dId) {
      const curRoad3d = stateManager.getRoad3dById?.(selRoad3dId);
      if (curRoad3d) {
        showConfirmDialog({
          title: 'Hapus Jalan 3D',
          message: `Hapus jalan 3D "${curRoad3d.name || selRoad3dId}"?`,
          confirmText: 'Hapus',
          danger: true
        }).then((ok) => {
          if (!ok) return;
          if (this.map3DEngine?.roadBuildState?.roadId === selRoad3dId) {
            this.map3DEngine.roadBuildState = null;
            this.map3DEngine.clearGroup?.(this.map3DEngine.roadPreviewGroup);
          }
          stateManager.deleteRoad3d?.(selRoad3dId);
        });
      }
      return true;
    }
    return false;
  }

  /**
   * Initialize Progressive Web App (Service Worker + Install prompt handling).
   */
  setupPwaSupport() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (this._pwaInitialized) return;
    this._pwaInitialized = true;
    this._deferredPwaPrompt = null;

    const proto = window.location?.protocol || '';
    if ((proto === 'http:' || proto === 'https:') && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then((reg) => reg?.update?.())
        .catch((err) => {
          console.warn('[NetMap PWA] Service Worker registration skipped:', err?.message || err);
        });
    }

    const isInstalledPwa = () => Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.navigator?.standalone
    );

    const updatePwaUI = () => {
      const installed = isInstalledPwa();
      const canPrompt = Boolean(this._deferredPwaPrompt);
      const badge = document.getElementById('badge-menu-pwa');
      if (badge) badge.textContent = installed ? 'Terpasang' : (canPrompt ? 'Install' : 'Siap');
      const btnTop = document.getElementById('btn-install-pwa');
      if (btnTop) {
        btnTop.style.display = installed ? 'none' : '';
        btnTop.classList.toggle('is-ready', canPrompt);
      }
      const btnMob = document.getElementById('btn-mob-install-pwa');
      if (btnMob) {
        btnMob.style.display = installed ? 'none' : '';
        btnMob.classList.toggle('is-ready', canPrompt);
      }
    };

    this._updatePwaUI = updatePwaUI;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredPwaPrompt = e;
      updatePwaUI();
    });

    window.addEventListener('appinstalled', () => {
      this._deferredPwaPrompt = null;
      updatePwaUI();
      this.map3DEngine?.showStatusHint?.('Aplikasi SmartSchool NetMap berhasil dipasang!');
    });

    document.getElementById('btn-install-pwa')?.addEventListener('click', () => {
      this.toolbar?.closeNavbarDropdowns?.();
      this.triggerPwaInstall();
    });

    updatePwaUI();
  }

  /**
   * Trigger native PWA install prompt when available, or display quick manual browser guide.
   */
  async triggerPwaInstall() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return { outcome: 'unsupported' };
    const showPwaToast = (text) => {
      this.map3DEngine?.showStatusHint?.(text);
      document.getElementById('netmap-pwa-toast')?.remove();
      const toast = document.createElement('div');
      toast.id = 'netmap-pwa-toast';
      toast.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:9999;max-width:min(420px,calc(100vw - 24px));background:var(--bg-secondary);color:var(--text-primary);border:1px solid var(--accent-blue);border-radius:10px;padding:10px 14px;box-shadow:var(--shadow-lg);font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;';
      toast.innerHTML = `<span>${text}</span><button type="button" style="border:none;background:var(--accent-blue);color:#fff;border-radius:6px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;flex-shrink:0;">Tutup</button>`;
      toast.querySelector('button')?.addEventListener('click', () => toast.remove());
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 5500);
    };

    const isInstalled = Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
      window.navigator?.standalone
    );
    if (isInstalled) {
      showPwaToast('SmartSchool NetMap sudah terpasang sebagai aplikasi PWA.');
      return { outcome: 'already-installed' };
    }

    if (this._deferredPwaPrompt && typeof this._deferredPwaPrompt.prompt === 'function') {
      try {
        await this._deferredPwaPrompt.prompt();
        const choice = await this._deferredPwaPrompt.userChoice;
        this._deferredPwaPrompt = null;
        this._updatePwaUI?.();
        return { outcome: choice?.outcome || 'prompted' };
      } catch { /* fall through to guide */ }
    }

    showPwaToast('Install PWA: Buka menu browser (⋮ / Share) lalu pilih "Install Aplikasi" atau "Tambahkan ke Layar Utama".');
    return { outcome: 'manual-guide' };
  }

  /**
   * Minimize or restore the top #app-toolbar navbar on mobile / compact viewports
   * so users get a cleaner, full-height workspace with a 1-tap floating restore tab (#btn-mob-show-dock).
   */
  setMobileDockMinimized(minimized, { persist = true, emitResize = true } = {}) {
    if (typeof document === 'undefined') return false;
    const isCompactViewport = typeof window !== 'undefined' && window.innerWidth <= 1024;
    const canMinimize = Boolean(
      document.body.classList.contains('is-mobile-touch') ||
      isMobileTouchDevice() ||
      isCompactViewport
    );
    const nextMin = Boolean(minimized) && canMinimize;
    const changed = Boolean(this._mobileDockMinimized) !== nextMin;
    this._mobileDockMinimized = nextMin;

    if (persist) {
      try {
        localStorage.setItem('netmap_mob_dock_min_v1', nextMin ? '1' : '0');
      } catch { /* ignore storage restrictions */ }
    }

    document.body.classList.toggle('mobile-dock-minimized', nextMin);
    document.getElementById('mobile-fs-dock')?.classList.toggle('is-minimized', nextMin);

    const hideBtn = document.getElementById('btn-mob-hide-navbar');
    if (hideBtn) {
      hideBtn.setAttribute('aria-expanded', nextMin ? 'false' : 'true');
    }

    const showTab = document.getElementById('btn-mob-show-dock');
    if (showTab) {
      showTab.classList.toggle('hidden', !nextMin);
      showTab.style.display = nextMin ? 'inline-flex' : 'none';
    }

    // Close any open navbar dropdowns when minimizing the top bar
    if (nextMin) {
      document.querySelectorAll('.navbar-dropdown.open').forEach((dd) => {
        dd.classList.remove('open');
        dd.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
      });
      document.body.classList.remove('mobile-dropdown-open');
    }

    if (emitResize && changed && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        this.packetTracerCanvas?._resizeCanvas?.();
        this.map3DEngine?.handleResize?.();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('resize'));
        }
      });
    }
    return nextMin;
  }

  toggleMobileDockMinimized() {
    return this.setMobileDockMinimized(!this._mobileDockMinimized);
  }

  /**
   * Configure mobile touch UX: forced landscape+fullscreen mode without confirmation dialog,
   * drawer behavior, minimizable navbar, and compact mobile quick-dock mirroring all desktop capabilities.
   */
  setupMobileExperience() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    this._landscapePromptDismissed = true;
    this._mobilePopoversInitialized = false;

    const applyMobileEnvironment = (initialBoot = false) => {
      const isMobile = isMobileTouchDevice();
      const isPortrait = window.innerHeight > window.innerWidth;
      document.body.classList.toggle('is-mobile-touch', isMobile);
      document.body.classList.toggle('is-mobile-portrait', Boolean(isMobile && isPortrait));
      document.body.classList.toggle('is-mobile-landscape', Boolean(isMobile && !isPortrait));

      const fsBtn = document.getElementById('btn-mob-fs-native');
      if (fsBtn) {
        fsBtn.classList.toggle('is-portrait-hint', Boolean(isMobile && isPortrait));
        fsBtn.title = isPortrait
          ? 'Putar ke Landscape Fullscreen (Disarankan)'
          : 'Fullscreen & Landscape';
      }

      const promptEl = document.getElementById('mobile-landscape-prompt');
      if (promptEl) {
        promptEl.classList.add('hidden');
        promptEl.style.display = 'none';
      }
      if (!isMobile) {
        document.body.classList.remove('is-mobile-portrait', 'is-mobile-landscape');
        if (window.innerWidth > 1024) {
          this.setMobileDockMinimized(false, { persist: false, emitResize: false });
        } else {
          this.setMobileDockMinimized(Boolean(this._mobileDockMinimized), { persist: false, emitResize: false });
        }
        return;
      }

      if (initialBoot && !this._mobileBootApplied) {
        this._mobileBootApplied = true;
        this._mobileExitedFullscreen = false;
        this._mobileFirstGestureAttempted = false;
        // Default sidebars collapsed & force workspace fullscreen + prefer landscape without confirmation dialog
        stateManager.toggleSidebar('left', false);
        stateManager.toggleSidebar('right', false);
        document.querySelector('.sidebar-left')?.classList?.add('collapsed');
        document.querySelector('.sidebar-right')?.classList?.add('collapsed');
        document.getElementById('btn-mob-left-drawer')?.classList?.remove('active');
        document.getElementById('btn-mob-right-drawer')?.classList?.remove('active');
        this.toolbar?.setWorkspaceFullscreen?.(true, { requestNative: true, lockLandscape: true });
        this.setMobileDockMinimized(false, { persist: false });
        requestAnimationFrame(() => this.syncToolbarLayoutFit?.());

        // Attempt native fullscreen + landscape lock automatically on the first workspace gesture
        // without blocking ongoing portrait gameplay if user keeps holding phone vertically
        const forceMobileFullscreenOnGesture = (ev) => {
          if (!document.body.classList.contains('is-mobile-touch') || this._mobileExitedFullscreen) return;
          if (this.authModal?.isOpen?.()) return;
          const activeTag = document.activeElement?.tagName || '';
          if (/^(INPUT|TEXTAREA|SELECT)$/i.test(activeTag)) return;
          const t = ev?.target;
          if (t?.closest?.('input, textarea, select, label, form, .auth-modal-backdrop, .ddm-backdrop, #room-3d-modal, #object-3d-modal, #device-3d-model-modal, #mobile-quick-popover')) {
            return;
          }
          if (this._mobileFirstGestureAttempted) return;
          this._mobileFirstGestureAttempted = true;
          if (!document.body.classList.contains('workspace-fullscreen')) {
            this.toolbar?.setWorkspaceFullscreen?.(true, { requestNative: true, lockLandscape: true });
            return;
          }
          if (!document.fullscreenElement) {
            this.toolbar?.requestNativeFullscreenAndLandscape?.();
          } else if (window.innerHeight > window.innerWidth) {
            try {
              const res = screen?.orientation?.lock?.('landscape');
              if (res && typeof res.catch === 'function') res.catch(() => { });
            } catch { /* ignore */ }
          }
        };
        document.addEventListener('pointerdown', forceMobileFullscreenOnGesture, { capture: true, passive: true });
        document.addEventListener('touchstart', forceMobileFullscreenOnGesture, { capture: true, passive: true });
        document.addEventListener('click', forceMobileFullscreenOnGesture, { capture: true, passive: true });
      } else {
        this.setMobileDockMinimized(Boolean(this._mobileDockMinimized), { persist: false, emitResize: false });
      }
    };

    const bindTopNavbarMinimizeControls = () => {
      if (this._mobileNavbarToggleBound) return;
      this._mobileNavbarToggleBound = true;

      document.getElementById('btn-mob-hide-navbar')?.addEventListener('click', (e) => {
        e.stopPropagation();
        document.getElementById('mobile-quick-popover')?.remove();
        this.setMobileDockMinimized(true);
      });

      document.getElementById('btn-mob-show-dock')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setMobileDockMinimized(false);
      });
    };
    bindTopNavbarMinimizeControls();

    const bindMobileDock = () => {
      const dock = document.getElementById('mobile-fs-dock');
      if (!dock || this._mobileDockBound) return;
      this._mobileDockBound = true;

      const closeOverlays = () => {
        document.getElementById('mobile-quick-popover')?.remove();
      };

      document.getElementById('btn-mob-left-drawer')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeOverlays();
        stateManager.toggleSidebar('right', false);
        stateManager.toggleSidebar('left');
      });

      document.getElementById('btn-mob-right-drawer')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeOverlays();
        stateManager.toggleSidebar('left', false);
        stateManager.toggleSidebar('right');
      });

      document.querySelectorAll('[data-mob-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeOverlays();
          const v = btn.getAttribute('data-mob-view');
          if (v) stateManager.setViewMode(v);
        });
      });

      document.querySelectorAll('[data-mob-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          closeOverlays();
          const m = btn.getAttribute('data-mob-mode');
          if (m) stateManager.setMode(m);
        });
      });

      document.getElementById('btn-mob-undo')?.addEventListener('click', () => this.historyManager?.undo());
      document.getElementById('btn-mob-redo')?.addEventListener('click', () => this.historyManager?.redo());
      document.getElementById('btn-mob-delete')?.addEventListener('click', () => {
        if (!this.deleteCurrentSelection()) {
          this.map3DEngine?.showStatusHint?.('Pilih perangkat, kabel, objek 3D, atau ruangan terlebih dahulu.');
        }
      });
      document.getElementById('btn-mob-rotate-sel')?.addEventListener('click', () => {
        if (stateManager.getViewMode() === '3d') {
          if (!this.map3DEngine?.rotateSelectedIn3D({ dY: 15 })) {
            this.map3DEngine?.showStatusHint?.('Pilih perangkat, objek 3D, atau ruangan 3D untuk memutar.');
          }
        }
      });

      document.getElementById('btn-mob-auth')?.addEventListener('click', () => {
        closeOverlays();
        this.authModal?.show('login');
      });

      document.getElementById('btn-mob-install-pwa')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeOverlays();
        this.triggerPwaInstall();
      });

      document.getElementById('btn-mob-fs-native')?.addEventListener('click', () => {
        this._mobileExitedFullscreen = false;
        this.toolbar?.setWorkspaceFullscreen?.(true, { requestNative: true, lockLandscape: true });
      });

      document.getElementById('btn-mob-toggle-toolbar')?.addEventListener('click', () => {
        closeOverlays();
        this._mobileExitedFullscreen = true;
        this.toolbar?.setWorkspaceFullscreen?.(false);
      });

      document.getElementById('btn-mob-hide-dock')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeOverlays();
        this.setMobileDockMinimized(true);
      });

      document.getElementById('btn-mob-enter-landscape-fs')?.addEventListener('click', () => {
        this._landscapePromptDismissed = true;
        const p = document.getElementById('mobile-landscape-prompt');
        if (p) {
          p.classList.add('hidden');
          p.style.display = 'none';
        }
        this.toolbar?.setWorkspaceFullscreen?.(true, { requestNative: true, lockLandscape: true });
      });

      document.getElementById('btn-mob-dismiss-landscape')?.addEventListener('click', () => {
        this._landscapePromptDismissed = true;
        const p = document.getElementById('mobile-landscape-prompt');
        if (p) {
          p.classList.add('hidden');
          p.style.display = 'none';
        }
      });

      document.getElementById('btn-mob-search')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const existing = document.getElementById('mobile-quick-popover');
        if (existing?.getAttribute('data-kind') === 'search') {
          existing.remove();
          return;
        }
        closeOverlays();
        const pop = document.createElement('div');
        pop.id = 'mobile-quick-popover';
        pop.setAttribute('data-kind', 'search');
        pop.style.cssText = 'position:absolute;top:48px;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));background:var(--bg-secondary);border:1px solid var(--border-color);border-radius:10px;padding:8px;box-shadow:var(--shadow-lg);z-index:96;display:flex;flex-direction:column;gap:6px;';
        pop.innerHTML = `
          <input type="text" id="mob-search-inp" placeholder="Cari perangkat, IP, VLAN..." autocomplete="off"
                 style="width:100%;padding:6px 10px;border-radius:6px;border:1px solid var(--border-color);background:var(--bg-primary);color:var(--text-primary);font-size:12px;">
          <div id="mob-search-res" style="max-height:170px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
        `;
        document.getElementById('map-viewport')?.appendChild(pop);
        const inp = pop.querySelector('#mob-search-inp');
        const resBox = pop.querySelector('#mob-search-res');
        const renderHits = (q) => {
          const hits = this.searchEngine?.searchDevices?.(q, { browseWhenEmpty: true, limit: 8 }) || [];
          resBox.innerHTML = hits.length === 0
            ? '<div style="font-size:11px;color:var(--text-muted);padding:4px;">Tidak ada hasil</div>'
            : hits.map((d) => `<button type="button" class="btn btn-secondary btn-sm mob-search-hit" data-id="${d.id}" style="justify-content:space-between;font-size:11px;padding:5px 8px;"><span>${d.name}</span><span style="opacity:0.7;font-family:var(--font-mono);">${d.network?.ip || d.type}</span></button>`).join('');
          resBox.querySelectorAll('.mob-search-hit').forEach((b) => {
            b.addEventListener('click', () => {
              const id = b.getAttribute('data-id');
              const dev = this.deviceManager?.getDeviceById(id);
              if (dev) {
                this.deviceManager.selectDevice(id);
                if (stateManager.getViewMode() === '3d') {
                  this.map3DEngine?.focusOnDevice(id);
                } else {
                  this.viewportNavigator?.focusOnDevice(dev);
                }
              }
              pop.remove();
            });
          });
        };
        inp.addEventListener('input', () => renderHits(inp.value));
        renderHits('');
        setTimeout(() => inp.focus(), 20);
      });

      document.getElementById('btn-mob-menu')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const existing = document.getElementById('mobile-quick-popover');
        if (existing?.getAttribute('data-kind') === 'menu') {
          existing.remove();
          return;
        }
        closeOverlays();
        const pop = document.createElement('div');
        pop.id = 'mobile-quick-popover';
        pop.setAttribute('data-kind', 'menu');
        pop.style.cssText = 'position:absolute;top:48px;right:10px;width:min(260px,calc(100vw - 20px));max-height:calc(100dvh - 64px);overflow-y:auto;background:var(--bg-secondary);border:1px solid var(--border-color);border-radius:10px;padding:6px;box-shadow:var(--shadow-lg);z-index:96;display:grid;grid-template-columns:1fr;gap:4px;';
        const actions = [
          { id: 'mob-act-3d-nav', label: 'Buka Bar Navigasi 3D', fn: () => { if (stateManager.getViewMode() !== '3d') stateManager.setViewMode('3d'); this.setMobileDockMinimized(false); this.set3DControlsMinimized?.(false); } },
          { id: 'mob-act-teknisi', label: 'Mode Teknisi (Roblox Mobile)', fn: () => { if (stateManager.getViewMode() !== '3d') stateManager.setViewMode('3d'); setTimeout(() => this.map3DEngine?.setAvatarMode(true, { perspective: 'tpp' }), 40); } },
          { id: 'mob-act-fpp', label: 'Mode FPP (Kamera Orang Pertama)', fn: () => { if (stateManager.getViewMode() !== '3d') stateManager.setViewMode('3d'); setTimeout(() => this.map3DEngine?.setAvatarMode(true, { perspective: 'fpp' }), 40); } },
          { id: 'mob-act-xray', label: this.map3DEngine?.buildingXrayMode ? 'Matikan X-Ray Gedung' : 'Aktifkan X-Ray Gedung', fn: () => { if (stateManager.getViewMode() !== '3d') stateManager.setViewMode('3d'); setTimeout(() => this.map3DEngine?.toggleBuildingXrayMode?.(), 40); } },
          { id: 'mob-act-jobsheet', label: 'Jobsheet Praktikum SMK', fn: () => this.jobsheetPanel?.show?.('catalog') },
          { id: 'mob-act-shortcuts', label: 'Panduan Kontrol (?)', fn: () => this.onboardingModal?.showShortcuts?.() },
          { id: 'mob-act-lock-rooms', label: this.map3DEngine?.roomsLocked ? 'Buka Kunci Ruangan 3D' : 'Kunci Semua Ruangan 3D', fn: () => this.map3DEngine?.toggleRoomsLocked?.() },
          { id: 'mob-act-rooms3d', label: 'Ruangan & Gedung 3D (.GLB)', fn: () => this.room3DModal?.show() },
          { id: 'mob-act-obj3d', label: 'Studio Objek 3D', fn: () => this.object3DModal?.show() },
          { id: 'mob-act-dev3d', label: 'Model 3D Perangkat', fn: () => this.device3DModelModal?.show() },
          { id: 'mob-act-topo', label: 'Diagram Topologi', fn: () => this.topologyModal?.show() },
          { id: 'mob-act-ip', label: 'Tabel IP & VLAN', fn: () => this.ipVlanModal?.show() },
          { id: 'mob-act-proj', label: 'Kelola Proyek', fn: () => this.projectModal?.show() },
          { id: 'mob-act-export', label: 'Ekspor (JSON / PNG / PDF)', fn: () => this.exportModal?.show() },
          { id: 'mob-act-scale', label: 'Kalibrasi Skala Peta', fn: () => this.mapScaleModal?.show() },
          { id: 'mob-act-fit', label: 'Pas-kan Peta ke Layar (Fit)', fn: () => { if (stateManager.getViewMode() === '3d') this.map3DEngine?.zoomExtents(); else this.mapEngine?.interactions?.fitToScreen(24); } },
          { id: 'mob-act-theme', label: 'Ganti Tema (Terang / Gelap)', fn: () => this.toolbar?.toggleTheme() },
          { id: 'mob-act-pwa', label: 'Install Aplikasi (PWA)', fn: () => this.triggerPwaInstall() },
          { id: 'mob-act-hide-nav', label: 'Sembunyikan Navbar Atas', fn: () => this.setMobileDockMinimized(true) }
        ];
        pop.innerHTML = actions.map((a) => `<button type="button" class="navbar-dropdown-item" id="${a.id}" style="font-size:11.5px;padding:7px 9px;">${a.label}</button>`).join('');
        document.getElementById('map-viewport')?.appendChild(pop);
        actions.forEach((a) => {
          pop.querySelector(`#${a.id}`)?.addEventListener('click', () => {
            pop.remove();
            a.fn();
          });
        });
      });

      document.getElementById('map-viewport')?.addEventListener('pointerdown', (ev) => {
        if (!document.body.classList.contains('is-mobile-touch')) return;
        const target = ev.target;
        if (!target.closest?.('#mobile-quick-popover') && !target.closest?.('#mobile-fs-dock')) {
          closeOverlays();
        }
        if (!target.closest?.('.sidebar') && !target.closest?.('#btn-mob-left-drawer') && !target.closest?.('#btn-mob-right-drawer') && !target.closest?.('#btn-toggle-left-sidebar') && !target.closest?.('#btn-toggle-right-sidebar') && !target.closest?.('#btn-mob-show-dock') && !target.closest?.('#btn-mob-hide-navbar')) {
          if (stateManager.getState().ui.leftSidebarOpen) stateManager.toggleSidebar('left', false);
          if (stateManager.getState().ui.rightSidebarOpen) stateManager.toggleSidebar('right', false);
        }
      });

      const syncDockButtons = () => {
        const curView = stateManager.getViewMode();
        const curMode = stateManager.getMode();
        document.querySelectorAll('[data-mob-view]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-mob-view') === curView);
        });
        document.querySelectorAll('[data-mob-mode]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-mob-mode') === curMode);
        });
        const rotBtn = document.getElementById('btn-mob-rotate-sel');
        if (rotBtn) rotBtn.style.display = curView === '3d' ? 'inline-flex' : 'none';
      };

      eventBus.on('viewmode:changed', syncDockButtons);
      eventBus.on('mode:changed', syncDockButtons);
      eventBus.on('ui:sidebar-toggled', ({ side, open }) => {
        if (side === 'left') document.getElementById('btn-mob-left-drawer')?.classList.toggle('active', Boolean(open));
        if (side === 'right') document.getElementById('btn-mob-right-drawer')?.classList.toggle('active', Boolean(open));
      });
      syncDockButtons();
    };

    bindMobileDock();
    applyMobileEnvironment(true);

    const onViewportChange = () => {
      applyMobileEnvironment(false);
      this.map3DEngine?.syncMobileRobloxControlsVisibility?.();
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', () => setTimeout(onViewportChange, 120));
  }

  /**
   * Pre-populate realistic sample network topology with devices & cable routes
   */
  seedSampleTopology() {
    // 1. Devices
    const sampleDevices = [
      {
        id: 'dev-core-router',
        name: 'Main Core Router',
        type: 'main-router',
        category: 'core',
        brand: 'MikroTik',
        model: 'CCR2004-16G-2S+',
        position: { x: 0.580, y: 0.185 },
        network: { ip: '192.168.1.1', mac: '48:8F:5A:11:22:33', subnet: '255.255.255.0', vlan: 1, hostname: 'rtr-core.campus.net' },
        status: 'online',
        location: 'Gedung Rektorat (NOC) Lt. 1',
        firmware: 'RouterOS v7.14',
        installedAt: '2026-01-15',
        notes: 'Main BGP & OSPF gateway kampus'
      },
      {
        id: 'dev-core-switch',
        name: 'Core Switch Backbone',
        type: 'core-switch',
        category: 'core',
        brand: 'Cisco',
        model: 'Catalyst 3850 48P',
        position: { x: 0.640, y: 0.225 },
        network: { ip: '192.168.1.2', mac: '00:26:0B:44:55:66', subnet: '255.255.255.0', vlan: 1, hostname: 'csw-noc-01' },
        status: 'online',
        location: 'Ruang Server NOC Rack 01',
        firmware: 'IOS-XE 16.12',
        installedAt: '2026-01-16',
        notes: 'Aggregation fiber link antar gedung'
      },
      {
        id: 'dev-server-db',
        name: 'Main Database Server',
        type: 'server',
        category: 'endDevice',
        brand: 'Dell',
        model: 'PowerEdge R450',
        position: { x: 0.690, y: 0.170 },
        network: { ip: '192.168.1.50', mac: 'D4:BE:D9:88:99:AA', subnet: '255.255.255.0', vlan: 10, hostname: 'db-master.campus.net' },
        status: 'online',
        location: 'Ruang Server NOC Rack 02',
        firmware: 'Ubuntu Server 24.04',
        installedAt: '2026-02-01',
        notes: 'Basis data akademik & sistem informasi'
      },
      {
        id: 'dev-dist-gda',
        name: 'Dist Switch Gedung A',
        type: 'dist-switch',
        category: 'core',
        brand: 'Cisco',
        model: 'Catalyst 2960X',
        position: { x: 0.440, y: 0.195 },
        network: { ip: '192.168.10.1', mac: 'CC:D5:39:10:20:30', subnet: '255.255.255.0', vlan: 10, hostname: 'dsw-gda-lt1' },
        status: 'online',
        location: 'Gedung A (Barat Laut) Ruang Panel',
        firmware: '15.2(7)E',
        installedAt: '2026-02-10',
        notes: 'Uplink FO 10G ke Core Switch'
      },
      {
        id: 'dev-ap-gda',
        name: 'AP WiFi Gedung A',
        type: 'access-point',
        category: 'distribution',
        brand: 'Ubiquiti UniFi',
        model: 'U6-Pro',
        position: { x: 0.440, y: 0.345 },
        network: { ip: '192.168.10.15', mac: '74:83:C2:55:66:77', subnet: '255.255.255.0', vlan: 30, hostname: 'ap-gda-lobby' },
        status: 'online',
        location: 'Gedung Kelas A Sayap Selatan',
        firmware: 'UniFi 6.6.65',
        installedAt: '2026-02-12',
        wirelessCoverage: {
          enabled: true,
          radiusMeters: 28,
          color: '#537b8e',
          opacity: 0.18,
          hatch: true,
          band: 'dual-band',
          showLabel: true
        },
        notes: 'SSID: Campus-Staff & Campus-Student'
      },
      {
        id: 'dev-dist-gdb',
        name: 'Dist Switch Gedung B',
        type: 'dist-switch',
        category: 'core',
        brand: 'Ruijie',
        model: 'RG-NBS3100-24GT4SFP',
        position: { x: 0.915, y: 0.270 },
        network: { ip: '192.168.20.1', mac: '58:69:6C:AA:BB:CC', subnet: '255.255.255.0', vlan: 20, hostname: 'dsw-gdb-lt1' },
        status: 'online',
        location: 'Gedung B (Timur) R. Server Mini',
        firmware: 'RGOS 11.4',
        installedAt: '2026-02-15',
        notes: 'Distribusi lab komputer dan ruang dosen'
      },
      {
        id: 'dev-ap-outdoor',
        name: 'Outdoor AP Lapangan',
        type: 'access-point',
        category: 'distribution',
        brand: 'Ubiquiti UniFi',
        model: 'U6-Mesh Outdoor',
        position: { x: 0.230, y: 0.375 },
        network: { ip: '192.168.30.5', mac: '74:83:C2:11:44:88', subnet: '255.255.255.0', vlan: 30, hostname: 'ap-outdoor-field' },
        status: 'warning',
        location: 'Tiang Lampu Lapangan Basket Utama',
        firmware: 'UniFi 6.5.54',
        installedAt: '2026-03-01',
        wirelessCoverage: {
          enabled: true,
          radiusMeters: 45,
          color: '#06b6d4',
          opacity: 0.20,
          hatch: true,
          band: '2.4ghz',
          showLabel: true
        },
        notes: 'Peringatan: Redaman link nirkabel meningkat saat hujan'
      },
      {
        id: 'dev-cctv-gate',
        name: 'IP Camera Gerbang Utara',
        type: 'cctv',
        category: 'endDevice',
        brand: 'Hikvision',
        model: 'DS-2CD2043G2-I',
        position: { x: 0.640, y: 0.065 },
        network: { ip: '192.168.100.11', mac: 'C8:02:8F:99:88:77', subnet: '255.255.255.0', vlan: 100, hostname: 'cam-main-gate' },
        status: 'online',
        location: 'Pos Satpam Gerbang Utara',
        firmware: 'V5.7.13',
        installedAt: '2026-03-05',
        notes: 'Resolusi 4MP, H.265+, IR 30m'
      }
    ];

    sampleDevices.forEach((dev) => {
      this.deviceManager.addDevice(dev);
    });

    // 2. Cables / Connections
    const sampleCables = [
      {
        id: 'cab-uplink-rtr-csw',
        name: 'Uplink Router -> Core Switch',
        source: 'dev-core-router',
        destination: 'dev-core-switch',
        type: 'fiber',
        cableCategory: 'fiber-sm',
        status: 'active',
        route: [],
        details: {
          fiberCoreCount: 2,
          fiberActiveCores: 'Core 1-2 (Rx/Tx 10G SFP+)',
          connectorSource: 'LC/UPC',
          connectorDest: 'LC/UPC',
          wavelength: '1310/1550nm (OS2)',
          tubeColor: 'Biru (Tube 1)'
        },
        notes: 'Direct 10G SFP+ DAC / FO patchcord NOC'
      },
      {
        id: 'cab-bb-csw-gda',
        name: 'Backbone FO NOC -> Gedung A',
        source: 'dev-core-switch',
        destination: 'dev-dist-gda',
        type: 'fiber',
        cableCategory: 'fiber-sm',
        status: 'active',
        route: [
          { x: 0.620, y: 0.125 },
          { x: 0.535, y: 0.125 }
        ],
        details: {
          fiberCoreCount: 12,
          fiberActiveCores: 'Core 1-2: Uplink 10G, Core 3-4: Spare',
          connectorSource: 'LC/UPC',
          connectorDest: 'LC/UPC',
          wavelength: '1310/1550nm (OS2)',
          tubeColor: 'Biru (Tube 1)'
        },
        notes: 'Jalur ducting bawah tanah via Manhole 2'
      },
      {
        id: 'cab-bb-csw-gdb',
        name: 'Backbone FO NOC -> Gedung B',
        source: 'dev-core-switch',
        destination: 'dev-dist-gdb',
        type: 'fiber',
        cableCategory: 'fiber-sm',
        status: 'active',
        route: [
          { x: 0.720, y: 0.120 },
          { x: 0.790, y: 0.200 },
          { x: 0.810, y: 0.270 }
        ],
        details: {
          fiberCoreCount: 24,
          fiberActiveCores: 'Core 1-2: Uplink 10G, Core 3-6: VLAN Lab, Core 7-12: Spare',
          connectorSource: 'SC/UPC',
          connectorDest: 'SC/UPC',
          wavelength: '1310/1550nm (OS2)',
          tubeColor: 'Oranye (Tube 2)'
        },
        notes: 'Jalur kabel tray luar ruangan via Gedung B'
      },
      {
        id: 'cab-srv-db',
        name: 'Link Server Database',
        source: 'dev-core-switch',
        destination: 'dev-server-db',
        type: 'ethernet',
        cableCategory: 'cat6a',
        status: 'active',
        route: [],
        details: {
          shielding: 'S/FTP',
          wiringStandard: 'T568B',
          maxBandwidth: '10 Gbps',
          poeSupport: 'none',
          portSource: 'Te1/0/48 (Core)',
          portDestination: 'eno1 (Dell R450)',
          jacketType: 'lszh'
        },
        notes: 'Kabel Cat6A Shielded dalam Rack NOC'
      },
      {
        id: 'cab-ap-gda',
        name: 'PoE AP Lobby Gedung A',
        source: 'dev-dist-gda',
        destination: 'dev-ap-gda',
        type: 'ethernet',
        cableCategory: 'cat6',
        status: 'active',
        route: [
          { x: 0.405, y: 0.255 }
        ],
        details: {
          shielding: 'U/UTP',
          wiringStandard: 'T568B',
          maxBandwidth: '1 Gbps',
          poeSupport: 'poe+',
          portSource: 'Gi1/0/12 (PoE+ 30W)',
          portDestination: 'eth0 (U6-Pro)',
          jacketType: 'indoor-pvc'
        },
        notes: 'Plafon lantai 1 Gedung A'
      },
      {
        id: 'cab-wireless-field',
        name: 'Wireless PtP Link Lapangan',
        source: 'dev-dist-gdb',
        destination: 'dev-ap-outdoor',
        type: 'wireless',
        cableCategory: 'wireless-link',
        status: 'maintenance',
        route: [],
        details: {
          frequency: '5 GHz',
          channelWidth: '40 MHz',
          signalRssi: '-55 dBm'
        },
        notes: 'Link nirkabel frekuensi 5 GHz antartiang'
      },
      {
        id: 'cab-cctv-gate',
        name: 'Jalur Kabel CCTV Gerbang',
        source: 'dev-core-switch',
        destination: 'dev-cctv-gate',
        type: 'coaxial',
        cableCategory: 'coaxial',
        status: 'active',
        route: [
          { x: 0.660, y: 0.115 }
        ],
        details: {
          coaxType: 'RG-6',
          impedance: '75 Ohm',
          coaxConnector: 'BNC Compression',
          isSiamese: true
        },
        notes: 'Jalur tepi jalan utama menuju gerbang utara'
      }
    ];

    sampleCables.forEach((cab) => {
      this.cableManager.addConnection(cab);
    });
  }
}

// Bootstrap application once DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  const app = new NetMapApp();
  app.init().catch(console.error);

  // Expose to window for debugging and inspection if needed
  window.__netmap = app;
});
