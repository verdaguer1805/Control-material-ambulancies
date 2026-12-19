import React, { useMemo, useState } from "react";
import AppUpdateNotice from './AppUpdateNotice.jsx';
import ChecklistPendingNotice from './ChecklistPendingNotice.jsx';
import ChecklistDailyReminder from './ChecklistDailyReminder.jsx';
import ReplenishmentPanel from './ReplenishmentPanel.jsx';
import SupervisorConsumptionReview from './SupervisorConsumptionReview.jsx';
import {replenishmentGroups,boundedReplenishment} from './replenishment.mjs';
import {isReportsOnlyAccess,canReadAllReportZones,adminAccessLabel,canCorrectConsumption,canReadSystemStatus,canReadInoperability,hasLotManagement,canManageDevices,managementLots} from './admin-report-access.mjs';
import {adminEventActor,fetchNamedDeviceHistory} from './admin-identity.mjs';
import {canViewDevices,isSupervisorDeviceView,deviceListRpc,supervisorDeviceRows} from './supervisor-device-view.mjs';
import {canUnitDeclareInoperability} from './unit-operability.mjs';
import { stockEntryQuantity } from "./stock-entry-quantity.mjs";
import { reportUnitVisible, filterReportUnits } from "./report-unit-visibility.mjs";
import { reportUnitPopulation } from "./report-unit-population.mjs";
import { reportUnitReinforcement } from "./report-unit-reinforcement.mjs";
import { supervisorDraft, appendSupervisorConsumption, readSupervisorUnsent, saveSupervisorUnsent, clearSupervisorUnsent } from "./supervisor-consumption.mjs";
import { confirmedDeviceAuthorization } from "./device-authorization.mjs";
import { correctionService, tsnuCorrectionRows, consumptionCorrectionRequest } from "./consumption-correction-service.mjs";
import { cachedDeviceCanQueue } from "./device-auth-continuity.mjs";
import { AUTH_IDENTITY_KEY, authDiagnosticLabel, readAuthDiagnostic, recordAuthDiagnostic, rememberAuthorizedIdentity, resolveAuthDiagnostic } from "./auth-session-diagnostic.mjs";
import { forgetRecoverySession, rememberRecoverySession } from "./device-session-recovery.mjs";
import { accessAttemptMessage } from "./access-attempt-message.mjs";
import { classifyPendingRecords, pendingUnitsLabel } from "./device-pending-authorization.mjs";
import { isRecoverableGuardSyncError, syncPendingIndependently } from "./pending-sync.mjs";
import { requestConsumptionRpc, CONSUMPTION_WAIT_MS, CONSUMPTION_RETRY_MESSAGE, isConsumptionTransportError } from './consumption-request.mjs';
import { createScopedReadCache } from './scoped-read-cache.mjs';
import { isolateGuardPending, recoverGuardPendingTransaction } from "./guard-pending-recovery.mjs";
import { databaseCapacity } from "./database-capacity.mjs";
import UnitSelector from "./UnitSelector.jsx";
import {AUDITOR_MODE_KEY,auditorReportRecords} from './auditor-client.mjs';
import {unitProfileTransitionIssue,unsentSelectedMaterials,returnFromAuditorSetup,commitVerifiedAuditorRoute} from './mobile-profile-local.mjs';
import {MOBILE_PROFILE_TRANSITION_KEY,readMobileProfileTransition} from './mobile-profile-transition.mjs';
const AuditorPortal=React.lazy(()=>import('./AuditorPortal.jsx'));
const AuditorManager=React.lazy(()=>import('./AuditorManager.jsx'));
const UnitOperability=React.lazy(()=>import('./UnitOperability.jsx'));
const UnitOperabilityReport=React.lazy(()=>import('./UnitOperabilityReport.jsx'));
import { GUARD_HANDOFF_KEY, restoreGuardRecord, attachRecoveryToPendingRecord, guardSaveRequest, recoveryErrorMessage } from "./guard-recovery-client.mjs";
import { UNIT_CHECKLIST_KEY, TSU_CHECKLISTS, TSNU_UNITS, unitUsesWarehouse, validateUnitChecklist, readUnitChecklist, deviceServiceLabel, filterManagedDevices, managedDeviceZone, tsnuWarehouse } from "./unit-checklist-config.mjs";
import { defaultMaterialVisibility, materialVisibilityFromRows, readMaterialVisibility, saveMaterialVisibility } from "./material-visibility.mjs";
import { readSvbVehicleAssignment, writeSvbVehicleAssignment } from "./svb-vehicle-assignment.mjs";
import { compareMaterialLabels } from "./material-order.mjs";
import { materialDisplayName } from "./material-display.mjs";
import { tsnuChecklistLabel } from './tsnu-checklist-catalog.mjs';
import { madridDateTime, mapReportRecords, supervisorReportEvents } from "./report-datetime.mjs";
import { colorChecklistReportRows, checklistReportWidths, addChecklistIncidentDetails, withMissingChecklists, vehicleAuditReport, checklistReportZoneNames, checklistReportZoneState } from "./checklist-report-format.mjs";
import {svbIncidentNote} from '../public/checklists/svb-incident-notes.js';
import {withChecklistNote} from './checklist-observation.mjs';
import { svbAssignedGuard } from "./svb-guard-window.mjs";
import {isBpUnit} from './bp-operational.mjs';
import {combinedTsuChecklists} from './tsu-checklist-report.mjs';
const ChecklistDemo = React.lazy(() => import("./ChecklistDemo.jsx"));
const ChecklistReference = React.lazy(() => import("./ChecklistReference.jsx"));
const BpUnitChecklist = React.lazy(() => import('./BpUnitChecklist.jsx'));
const SlUnitChecklist = React.lazy(() => import('./SlUnitChecklist.jsx'));
const VirUnitChecklist = React.lazy(() => import('./VirUnitChecklist.jsx'));
import { tsnuReportedItemLabel } from './tsnu-checklist-catalog.mjs';
const VehicleAudit = React.lazy(() => import("./VehicleAudit.jsx"));
import { createRoot } from "react-dom/client";
import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";
import { DEFAULT_STOCK_LOT, DEFAULT_STOCK_ZONE, getWarehouseScope, canAccessWarehouseScope, canManageWarehouseMinimums } from "./warehouse-config.mjs";
import FALCK_PDF_LOGO from './assets/falck-symbol-2026.png?inline';
import {
  UNITS,
  SUPERVISIONS,
  LOTS,
  MATERIALS,
  CRITICAL_KEYWORDS,
  SUPERVISOR_ONLY_MATERIALS,
} from "./data";
import {
  ensureAnonymousSession,
  hasSupabaseConnection,
  supabase,
} from "./supabase";
import "./styles.css";
import "./overrides.css";
import "./material-selection.css";
import "./stock-demo.css";
import "./guard.css";
import "./device-security.css";
import "./consumption-corrections.css";
import './admin-report-actions.css';
import './falck-brand.css';
const KEY = {
  unit: "cma_unit",
  lot: "cma_lot",
  shift: "cma_shift_start",
  records: "cma_records",
};
const DEVICE_AUTH_CACHE = "cma_device_authorization_v1";
const MATERIAL_LABELS = {
  "Bolsas de residuos GII": "Bosses GII (paquete)",
  "Pilas AA": "Pilas AA (unidades)",
  "Pilas AAA": "Pilas AAA (unidades)",
  "Pilas CR123": "Pila CR2032 (unidades)",
  "Parches monitorización schiller": "Electrodos de monitorización (bolsas)",
  "Parches dea tsnu": "Parches DEA TSNU",
  "Pañuelos de papel (caja)": "Pañuelos de papel (cajas)",
  "Bolsas de basura negras": "Bolsas de basura (paquete)",
  "Bolsas de objetos personales SEM grandes": "Bolsas de objetos personales SEM grandes (unidad)",
  "Bolsas de objetos personales SEM pequeñas": "Bolsas de objetos personales SEM pequeñas (unidad)",
  "Empapador": "Empapador (unidad)",
  "Lancetas (caja)": "Lancetas (unidades)",
  "Malla capelina para cabeza": "Malla capelina para cabeza (Tubigrip)",
  "Mantas de un solo uso": "Mantas de un solo uso (unidad)",
  "Sábanas de un solo uso": "Sabanas de un solo uso (unidad)",
  "Guantes S (caja)": "Guantes S (cajas)",
  "Guantes M (caja)": "Guantes M (cajas)",
  "Guantes L (caja)": "Guantes L (cajas)",
  "Guantes XL (caja)": "Guantes XL (cajas)",
  "Celulosa cortada": "Celulosa precortada (unidades)",
  "Tiras reactivas": "Tiras reactivas (botes)",
};
const materialLabel = (material) => materialDisplayName(MATERIAL_LABELS[material] || material);
const isTsnuMaterial = (material) =>
  !/^Parches schiller /i.test(material) &&
  !/^Parches monitorización schiller$/i.test(material);
const DEFAULT_MATERIAL_VISIBILITY = defaultMaterialVisibility(MATERIALS, SUPERVISOR_ONLY_MATERIALS);
const storedWorkerMaterialScope = () => {
  const savedUnit = localStorage.getItem(KEY.unit) || "";
  const savedLot = localStorage.getItem(KEY.lot) || "Lot 5 · Girona - Alt Maresme";
  const savedConfig = readUnitChecklist(localStorage, savedUnit, savedLot);
  return { lot: savedLot, zone: savedConfig.zone || unitZone(savedUnit) };
};
// El stock utiliza la lista completa que puede registrar Material supervisor.
const STOCK_DEMO_MATERIALS = [...MATERIALS].sort((a, b) =>
  compareMaterialLabels(a, b, materialLabel),
);
const stockLevel = (values = {}, defaultQuantity = 0) =>
  Object.fromEntries(
    STOCK_DEMO_MATERIALS.map((material) => [
      material,
      values[material] ?? defaultQuantity,
    ]),
  );
const nowParts = () => {
  const d = new Date(),
    p = (n) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
};
const guardState = (u, shift, now = new Date()) => {
  const p = (n) => String(n).padStart(2, "0"),
    makeCode = (d) => `${p(d.getDate())}${p(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}`,
    makeDate = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (isSupervisorMaterial(u)) {
    const start = new Date(now), end = new Date(now);
    // Las retiradas de Material Supervisor no siguen el turno de una unidad:
    // se registran siempre por día natural.
    start.setHours(0, 0, 0, 0);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 1);
    return { active: true, start, end, code: makeCode(start), date: makeDate(start), label: "00:00–24:00" };
  }
  if (!/^(07|08|09):00$/.test(shift || ""))
    return { active: false, reason: "Falta configurar la hora de inicio de guardia" };
  const hour = Number(shift.slice(0, 2)), start = new Date(now);
  start.setHours(hour, 0, 0, 0);
  if (hour !== 9 && now < start) start.setDate(start.getDate() - 1);
  const end = new Date(start);
  if (hour === 9) end.setHours(21, 0, 0, 0);
  else end.setDate(end.getDate() + 1);
  if (hour === 9 && (now < start || now >= end))
    return { active: false, start, end, reason: "Fuera del horario de guardia (09:00–21:00)" };
  return { active: now >= start && now < end, start, end, code: makeCode(start), date: makeDate(start), label: `${shift}–${hour === 9 ? "21:00" : shift}` };
};
const isSupervisorMaterial = (u) =>
  /^SUPERVISOR_/i.test(String(u || "")) ||
  /^Material supervisor(?:\s*·|$)/i.test(String(u || ""));
const supervisorZone = (u) =>
  u.replace("SUPERVISOR_", "").charAt(0) +
  u.replace("SUPERVISOR_", "").slice(1).toLowerCase();
const compareUnits = (a, b) =>
  String(a || "").localeCompare(String(b || ""), "es", { numeric: true, sensitivity: "base" });
const reportDateKey = (value) => {
  const text = String(value || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return text.split("/").reverse().join("-");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return text;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const sortUnits = (units) =>
  Object.keys(units).sort((a, b) =>
    isSupervisorMaterial(a)
      ? 1
      : isSupervisorMaterial(b)
        ? -1
        : units[a].localeCompare(units[b]),
  );
const unitZone = (u) =>
  isSupervisorMaterial(u)
    ? supervisorZone(u)
    : Object.keys(SUPERVISIONS).find((z) =>
        Object.hasOwn(SUPERVISIONS[z], u),
      ) || "";
const recordZone = (r) => {
  if(r.origin==='Auditor')return r.zone || '';
  const match = /^Material supervisor · (.+)$/i.exec(r.unit);
  if (!match) return unitZone(r.unit);
  const zone = match[1].trim();
  return (
    Object.keys(SUPERVISIONS).find(
      (name) => name.toLowerCase() === zone.toLowerCase(),
    ) || zone
  );
};
const displayUnit = (u) =>
  isSupervisorMaterial(u) ? `Material Supervisor · ${supervisorZone(u)}` : u;
const unitWarehouse = (u) =>
  !unitUsesWarehouse(u)
    ? ""
    : isSupervisorMaterial(u)
    ? supervisorZone(u)
    : Object.values(SUPERVISIONS).find((units) => Object.hasOwn(units, u))?.[
        u
      ] || "";
const reportWarehouse = (w) =>
  String(w || "Sin almacén").replace(/^Supervisi\u00f3\s+/, "");
const getRecords = () => JSON.parse(localStorage.getItem(KEY.records) || "[]");
const saveRecords = (v) => localStorage.setItem(KEY.records, JSON.stringify(v));
const isCritical = (name) => {
  const n = name.toLowerCase();
  return CRITICAL_KEYWORDS.some((k) => n.includes(k));
};
const aggregate = (r) => {
  const o = {};
  (r.entries || []).forEach((e) =>
    Object.entries(e.materials || {}).forEach(
      ([m, n]) => (o[m] = (o[m] || 0) + Number(n)),
    ),
  );
  return o;
};
const recordCritical = (r) => Object.keys(aggregate(r)).some(isCritical);
const currentMode = () =>
  location.hash === "#admin" ||
  new URLSearchParams(location.search).get("panel") === "admin"
    ? "admin"
    : "worker";
function App() {
  const [mode, setMode] = useState(
      currentMode,
    ),
    [unit, setUnit] = useState(localStorage.getItem(KEY.unit) || ""),
    [lot, setLot] = useState(
      localStorage.getItem(KEY.lot) || "Lot 5 · Girona - Alt Maresme",
    ),
    [pinInput, setPinInput] = useState(""),
    [adminOk, setAdminOk] = useState(false),
    [adminAccess, setAdminAccess] = useState(null),
    [accessCodesOpen, setAccessCodesOpen] = useState(false),
    [svbVehicleChangeOpen, setSvbVehicleChangeOpen] = useState(false),
    [svbVehicleNewLabel, setSvbVehicleNewLabel] = useState(""),
    [accessCodesOwnerKey, setAccessCodesOwnerKey] = useState(""),
    [accessCodesVisible, setAccessCodesVisible] = useState(false),
    [accessCodesLoading, setAccessCodesLoading] = useState(false),
    [accessCodesError, setAccessCodesError] = useState(""),
    [accessCodesDraft, setAccessCodesDraft] = useState({
      owner: "", logistics: "", olot: "", figueres: "", blanes: "", girona: "",
    }),
    [incident, setIncident] = useState(""),
    [incidentConfirmed, setIncidentConfirmed] = useState(false),
    [search, setSearch] = useState(""),
    [quantities, setQuantities] = useState({}),
    [supervisorReview,setSupervisorReview] = useState(null),
    [clock, setClock] = useState(nowParts()),
    [records, setRecords] = useState(getRecords()),
    [deviceAuth, setDeviceAuth] = useState({
      checked: false,
      enforcement: false,
      authorized: false,
      unit: "",
      version: 0,
    }),
    [deviceActivationOpen, setDeviceActivationOpen] = useState(false),
    [deviceActivationCode, setDeviceActivationCode] = useState(""),
    [deviceAuthLoading, setDeviceAuthLoading] = useState(false),
    [deviceReplacementOpen, setDeviceReplacementOpen] = useState(false),
    [deviceReplacementCount, setDeviceReplacementCount] = useState(0),
    [deviceReplacementUnitInput, setDeviceReplacementUnitInput] = useState(""),
    [deviceManagerOpen, setDeviceManagerOpen] = useState(false),
    [deviceManagerLoading, setDeviceManagerLoading] = useState(false),
    [authorizedDevices, setAuthorizedDevices] = useState([]),
    [deviceAudit, setDeviceAudit] = useState([]),
    [deviceAuditOpen, setDeviceAuditOpen] = useState(false),
    [deviceServiceFilter, setDeviceServiceFilter] = useState('all'),
    [deviceLotFilter, setDeviceLotFilter] = useState(''),
    [deviceZoneFilter, setDeviceZoneFilter] = useState(''),
    [showRevokedDevices, setShowRevokedDevices] = useState(false),
    [adminRecords, setAdminRecords] = useState([]),
    [adminLoaded, setAdminLoaded] = useState(false),
    [reportLoading, setReportLoading] = useState(false),
    [systemStatusOpen, setSystemStatusOpen] = useState(false),
    [systemStatusLoading, setSystemStatusLoading] = useState(false),
    [systemStatus, setSystemStatus] = useState(null),
    [duplicateOpen, setDuplicateOpen] = useState(false),
    [conflictOpen, setConflictOpen] = useState(false),
    [conflictRecordId, setConflictRecordId] = useState(""),
    [conflictNewId, setConflictNewId] = useState(""),
    [missingIncidentOpen, setMissingIncidentOpen] = useState(false),
    [invalidIncidentOpen, setInvalidIncidentOpen] = useState(false),
    [pinDeniedOpen, setPinDeniedOpen] = useState(false),
    [coverageEditOpen, setCoverageEditOpen] = useState(false),
    [coverageCheckingOpen, setCoverageCheckingOpen] = useState(false),
    [zeroGuardOpen, setZeroGuardOpen] = useState(false),
    [guardRecoveryBlocked, setGuardRecoveryBlocked] = useState(false),
    [guardRecoveryPinOpen, setGuardRecoveryPinOpen] = useState(false),
    [guardRecoveryPin, setGuardRecoveryPin] = useState(""),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState("draft"),
    sentScrollRef = React.useRef(null),
    loadedGuardRef = React.useRef(""),
    consumptionOperationRef = React.useRef(false),
    stockLoadSequence = React.useRef(0),
    materialVisibilitySequence = React.useRef(0),
    materialReadCache = React.useRef(null),
    deviceAuthSequence = React.useRef(0),
    [syncing, setSyncing] = useState(false),
    [exportOpen, setExportOpen] = useState(false),
    [inoperabilityReportOpen,setInoperabilityReportOpen] = useState(false),
    [exportLotOpen, setExportLotOpen] = useState(false),
    [exportLot, setExportLot] = useState("Lot 5 · Girona - Alt Maresme"),
    [exportZoneOpen, setExportZoneOpen] = useState(false),
    [exportZone, setExportZone] = useState(""),
    [exportFrom, setExportFrom] = useState(""),
    [exportTo, setExportTo] = useState(""),
    [correctionOpen, setCorrectionOpen] = useState(false),
    [correctionLoading, setCorrectionLoading] = useState(false),
    [correctionType, setCorrectionType] = useState("TSU"),
    [correctionLot, setCorrectionLot] = useState("Lot 5 · Girona - Alt Maresme"),
    [correctionZone, setCorrectionZone] = useState(""),
    [correctionDate, setCorrectionDate] = useState(nowParts().date),
    [correctionRows, setCorrectionRows] = useState([]),
    [correctionIncidentId, setCorrectionIncidentId] = useState(""),
    [correctionMaterial, setCorrectionMaterial] = useState(""),
    [correctionQuantity, setCorrectionQuantity] = useState(""),
    [correctionReason, setCorrectionReason] = useState("Error humano de marcaje"),
    [changeUnitOpen, setChangeUnitOpen] = useState(false),
    [changeUnitPin, setChangeUnitPin] = useState(""),
    [nextUnit, setNextUnit] = useState(""),
    [changeZone, setChangeZone] = useState(""),
    [changeLot, setChangeLot] = useState(""),
    [zoneOpen, setZoneOpen] = useState(false),
    [selectedZone, setSelectedZone] = useState(""),
    [selectedLot, setSelectedLot] = useState(""),
    [selectedShiftStart, setSelectedShiftStart] = useState(""),
    [selectedService, setSelectedService] = useState(""),
    [selectedChecklist, setSelectedChecklist] = useState(""),
    [selectedVehicle, setSelectedVehicle] = useState(""),
    [selectedWarehouse, setSelectedWarehouse] = useState(""),
    [assignmentAdminPin, setAssignmentAdminPin] = useState(""),
    [changeService, setChangeService] = useState(""),
    [changeChecklist, setChangeChecklist] = useState(""),
    [changeVehicle, setChangeVehicle] = useState(""),
    [changeWarehouse, setChangeWarehouse] = useState(""),
    [changeShiftStart, setChangeShiftStart] = useState(""),
    [shiftPickerOpen, setShiftPickerOpen] = useState(false),
    [shiftPickerTarget, setShiftPickerTarget] = useState(""),
    [editingRecord, setEditingRecord] = useState(null),
    [stockDemoOpen, setStockDemoOpen] = useState(false),
    [stockDemo, setStockDemo] = useState(() => ({ levels: {}, movements: [] })),
    [stockRemoteLoading, setStockRemoteLoading] = useState(false),
    [stockRemoteLoaded, setStockRemoteLoaded] = useState(false),
    [stockDemoLot, setStockDemoLot] = useState(DEFAULT_STOCK_LOT),
    [stockDemoZone, setStockDemoZone] = useState(DEFAULT_STOCK_ZONE),
    [stockDemoLocation, setStockDemoLocation] = useState(""),
    [stockInventorySearch, setStockInventorySearch] = useState(""),
    [stockDemoTarget, setStockDemoTarget] = useState(""),
    [stockPickerOpen, setStockPickerOpen] = useState(""),
    [stockPickerTarget, setStockPickerTarget] = useState(""),
    [stockPickerSearch, setStockPickerSearch] = useState(""),
    [stockPickerQuantities, setStockPickerQuantities] = useState({}),
    [stockInventoryEditOpen, setStockInventoryEditOpen] = useState(false),
    [stockInventoryTarget, setStockInventoryTarget] = useState(null),
    [stockInventoryEditSearch, setStockInventoryEditSearch] = useState(""),
    [stockInventoryDrafts, setStockInventoryDrafts] = useState({}),
    [stockInventoryOriginals, setStockInventoryOriginals] = useState({}),
    [stockInventorySaving, setStockInventorySaving] = useState(false),
    [stockMinimums, setStockMinimums] = useState({}),
    [stockPendingReplenishment, setStockPendingReplenishment] = useState({}),
    [stockMaterialTypes, setStockMaterialTypes] = useState({}),
    [materialVisibility, setMaterialVisibility] = useState(() => {
      const scope = storedWorkerMaterialScope();
      return readMaterialVisibility(localStorage, DEFAULT_MATERIAL_VISIBILITY, scope.lot, scope.zone);
    }),
    [stockMaterialTypeSaving, setStockMaterialTypeSaving] = useState(""),
    [stockMinimumBases, setStockMinimumBases] = useState({}),
    [stockSafetyPercentages, setStockSafetyPercentages] = useState({}),
    [stockMinimumOpen, setStockMinimumOpen] = useState(false),
    [stockMinimumSearch, setStockMinimumSearch] = useState(""),
    [stockMinimumDrafts, setStockMinimumDrafts] = useState({}),
    [stockMinimumOriginals, setStockMinimumOriginals] = useState({}),
    [stockReplenishmentOpen, setStockReplenishmentOpen] = useState(false),
    [stockHistoryOpen, setStockHistoryOpen] = useState(false),
    [stockHistoryLoading, setStockHistoryLoading] = useState(false),
    [stockHistoryMessage, setStockHistoryMessage] = useState(""),
    [stockHistoryFrom, setStockHistoryFrom] = useState(""),
    [stockHistoryTo, setStockHistoryTo] = useState(""),
    [stockHistoryDestination, setStockHistoryDestination] = useState(""),
    [guardTick, setGuardTick] = useState(Date.now());
  const stockScope = useMemo(() => getWarehouseScope(stockDemoLot, stockDemoZone), [stockDemoLot, stockDemoZone]);
  const stockScopeAllowed = adminOk && canAccessWarehouseScope(adminAccess, stockScope);
  // Compatibility aliases keep the existing shared layouts unchanged.
  const STOCK_DEMO_CENTRAL = stockScope?.centralLabel || "";
  const STOCK_DEMO_LOCATIONS = stockScope?.locations || [];
  const STOCK_REMOTE_IDS = stockScope?.remoteIds || {};
  React.useEffect(() => {
    ++stockLoadSequence.current;
    setStockRemoteLoaded(false);
    setStockRemoteLoading(false);
    setStockDemo({ levels: {}, movements: [] });
    setStockDemoLocation("");
    setStockDemoTarget(Object.entries(stockScope?.remoteIds || {}).find(([, id]) => id === stockScope.defaultTransferWarehouseId)?.[0] || stockScope?.locations[1] || "");
    setStockInventoryEditOpen(false);
    setStockInventoryTarget(null);
    setStockInventoryDrafts({});
    setStockInventoryOriginals({});
    setStockMinimumOpen(false);
    setStockPickerOpen("");
    setStockPickerTarget("");
    setStockPickerQuantities({});
    setStockReplenishmentOpen(false);
    setStockHistoryOpen(false);
    setStockHistoryDestination("");
    if (stockDemoOpen && stockScopeAllowed) loadRemoteStock();
    return () => { ++stockLoadSequence.current; };
  }, [stockScope, stockScopeAllowed, stockDemoOpen]);
  React.useEffect(() => {
    const h = () => {
      const next = currentMode();
      setMode(next);
      setPinInput("");
      setAdminOk(false);
      if (next === "admin") {
        setAdminRecords([]);
        setAdminLoaded(false);
      }
    };
    addEventListener("hashchange", h);
    return () => removeEventListener("hashchange", h);
  }, []);
  React.useEffect(() => {
    if (status !== "sent") return;
    const lockedY = sentScrollRef.current,
      keepPosition = () => {
        if (lockedY !== null && Math.abs(window.scrollY - lockedY) > 2)
          window.scrollTo(0, lockedY);
      };
    addEventListener("scroll", keepPosition, { passive: true });
    const timer = setTimeout(() => {
      removeEventListener("scroll", keepPosition);
      sentScrollRef.current = null;
      setStatus("draft");
      setSearch("");
      setTimeout(() => {
        const root = document.scrollingElement;
        if (root) root.scrollTop = 0;
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }, 20);
    }, 2000);
    return () => {
      removeEventListener("scroll", keepPosition);
      clearTimeout(timer);
    };
  }, [status]);
  React.useEffect(() => {
    const retry = () => syncPending();
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  }, []);
  React.useEffect(() => {
    materialReadCache.current ||= createScopedReadCache();
    materialReadCache.current.clear();
    const initialScope=storedWorkerMaterialScope();
    if(mode==='worker')setMaterialVisibility(readMaterialVisibility(localStorage,DEFAULT_MATERIAL_VISIBILITY,initialScope.lot,initialScope.zone));
    const refresh = () => {
      if (!navigator.onLine || document.hidden || mode !== "worker") return;
      const scope = storedWorkerMaterialScope();
      if (scope.lot && scope.zone) void loadMaterialVisibility(scope.lot, scope.zone);
    };
    refresh();
    addEventListener("online", refresh);
    addEventListener("focus", refresh);
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    // A visible foreground app eventually picks up remote configuration edits.
    // Focus/visibility/online bursts within this window share one read.
    const timer=setInterval(refresh,60000);
    return () => {
      materialVisibilitySequence.current++;
      materialReadCache.current.clear();
      clearInterval(timer);
      removeEventListener("online", refresh);
      removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mode, unit, lot, storedWorkerMaterialScope().zone]);
  React.useEffect(() => {
    const timer = setInterval(() => setGuardTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  React.useEffect(() => {
    if (mode !== "worker") return;
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!currentUnit) {
      void recoverTsnuAssignmentFromServer().then((recovered) => {
        if (!recovered)
          setDeviceAuth((current) => ({ ...current, checked: true }));
      });
      return () => { deviceAuthSequence.current++; };
    }
    refreshDeviceAuthorization(currentUnit);
    return () => { deviceAuthSequence.current++; };
  }, [unit, lot, mode]);
  React.useEffect(() => {
    if (mode !== "worker" || !deviceAuth.verificationPending) return;
    const retry = () => {
      if (navigator.onLine && document.visibilityState === "visible")
        void refreshDeviceAuthorization(localStorage.getItem(KEY.unit));
    };
    addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [mode, deviceAuth.verificationPending]);
  React.useEffect(() => {
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!currentUnit) return;
    const guard = guardState(currentUnit, localStorage.getItem(KEY.shift), new Date(guardTick));
    const guardKey = `${currentUnit}:${localStorage.getItem(KEY.shift) || "supervisor"}:${guard.active ? guard.code : "closed"}`;
    if (loadedGuardRef.current === guardKey) return;
    loadedGuardRef.current = guardKey;
    if (!guard.active) {
      setQuantities({});
      return;
    }
    // Durante toda la guardia se muestra el total acumulado que consta para la
    // unidad. El técnico puede revisarlo, aumentarlo o reducirlo; el siguiente
    // envío sustituye el total anterior y Supabase aplica solo la diferencia.
    const activeRecord = getRecords().find(
      (record) => record.unit === currentUnit && record.id === guard.code,
    );
    setQuantities(isSupervisorMaterial(currentUnit)
      ? activeRecord && !activeRecord.synced ? supervisorDraft(activeRecord) : readSupervisorUnsent(localStorage,localStorage.getItem(KEY.lot),currentUnit)
      : activeRecord ? aggregate(activeRecord) : {});
    setIncident(guard.code);
    setIncidentConfirmed(true);
    setEditingRecord(null);
    setClock({ date: guard.date, time: localStorage.getItem(KEY.shift) || "00:00" });
  }, [unit, guardTick]);
  const flash = (m, duration = 2000) => {
      setMessage(m);
      setTimeout(() => setMessage(""), duration);
    },
    duplicateIncident = () => {
      setIncident("");
      setIncidentConfirmed(false);
      setStatus("draft");
      setDuplicateOpen(true);
    },
    missingIncident = () => setMissingIncidentOpen(true),
    invalidIncident = () => {
      setIncidentConfirmed(false);
      setInvalidIncidentOpen(true);
    };
  async function recoverTsnuAssignmentFromServer() {
    const request = deviceAuthSequence.current;
    try {
      const session = await ensureAnonymousSession();
      const authorization = await supabase.rpc("get_device_authorization");
      if (authorization.error || authorization.data?.authorized !== true) return false;
      const remote = await supabase.rpc("get_my_tsnu_assignment");
      if (remote.error || !remote.data) return false;
      if (request !== deviceAuthSequence.current) return false;
      const assignment = remote.data;
      if (!assignment.unit || !assignment.lot || !assignment.zone || !assignment.warehouse_id ||
          assignment.unit !== authorization.data.unit || assignment.lot !== authorization.data.lot)
        return false;
      const restored = {
        service: "TSNU",
        checklist: "TSNU",
        unit: assignment.unit,
        lot: assignment.lot,
        zone: assignment.zone,
        shift: "",
        warehouse: assignment.warehouse || "",
        warehouseId: assignment.warehouse_id,
      };
      localStorage.setItem(UNIT_CHECKLIST_KEY, JSON.stringify(restored));
      localStorage.setItem(KEY.unit, assignment.unit);
      localStorage.setItem(KEY.lot, assignment.lot);
      localStorage.setItem(KEY.shift, "");
      const next = {
        checked: true,
        enforcement: Boolean(authorization.data.enforcement_enabled),
        authorized: true,
        unit: authorization.data.unit,
        lot: authorization.data.lot,
        version: Number(authorization.data.current_version || 0),
      };
      localStorage.setItem(DEVICE_AUTH_CACHE, JSON.stringify(next));
      rememberAuthorizedIdentity(localStorage, session.user?.id);
      setDeviceAuth(next);
      setLot(assignment.lot);
      setUnit(assignment.unit);
      return true;
    } catch {
      return false;
    }
  }
  async function refreshDeviceAuthorization(targetUnit = localStorage.getItem(KEY.unit), boundedConsumption = false) {
    if (!targetUnit) return false;
    const request = ++deviceAuthSequence.current;
    const targetLot = localStorage.getItem(KEY.lot) || lot;
    try {
      let session, data;
      if (boundedConsumption) {
        ({session, data} = await requestConsumptionRpc(supabase, ensureAnonymousSession, 'get_device_authorization'));
      } else {
        session = await ensureAnonymousSession();
        const result = await supabase.rpc('get_device_authorization');
        if (result.error) throw result.error;
        data = result.data;
      }
      if (request !== deviceAuthSequence.current) {
        if (boundedConsumption) throw new Error('CONSUMPTION_AUTH_RECHECK_REQUIRED');
        return false;
      }
      const authorized = confirmedDeviceAuthorization(data, displayUnit(targetUnit), targetLot);
      const next = {
        checked: true,
        enforcement: true,
        authorized,
        unit: data?.unit || "",
        lot: data?.lot || "",
        version: Number(data?.current_version || 0),
      };
      setDeviceAuth(next);
      if (authorized) {
        localStorage.setItem(DEVICE_AUTH_CACHE, JSON.stringify(next));
        rememberAuthorizedIdentity(localStorage, session.user?.id);
        void rememberRecoverySession(session).catch(() => {});
        resolveAuthDiagnostic(localStorage);
        const localConfig = readUnitChecklist(localStorage, targetUnit, targetLot);
        if (deviceServiceLabel(targetUnit, targetLot).startsWith("TSNU") && localConfig.service !== "TSNU")
          await recoverTsnuAssignmentFromServer();
      } else {
        if (localStorage.getItem(DEVICE_AUTH_CACHE) &&
            (readAuthDiagnostic(localStorage)?.reason !== "identity_changed" || readAuthDiagnostic(localStorage)?.resolvedAt))
          recordAuthDiagnostic(localStorage, "server_denied");
        localStorage.removeItem(DEVICE_AUTH_CACHE);
      }
      return next.authorized;
    } catch (error) {
      if (request !== deviceAuthSequence.current) {
        if (boundedConsumption) throw error;
        return false;
      }
      // A failed check is not a denied permission or a demo submission.
      // Preserve the draft and let the consumption caller release its lock.
      if (boundedConsumption && isConsumptionTransportError(error)) throw error;
      if (error?.code === "LOCAL_AUTH_SESSION_MISSING") {
        let cached;
        try { cached = JSON.parse(localStorage.getItem(DEVICE_AUTH_CACHE) || "null"); }
        catch { cached = null; }
        const knownDevice = cachedDeviceCanQueue(cached, displayUnit(targetUnit), targetLot);
        if (knownDevice) {
          setDeviceAuth({ ...cached, checked: true, verificationPending: true });
          return true;
        }
        setDeviceAuth({ checked: true, enforcement: true, authorized: false, unit: "", version: 0 });
        return false;
      }
      try {
        const cached = JSON.parse(localStorage.getItem(DEVICE_AUTH_CACHE) || "null");
        const cachedMatches = cachedDeviceCanQueue(cached, displayUnit(targetUnit), targetLot);
        setDeviceAuth({
          checked: true,
          enforcement: true,
          authorized: Boolean(cachedMatches),
          unit: cached?.unit || "",
          lot: cached?.lot || "",
          version: Number(cached?.version || 0),
        });
        return Boolean(cachedMatches);
      } catch {
        setDeviceAuth({ checked: true, enforcement: true, authorized: false, unit: "", version: 0 });
        return false;
      }
    }
  }
  async function activateThisDevice(replacementConfirmed = false) {
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!currentUnit) return flash("Primero asigna una unidad a este móvil");
    if (!/^\d{8,12}$/.test(deviceActivationCode))
      return flash("El código de activación debe tener entre 8 y 12 cifras");
    const targetLot = localStorage.getItem(KEY.lot) || lot;
    const pendingState = classifyPendingRecords(getRecords(), currentUnit, targetLot);
    if (pendingState.foreign.length) {
      return flash(
        `Hay consumos pendientes de ${pendingUnitsLabel(pendingState.foreign)}. No se borrarán. Autoriza primero esa unidad y sincronízalos antes de cambiar a ${displayUnit(currentUnit)}.`,
        7000,
      );
    }
    setDeviceAuthLoading(true);
    const request = ++deviceAuthSequence.current;
    try {
      const activationSession = await ensureAnonymousSession({ allowNewIdentity: true });
      if (!replacementConfirmed) {
        const preview = await supabase.rpc("get_device_activation_preview", {
          p_unit: displayUnit(currentUnit),
          p_lot: targetLot,
        });
        if (preview.error) throw preview.error;
        if (preview.data?.replacement_required) {
          setDeviceReplacementCount(Number(preview.data.active_devices_to_revoke || 1));
          setDeviceReplacementUnitInput("");
          setDeviceReplacementOpen(true);
          return;
        }
      }
      localStorage.setItem(GUARD_HANDOFF_KEY, JSON.stringify({unit:currentUnit,lot:localStorage.getItem(KEY.lot) || lot}));
      const { data, error } = await supabase.rpc("activate_device", {
        p_activation_code: deviceActivationCode,
        p_unit: displayUnit(currentUnit),
        p_lot: localStorage.getItem(KEY.lot) || lot,
      });
      if (error) throw error;
      if (data?.authorized === false && Number.isFinite(data?.retry_after_seconds)) {
        flash(accessAttemptMessage(data, "Código de activación incorrecto"), 5000);
        return;
      }
      if (!confirmedDeviceAuthorization(data, displayUnit(currentUnit), targetLot))
        throw new Error('DEVICE_AUTHORIZATION_NOT_CONFIRMED');
      if (pendingState.matching.length) localStorage.removeItem(GUARD_HANDOFF_KEY);
      else await prepareDeviceGuard(currentUnit);
      const verification = await supabase.rpc("get_device_authorization");
      if (verification.error) throw verification.error;
      if (request !== deviceAuthSequence.current ||
          localStorage.getItem(KEY.unit) !== currentUnit ||
          localStorage.getItem(KEY.lot) !== targetLot ||
          !confirmedDeviceAuthorization(verification.data, displayUnit(currentUnit), targetLot))
        throw new Error('DEVICE_AUTHORIZATION_NOT_CONFIRMED');
      const next = {
        checked: true,
        enforcement: Boolean(data?.enforcement_enabled),
        authorized: Boolean(data?.authorized),
        unit: data?.unit || displayUnit(currentUnit),
        lot: targetLot,
        version: Number(data?.current_version || 0),
      };
      setDeviceAuth(next);
      localStorage.setItem(DEVICE_AUTH_CACHE, JSON.stringify(next));
      rememberAuthorizedIdentity(localStorage, activationSession.user?.id);
      void rememberRecoverySession(activationSession).catch(() => {});
      resolveAuthDiagnostic(localStorage);
      // Los registros previos se conservan; nunca borramos consumos pendientes.
      setDeviceActivationCode("");
      setDeviceActivationOpen(false);
      setDeviceReplacementOpen(false);
      setDeviceReplacementUnitInput("");
      flash(
        pendingState.matching.length
          ? `Dispositivo autorizado. Se conservan ${pendingState.matching.length} consumos pendientes de ${displayUnit(currentUnit)}. Pulsa Sincronizar pendientes.`
          : "Dispositivo autorizado correctamente",
        pendingState.matching.length ? 7000 : 3000,
      );
    } catch (error) {
      const reason = String(error?.message || "");
      flash(
        reason.includes("LOCKED")
          ? "Demasiados intentos. Espera 15 minutos"
          : /INVALID_DEVICE_ACTIVATION_CODE/.test(reason) ? "Código de activación incorrecto"
          : reason === 'DEVICE_AUTHORIZATION_NOT_CONFIRMED' ? "No se ha podido confirmar la autorización. Revisa la conexión e inténtalo de nuevo." : recoveryErrorMessage(error),
        5000,
      );
    } finally {
      setDeviceAuthLoading(false);
    }
  }
  async function prepareDeviceGuard(targetUnit, boundedConsumption = false) {
    const targetLot=localStorage.getItem(KEY.lot) || lot;
    const targetConfig=readUnitChecklist(localStorage,targetUnit,targetLot);
    // VIR/G2/G3 mobiles are checklist-only and externally supplied.  They
    // must never enter the consumption-guard recovery path during activation;
    // keeping the handoff key out of this path also prevents the first
    // authorization from falling back to demo mode with a recovery warning.
    if(targetConfig.service==='TSNU' || targetConfig.checklist==='VIR' || !unitUsesWarehouse(targetUnit)) {
      localStorage.removeItem(GUARD_HANDOFF_KEY);
      return;
    }
    const guard=guardState(targetUnit,localStorage.getItem(KEY.shift));
    if(!guard.active) {localStorage.removeItem(GUARD_HANDOFF_KEY);return;}
    const args={p_unit:displayUnit(targetUnit),p_lot:targetLot,p_guard_code:guard.code,p_occurred_at:guard.start.toISOString()};
    let data;
    if (boundedConsumption) {
      ({data}=await requestConsumptionRpc(supabase,ensureAnonymousSession,'recover_guard_consumption',args));
    } else {
      await ensureAnonymousSession();
      const result=await supabase.rpc('recover_guard_consumption',args);
      if(result.error) throw result.error;
      data=result.data;
    }
    const context={unit:targetUnit,serverUnit:displayUnit(targetUnit),lot:targetLot,code:guard.code,start:guard.start.toISOString(),date:guard.date,time:isSupervisorMaterial(targetUnit)?'00:00':localStorage.getItem(KEY.shift),warehouse:unitWarehouse(targetUnit)};
    const currentRecords=getRecords();
    const hasPending=currentRecords.some(r=>r.unit===targetUnit && r.id===guard.code && !r.synced);
    const updated=hasPending ? attachRecoveryToPendingRecord(currentRecords,data,context) : restoreGuardRecord(currentRecords,data,context);
    saveRecords(updated);setRecords(updated);
    localStorage.removeItem(GUARD_HANDOFF_KEY);
  }
  const editDeadline = (record) => {
    const start = localStorage.getItem(KEY.shift);
    if (!/^(07|08|09):00$/.test(start || "")) return null;
    const original = new Date(`${record.date}T${record.time}`),
      deadline = new Date(original),
      hour = Number(start.slice(0, 2));
    deadline.setHours(hour, 0, 0, 0);
    if (original >= deadline) deadline.setDate(deadline.getDate() + 1);
    return deadline;
  };
  async function startEdit() {
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!currentUnit || isSupervisorMaterial(currentUnit))
      return flash("Esta opción solo está disponible para unidades");
    setCoverageCheckingOpen(true);
    const hasCoverage = await hasSupabaseConnection();
    setCoverageCheckingOpen(false);
    if (!hasCoverage) return showCoverageRequired();
    if (!/^\d{9}$/.test(incident.trim())) return invalidIncident();
    const record = getRecords().find(
      (r) => r.id === incident.trim() && r.unit === currentUnit,
    );
    if (!record)
      return flash("No se ha encontrado esta incidencia en este móvil");
    if (!record.synced)
      return flash("Primero sincroniza la incidencia antes de modificarla");
    const deadline = editDeadline(record);
    if (!deadline)
      return flash(
        "Configura la hora de inicio de guardia al asignar la unidad",
      );
    if (Date.now() > deadline.getTime())
      return flash("El plazo de modificación de esta incidencia ha terminado");
    const loaded = aggregate(record);
    if (!Object.keys(loaded).length)
      return flash("Esta incidencia no tiene material guardado para modificar");
    setQuantities(loaded);
    setIncident(record.id);
    setIncidentConfirmed(true);
    setEditingRecord(record.createdAt);
    setSearch("");
    setStatus("draft");
    flash("Incidencia cargada para modificar");
  }
  function correctPendingId() {
    const next = conflictNewId.replace(/\D/g, "").slice(0, 9);
    if (!/^\d{9}$/.test(next)) return invalidIncident();
    let list = getRecords(),
      record = list.find((r) => r.createdAt === conflictRecordId);
    if (!record) return flash("No se ha encontrado el registro pendiente");
    if (record.id === next) return flash("Introduce un ID diferente");
    if (
      list.some((r) => r !== record && r.id === next && r.unit === record.unit)
    )
      return flash("Este ID ya existe en este móvil");
    record.id = next;
    record.conflict = false;
    record.synced = false;
    saveRecords(list);
    setRecords([...list]);
    setConflictOpen(false);
    setConflictRecordId("");
    setConflictNewId("");
    flash("ID corregido. Pulsa Sincronizar pendientes");
  }
  function showCoverageRequired() {
    setCoverageEditOpen(true);
    setTimeout(() => setCoverageEditOpen(false), 2000);
  }
  function denyPin(changeUnit = false) {
    setPinDeniedOpen(true);
    setTimeout(() => {
      setPinDeniedOpen(false);
      setPinInput("");
      if (changeUnit) {
        setChangeUnitPin("");
        setChangeZone("");
        setNextUnit("");
        setChangeUnitOpen(false);
      }
    }, 2000);
  }
  async function showAccessRejection(scope, fallback) {
    try {
      const { data, error } = await supabase.rpc("get_access_attempt_status", { p_scope: scope });
      flash(accessAttemptMessage(error ? null : data, fallback), 5000);
    } catch { flash(fallback, 5000); }
    return null;
  }
  async function verifyAdminPin(value) {
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("verify_admin_pin", {
        input_pin: value,
      });
      if (error) throw error;
      if (data !== true) return await showAccessRejection('unit_pin', 'PIN incorrecto');
      return data === true;
    } catch (error) {
      flash("No se puede verificar el PIN ahora");
      return null;
    }
  }
  async function verifyOwnerCode(value) {
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("verify_owner_code", {
        input_owner_code: value,
      });
      if (error) throw error;
      if (data !== true) return await showAccessRejection('owner', 'Clave exclusiva incorrecta');
      return data === true;
    } catch (error) {
      flash("No se puede verificar la clave exclusiva ahora");
      return null;
    }
  }
  async function openZoneSelector() {
    const enteredPin = pinInput;
    setPinInput("");
    const valid = await verifyAdminPin(enteredPin);
    if (valid !== true) {
      if (valid === false) denyPin(false);
      return;
    }
    if (!selectedLot) return flash("Selecciona un lote");
    if (!Object.keys(LOTS[selectedLot] || {}).length)
      return flash("Este lote todavía no tiene supervisiones configuradas");
    setAssignmentAdminPin(enteredPin);
    setZoneOpen(true);
  }
  function chooseAuditorProfile(){
    if(consumptionOperationRef.current||deviceAuthLoading||syncing)return flash('Espera a que termine la operación en curso antes de cambiar de perfil.',5000);
    const saved=getRecords().find(row=>row.unit===unit&&row.lot===lot&&row.id===incident&&row.synced);
    const selected=isSupervisorMaterial(unit)?Object.values(quantities).some(Number):unsentSelectedMaterials(quantities,saved?aggregate(saved):{});
    const issue=unitProfileTransitionIssue(localStorage,{selected});
    if(issue)return flash(issue,5000);
    // Choosing an assistant is not granting a role. Cancel/reopen keeps the
    // existing unit assignment until the server confirms the whole transition.
    window.dispatchEvent(new CustomEvent('cma-mobile-role-changed',{detail:{intent:'auditor-setup'}}));
  }
  async function saveUnit() {
    let config;
    try {
      const scope=getWarehouseScope(selectedLot,selectedZone), selected=scope?.warehouses.find(w=>w.id===selectedWarehouse);
      config = validateUnitChecklist({service:selectedService, checklist:selectedChecklist, unit, lot:selectedLot, zone:selectedZone, shift:selectedShiftStart, warehouse:selected?.name, warehouseId:selected?.id, supervisor:isSupervisorMaterial(unit)}, selectedService === 'TSNU' ? TSNU_UNITS[selectedLot]?.[selectedZone] : LOTS[selectedLot]?.[selectedZone]);
    } catch (error) { return flash(error.message); }
    if (!unit) return flash("Selecciona una unidad");
    if (
      selectedService !== 'TSNU' && !isSupervisorMaterial(unit) &&
      !/^(07|08|09):00$/.test(selectedShiftStart)
    )
      return flash("Selecciona la hora de inicio de guardia");
    const normalizedVehicle = selectedVehicle.replace(/\D/g, "").slice(0, 4);
    if (selectedService === "TSU" && ["SVB","SVB 4x4"].includes(selectedChecklist) && !/^\d{4}$/.test(normalizedVehicle))
      return flash("Introduce las 4 cifras de la rotulación del vehículo");
    if(selectedService==='TSNU'){
      try{await ensureAnonymousSession();const {error}=await supabase.rpc('configure_tsnu_assignment',{p_admin_pin:assignmentAdminPin,p_lot:selectedLot,p_zone:selectedZone,p_unit:unit,p_warehouse_id:selectedWarehouse});if(error)throw error;}
      catch{return flash('No se ha podido guardar la asignación TSNU');}
    }
    await forgetRecoverySession().catch(() => {});
    localStorage.removeItem(AUTH_IDENTITY_KEY);
    localStorage.setItem(UNIT_CHECKLIST_KEY, JSON.stringify(config));
    localStorage.setItem(KEY.unit, unit);
    localStorage.setItem(KEY.lot, selectedLot);
    localStorage.setItem(
      KEY.shift,
      config.shift,
    );
    if (config.service === "TSU" && ["SVB","SVB 4x4"].includes(config.checklist)) {
      writeSvbVehicleAssignment(localStorage, displayUnit(unit), normalizedVehicle);
    }
    localStorage.removeItem("cma_svb_checklist_context_v1");
    localStorage.removeItem(DEVICE_AUTH_CACHE);
    setDeviceAuth({ checked: false, enforcement: true, authorized: false, unit: "", version: 0 });
    setLot(selectedLot);
    setPinInput("");
    setAssignmentAdminPin("");
    setSelectedVehicle("");
    flash("Unidad asignada. Autoriza este dispositivo para enviar datos reales.");
    setDeviceActivationCode("");
    setDeviceActivationOpen(true);
    // Selectors can already hold these values before localStorage is assigned.
    void refreshDeviceAuthorization(unit);
  }
  const filtered = useMemo(
    () =>
      MATERIALS.filter(
        (m) =>
          (isSupervisorMaterial(unit) || materialVisibility[m] !== false) &&
          materialLabel(m).toLowerCase().includes(search.toLowerCase()),
      ).sort((a, b) => {
        const sa = /^Sonda de aspiración (\d+)$/.exec(a),
          sb = /^Sonda de aspiración (\d+)$/.exec(b),
          sfa = /^Suerofisiológico(\d+)ml$/i.exec(a.replace(/\s+/g, "")),
          sfb = /^Suerofisiológico(\d+)ml$/i.exec(b.replace(/\s+/g, "")),
          eca = /^Cable ECG (\d+) derivadas$/i.exec(a),
          ecb = /^Cable ECG (\d+) derivadas$/i.exec(b),
          apa = /^Apósito (\d+)x(\d+(?:,\d+)?)$/i.exec(a),
          apb = /^Apósito (\d+)x(\d+(?:,\d+)?)$/i.exec(b),
          bopa = /^Bolsas de objetos personales SEM (pequeñas|grandes)$/i.exec(
            a,
          ),
          bopb = /^Bolsas de objetos personales SEM (pequeñas|grandes)$/i.exec(
            b,
          ),
          ma = /^Mascarilla ambu (0|0a|2|3\/4|5|6)$/i.exec(a),
          mb = /^Mascarilla ambu (0|0a|2|3\/4|5|6)$/i.exec(b),
          bagSizes = { pequeñas: 0, grandes: 1 },
          maskSizes = { 0: 0, "0a": 1, 2: 2, "3/4": 3, 5: 4, 6: 5 };
        return sa && sb
            ? Number(sa[1]) - Number(sb[1])
            : sfa && sfb
              ? Number(sfa[1]) - Number(sfb[1])
              : eca && ecb
                ? Number(eca[1]) - Number(ecb[1])
                : apa && apb
                  ? Number(apa[1]) - Number(apb[1]) ||
                    Number(apa[2].replace(",", ".")) -
                      Number(apb[2].replace(",", "."))
                  : bopa && bopb
                    ? bagSizes[bopa[1].toLowerCase()] -
                      bagSizes[bopb[1].toLowerCase()]
                    : ma && mb
                      ? maskSizes[ma[1].toLowerCase()] -
                        maskSizes[mb[1].toLowerCase()]
                      : compareMaterialLabels(a, b, materialLabel);
      }),
    [search, unit, materialVisibility],
  );

  async function loadMaterialVisibility(targetLot, targetZone) {
    if (!targetLot || !targetZone) return;
    const request = ++materialVisibilitySequence.current;
    try {
      materialReadCache.current ||= createScopedReadCache();
      const key=JSON.stringify([targetLot,targetZone,localStorage.getItem(KEY.unit)]);
      const data=await materialReadCache.current.read(key,async signal=>{
        await ensureAnonymousSession();
        if(signal.aborted)throw new Error('READ_SUPERSEDED');
        const result=await supabase.rpc('get_material_configuration',{p_lot:targetLot,p_zone:targetZone}).abortSignal(signal);
        if(result.error)throw result.error;
        if(!Array.isArray(result.data))throw new Error('INVALID_MATERIAL_CONFIGURATION');
        return result.data;
      });
      const currentScope=storedWorkerMaterialScope();
      if (request !== materialVisibilitySequence.current || currentScope.lot!==targetLot || currentScope.zone!==targetZone || key!==JSON.stringify([targetLot,targetZone,localStorage.getItem(KEY.unit)])) return;
      const next = materialVisibilityFromRows(MATERIALS, DEFAULT_MATERIAL_VISIBILITY, data);
      setMaterialVisibility(next);
      saveMaterialVisibility(localStorage, next, targetLot, targetZone);
    } catch {
      // La còpia local manté la llista operativa sense cobertura.
    }
  }
  const liveQuantities=React.useRef(quantities);
  React.useLayoutEffect(()=>{liveQuantities.current=quantities;},[quantities]);
  const changeQuantity = (material,delta) => {
    if(consumptionOperationRef.current) return;
    // Persist an explicit user action, never a React state-updater replay.
    const current=liveQuantities.current;
    const next={...current,[material]:Math.max(0,(current[material] || 0)+delta)};
    const currentUnit=localStorage.getItem(KEY.unit);
    if(isSupervisorMaterial(currentUnit)) saveSupervisorUnsent(localStorage,localStorage.getItem(KEY.lot),currentUnit,next);
    liveQuantities.current=next;setQuantities(next);
  };
  const inc = material => changeQuantity(material,1);
  const dec = material => changeQuantity(material,-1);
  async function confirmIncident() {
    if (!incident.trim()) return flash("Falta el ID DE INCIDENCIA");
    if (!/^\d{9}$/.test(incident.trim())) return invalidIncident();
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!currentUnit)
      return flash("Primero hay que asignar el móvil a una unidad");
    if (!isSupervisorMaterial(currentUnit)) {
      if (
        getRecords().some(
          (r) => r.id === incident.trim() && r.unit === currentUnit,
        )
      )
        return duplicateIncident();
      if (!navigator.onLine) {
        setIncidentConfirmed(true);
        document.activeElement?.blur();
        return;
      }
      try {
        await ensureAnonymousSession();
        const { data, error } = await supabase
          .from("incidents")
          .select("id")
          .eq("incident_code", incident.trim())
          .eq("unit", displayUnit(currentUnit))
          .limit(1);
        if (error) throw error;
        if (data?.length) return duplicateIncident();
      } catch (error) {
        flash("No se puede comprobar ahora; se verificará al enviar");
      }
    }
    setIncidentConfirmed(true);
    document.activeElement?.blur();
  }
  async function submit(noMaterial = false,supervisorConfirmation = null) {
    if(consumptionOperationRef.current) return flash('Espera: se está preparando o enviando el consumo');
    consumptionOperationRef.current=true;
    try {
    const currentUnit = localStorage.getItem(KEY.unit);
    if (!unitUsesWarehouse(currentUnit)) return flash('Esta unidad se abastece externamente y no registra consumos.',7000);
    if (readUnitChecklist(localStorage, currentUnit, localStorage.getItem(KEY.lot)).service === 'TSNU') return flash('Las unidades TSNU solo realizan checklist');
    if (!currentUnit)
      return flash("Primero hay que asignar el móvil a una unidad");
    if(localStorage.getItem(GUARD_HANDOFF_KEY)) {
      try {await prepareDeviceGuard(currentUnit,true);} catch(error) {return flash(isConsumptionTransportError(error) ? 'No se ha podido comprobar la guardia. El material seleccionado se conserva. Vuelve a intentarlo.' : recoveryErrorMessage(error),7000);}
    }
    const guard = guardState(currentUnit, localStorage.getItem(KEY.shift));
    if (!guard.active) return flash(guard.reason || "No hay una guardia activa");
    const id = guard.code;
    const used = noMaterial
      ? {}
      : Object.fromEntries(Object.entries(quantities).filter(([, n]) => n > 0));
    const previousRecord = getRecords().find((r) => r.id === id && r.unit === currentUnit);
    const supervisor = isSupervisorMaterial(currentUnit);
    const supervisorDraftLot=localStorage.getItem(KEY.lot) || lot;
    if (supervisor && previousRecord && !previousRecord.synced)
      return flash('Hay un consumo pendiente. Pulsa Sincronizar pendientes antes de enviar otro consumo.',5000);
    if (supervisor && !Object.keys(used).length)
      return flash('No hay material seleccionado; no es necesario enviar');
    if(supervisor&&Object.keys(used).length&&(!supervisorConfirmation||supervisorConfirmation.unit!==currentUnit||supervisorConfirmation.lot!==supervisorDraftLot
      ||supervisorConfirmation.guardCode!==id||unsentSelectedMaterials(used,supervisorConfirmation.materials))){
      setSupervisorReview({unit:currentUnit,unitLabel:displayUnit(currentUnit),lot:supervisorDraftLot,guardCode:id,materials:{...used}});
      return;
    }
    const hasExistingConsumption = previousRecord && (previousRecord.serverIncidentId || !previousRecord.recoveredBaseline || Object.keys(aggregate(previousRecord)).length);
    if (!Object.keys(used).length && !noMaterial && !hasExistingConsumption)
      return flash("No hay material seleccionado; no es necesario enviar");
    let canSendRealData;
    try { canSendRealData = deviceAuth.checked
      ? deviceAuth.authorized
      : await refreshDeviceAuthorization(currentUnit,true);
    } catch { return flash('No se ha podido comprobar el permiso. El material seleccionado se conserva. Vuelve a pulsar Guardar consumo cuando haya conexión.',7000); }
    if (!canSendRealData) {
      setQuantities({});
      setSearch("");
      setStatus("demo");
      setTimeout(() => setStatus("draft"), 2000);
      return;
    }
    let list = getRecords(),
      rec = list.find((r) => r.id === id && r.unit === currentUnit);
    const savedAt = new Date().toISOString(),
      entry = { createdAt: savedAt, materials: used };
    const supervisorBatch = supervisor ? appendSupervisorConsumption(rec,used,savedAt) : null;
    if (rec) {
      if (rec.synced && !rec.serverMaterials) rec.serverMaterials = aggregate(rec);
      if (isSupervisorMaterial(currentUnit)) {
        rec.guardOccurredAt ||= guard.start.toISOString();
        rec.time = madridDateTime(savedAt).time;
      }
      rec.entries = supervisorBatch ? supervisorBatch.entries : [entry];
      if (supervisorBatch) rec.supervisorPendingBatch = supervisorBatch.supervisorPendingBatch;
      rec.recoveredBaseline = false;
      rec.updatedAt = savedAt;
      rec.synced = false;
      rec.pendingUpdate = true;
    } else {
      rec = {
        id,
        unit: currentUnit,
        lot: localStorage.getItem(KEY.lot) || lot,
        warehouse: unitWarehouse(currentUnit),
        date: guard.date,
        time: isSupervisorMaterial(currentUnit) ? madridDateTime(savedAt).time : localStorage.getItem(KEY.shift),
        guardOccurredAt: guard.start.toISOString(),
        createdAt: savedAt,
        updatedAt: savedAt,
        entries: [entry],
        synced: false,
        pendingUpdate: false,
      };
      list.push(rec);
      if (supervisorBatch) rec.supervisorPendingBatch = supervisorBatch.supervisorPendingBatch;
    }
    saveRecords(list);
    setRecords([...list]);
    // El total queda visible y editable durante toda la guardia. No se suma de
    // nuevo al reenviar: sustituye el total anterior.
    setQuantities({ ...used });
    // The durable queue now owns this batch. A later day's draft must not
    // replay it or be erased when this older pending batch synchronizes.
    if(supervisor) {
      clearSupervisorUnsent(localStorage,supervisorDraftLot,currentUnit);
      if(rec.lot!==supervisorDraftLot)clearSupervisorUnsent(localStorage,rec.lot,currentUnit);
    }
    setSearch("");
    if (!navigator.onLine) {
      setStatus("queued");
      flash("Sin cobertura: consumo guardado en el móvil");
      return;
    }
    try {
      const request=guardSaveRequest(rec,displayUnit(currentUnit),unitWarehouse(currentUnit));
      await requestConsumptionRpc(supabase,ensureAnonymousSession,request.name,request.args);
      rec.synced = true;
      rec.serverMaterials = { ...request.args.p_materials };
      if (supervisor) {
        clearSupervisorUnsent(localStorage,supervisorDraftLot,currentUnit);
        clearSupervisorUnsent(localStorage,rec.lot,currentUnit);
        delete rec.supervisorPendingBatch;
        liveQuantities.current={};
        setQuantities({});
        setSearch('');
      }
      rec.pendingUpdate = false;
      saveRecords(list);
      setRecords([...list]);
      sentScrollRef.current = window.scrollY;
      setStatus("sent");
    } catch (error) {
      if (String(error?.message || "").includes("DEVICE_NOT_AUTHORIZED")) {
        rec.synced = false;
        saveRecords(list);
        setRecords([...list]);
        localStorage.removeItem(DEVICE_AUTH_CACHE);
        setDeviceAuth({ checked: true, enforcement: true, authorized: false, unit: "", version: 0 });
        setStatus("queued");
        flash(recoveryErrorMessage(error),5000);
        return;
      }
      rec.synced = false;
      saveRecords(list);
      setRecords([...list]);
      setStatus("queued");
      flash(isConsumptionTransportError(error) ? CONSUMPTION_RETRY_MESSAGE : /RECOVERY|STALE_GUARD|MULTIPLE_ACTIVE|GUARD_START|CLIENT_UPGRADE|CONSUMPTION_CHANGED/.test(String(error?.message || '')) ? recoveryErrorMessage(error) : "No se ha podido enviar: consumo guardado en el móvil",7000);
    }
    } finally { consumptionOperationRef.current=false; }
  }
  async function syncPending() {
    if (syncing || consumptionOperationRef.current) return;
    consumptionOperationRef.current=true;
    setSyncing(true);
    let list;
    try {
    list=getRecords();
    if(localStorage.getItem(GUARD_HANDOFF_KEY)) {
      const currentUnit=localStorage.getItem(KEY.unit);
      const authorized=await refreshDeviceAuthorization(currentUnit,true);
      if(!authorized) return flash('Primero hay que autorizar este dispositivo. Los consumos pendientes se conservan.',5000);
      try { await prepareDeviceGuard(currentUnit,true); setGuardRecoveryBlocked(false); }
      catch(error) {
        const hasUnitPending=getRecords().some(record=>record.unit===currentUnit && !record.synced);
        if(hasUnitPending && isRecoverableGuardSyncError(error)) setGuardRecoveryBlocked(true);
        return flash(recoveryErrorMessage(error),7000);
      }
    }
    list = getRecords();
    const todo = list.filter((r) => !r.synced);
    if (!todo.length) return flash("No hay registros pendientes");
      const deadlineAt=Date.now()+CONSUMPTION_WAIT_MS;
      const syncResult = await syncPendingIndependently(list, async (rec) => {
        const remaining=deadlineAt-Date.now();
        if(remaining<=0) throw new Error('CONSUMPTION_REQUEST_TIMEOUT');
        const request=guardSaveRequest(rec,displayUnit(rec.unit),rec.warehouse || unitWarehouse(rec.unit));
        await requestConsumptionRpc(supabase,ensureAnonymousSession,request.name,request.args,remaining);
        rec.serverMaterials = { ...request.args.p_materials };
        if (isSupervisorMaterial(rec.unit)) {
          delete rec.supervisorPendingBatch;
        }
      });
      saveRecords(list);
      setRecords([...list]);
      if (isSupervisorMaterial(localStorage.getItem(KEY.unit)) && syncResult.synced.some(record=>record.unit===localStorage.getItem(KEY.unit) && record.id===guardState(record.unit,localStorage.getItem(KEY.shift)).code)) {
        const unsent=readSupervisorUnsent(localStorage,localStorage.getItem(KEY.lot),localStorage.getItem(KEY.unit));
        liveQuantities.current=unsent;setQuantities(unsent);
        setSearch('');
      }
      if (isConsumptionTransportError(syncResult.stopped)) {
        flash(CONSUMPTION_RETRY_MESSAGE,7000);
      } else if (syncResult.conflict) {
        setConflictRecordId(syncResult.conflict.createdAt);
        setConflictNewId(syncResult.conflict.id);
        setConflictOpen(true);
        flash("Hay un ID duplicado pendiente de corregir");
      } else if (syncResult.failed.length) {
        const currentUnit=localStorage.getItem(KEY.unit);
        const currentGuard=guardState(currentUnit,localStorage.getItem(KEY.shift));
        const currentFailure=syncResult.failed.find(({record})=>record.unit===currentUnit && record.id===currentGuard.code);
        if(currentFailure && isRecoverableGuardSyncError(currentFailure.error)) setGuardRecoveryBlocked(true);
        if(!currentFailure && syncResult.synced.some(record=>record.unit===currentUnit && record.id===currentGuard.code)) setGuardRecoveryBlocked(false);
        const oldFailures=syncResult.failed.length-(currentFailure ? 1 : 0);
        const detail=syncResult.synced.length
          ? `${syncResult.synced.length} registro(s) sincronizado(s). ${syncResult.failed.length} pendiente(s) requieren revisión.`
          : `${syncResult.failed.length} registro(s) siguen pendientes y requieren revisión.`;
        flash(oldFailures && !currentFailure
          ? `${detail} La guardia actual no ha quedado bloqueada.`
          : detail,7000);
      } else flash("Registros pendientes sincronizados");
    } catch (error) {
      if(!list) return flash('No se han podido leer los consumos guardados. No se ha borrado ningún dato; contacta con supervisión.',7000);
      saveRecords(list);
      setRecords([...list]);
      const currentUnit=localStorage.getItem(KEY.unit);
      const hasUnitPending=list.some(record=>record.unit===currentUnit && !record.synced);
      if(hasUnitPending && isRecoverableGuardSyncError(error)) setGuardRecoveryBlocked(true);
      flash(isConsumptionTransportError(error) ? CONSUMPTION_RETRY_MESSAGE : /RECOVERY|STALE_GUARD|MULTIPLE_ACTIVE|GUARD_START|CLIENT_UPGRADE|DEVICE_NOT_AUTHORIZED/.test(String(error?.message || '')) ? recoveryErrorMessage(error) : "No se han podido sincronizar: comprueba la cobertura",7000);
    } finally {
      consumptionOperationRef.current=false;
      setSyncing(false);
    }
  }
  async function adminLogin() {
    const enteredCode = pinInput;
    setPinInput("");
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("open_admin_access_session", {
        input_code: enteredCode,
      });
      if (error) throw error;
      if (data?.authorized !== true) return flash(accessAttemptMessage(data, "Código de acceso incorrecto"), 5000);
      setAdminRecords([]);
      setAdminLoaded(false);
      setStockDemoOpen(false);
      setCorrectionOpen(false);
      setInoperabilityReportOpen(false);
      setSystemStatus(null);
      setAdminAccess(data);
      setAdminOk(true);
      if (hasLotManagement(data,'inventory')) {
        setStockDemoLot(data.management_lot);
        setStockDemoZone('');
      }
      if (data.role === "supervisor" && data.zone) {
        setExportZone(data.zone);
        setStockDemoZone(data.zone);
      }
    } catch (error) {
      flash(String(error?.message || "").includes("LOCKED")
        ? "Demasiados intentos. Espera 15 minutos"
        : "Código de acceso incorrecto");
    }
  }
  function changeSvbVehicle() {
    const currentUnit = localStorage.getItem(KEY.unit);
    const currentLot = localStorage.getItem(KEY.lot) || lot;
    const config = readUnitChecklist(localStorage, currentUnit, currentLot);
    if (!currentUnit || config.service !== "TSU" || !["SVB","SVB 4x4"].includes(config.checklist))
      return flash("Esta unidad no tiene asignado el checklist SVB");
    setSvbVehicleNewLabel("");
    setSvbVehicleChangeOpen(true);
  }
  function confirmSvbVehicleChange() {
    const currentUnit = localStorage.getItem(KEY.unit);
    const currentLot = localStorage.getItem(KEY.lot) || lot;
    const config = readUnitChecklist(localStorage, currentUnit, currentLot);
    const normalized = svbVehicleNewLabel.replace(/\D/g, "").slice(0, 4);
    if (!/^\d{4}$/.test(normalized)) return flash("La rotulación debe tener exactamente 4 cifras");
    const guard = guardState(currentUnit, localStorage.getItem(KEY.shift));
    writeSvbVehicleAssignment(localStorage, displayUnit(currentUnit), normalized);
    localStorage.setItem("cma_svb_checklist_context_v1", JSON.stringify({ unit: displayUnit(currentUnit), guardCode: guard?.code || "", guardStartedAt: guard?.start?.toISOString?.(), guardEndsAt: guard?.end?.toISOString?.(), lot: currentLot, zone: config.zone || unitZone(currentUnit), checklist: "SVB", svbVariant: config.checklist }));
    setSvbVehicleChangeOpen(false);
    setSvbVehicleNewLabel("");
    flash(`Vehículo ${normalized} seleccionado. Su checklist queda separado del anterior.`, 5000);
  }
  function openSvbChecklist() {
    const assignedUnit = localStorage.getItem(KEY.unit), assignedLot = localStorage.getItem(KEY.lot) || lot;
    const config = readUnitChecklist(localStorage, assignedUnit, assignedLot);
    if (!["SVB","SVB 4x4"].includes(config.checklist)) return flash("Próximamente");
    const selected = svbAssignedGuard(localStorage.getItem(KEY.shift));
    if (!selected) return flash("No hay una guardia disponible para realizar el checklist");
    localStorage.setItem("cma_svb_checklist_context_v1", JSON.stringify({unit: displayUnit(assignedUnit), guardCode: selected.code, guardStartedAt: selected.start, guardEndsAt: selected.end, lot: assignedLot, zone: config.zone || unitZone(assignedUnit), checklist: "SVB", svbVariant: config.checklist}));
    window.location.assign(new URL("./svb-zones.html?from=pwa-v327", window.location.href).href);
  }
  async function loadSystemStatus() {
    if(!canReadSystemStatus(adminAccess))return;
    setSystemStatusOpen(true);
    setSystemStatusLoading(true);
    setSystemStatus(null);
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    try {
      await ensureAnonymousSession();
      const [todayRecords, todaySubmissions, lastSubmission, warehouses, databaseUsage] =
        await Promise.all([
          supabase
            .from("incidents")
            .select("unit,updated_at")
            .gte("updated_at", dayStart.toISOString()),
          supabase
            .from("guard_submissions")
            .select("id", { count: "exact", head: true })
            .gte("submitted_at", dayStart.toISOString()),
          supabase
            .from("guard_submissions")
            .select("unit,submitted_at")
            .order("submitted_at", { ascending: false })
            .limit(1),
          supabase
            .from("warehouses")
            .select("id", { count: "exact", head: true }),
          supabase.rpc("get_database_usage"),
        ]);
      const error =
        todayRecords.error ||
        todaySubmissions.error ||
        lastSubmission.error ||
        warehouses.error ||
        databaseUsage.error;
      if (error) throw error;
      const units = new Set(
        (todayRecords.data || [])
          .map((row) => row.unit)
          .filter((unitName) => !/^Material supervisor/i.test(unitName)),
      );
      const capacity = databaseCapacity(databaseUsage.data?.[0]?.database_mb);
      setSystemStatus({
        connected: true,
        recordsToday: (todayRecords.data || []).length,
        activeUnitsToday: units.size,
        submissionsToday: todaySubmissions.count || 0,
        lastUnit: lastSubmission.data?.[0]?.unit || "Sin comunicaciones",
        lastCommunication: lastSubmission.data?.[0]?.submitted_at || null,
        warehouses: warehouses.count || 0,
        capacity,
        checkedAt: new Date().toISOString(),
      });
    } catch (error) {
      setSystemStatus({ connected: false, checkedAt: new Date().toISOString() });
    } finally {
      setSystemStatusLoading(false);
    }
  }
  const mapAdminRecords = mapReportRecords;
  async function loadSelectedAdminRecords() {
      const [reportResult, tsnuResult, auditResult, auditorConsumption, bpResult,slResult,virResult] = await Promise.all([
        supabase.rpc("get_admin_report_data", {
          p_lot: exportLot,
          p_zone: exportZone,
          p_from: exportFrom,
          p_to: exportTo,
        }),
        supabase.rpc("get_tsnu_report_data", {
          p_lot: exportLot,
          p_zone: exportZone,
          p_from: exportFrom,
          p_to: exportTo,
        }),
        supabase.rpc("get_vehicle_audits_report", {
          p_lot: exportLot, p_zone: exportZone, p_from: exportFrom, p_to: exportTo,
        }),
        supabase.rpc('get_auditor_consumption_report',{
          p_lot:exportLot,p_zone:exportZone,p_from:exportFrom,p_to:exportTo,
        }),
        supabase.rpc('get_bp_checklists_report',{p_lot:exportLot,p_zone:exportZone,p_from:exportFrom,p_to:exportTo}),
        supabase.rpc('get_sl_checklists_report',{p_lot:exportLot,p_zone:exportZone,p_from:exportFrom,p_to:exportTo}),
        supabase.rpc('get_vir_checklists_report',{p_lot:exportLot,p_zone:exportZone,p_from:exportFrom,p_to:exportTo}),
      ]);
    if (reportResult.error) throw reportResult.error;
    if (tsnuResult.error) throw tsnuResult.error;
    if (auditResult.error) throw auditResult.error;
    if (bpResult.error) throw bpResult.error;
    if (slResult.error) throw slResult.error;
    if (virResult.error && !['PGRST202','42883'].includes(virResult.error.code)) throw virResult.error;
    if(auditorConsumption.error && !['PGRST202','42883'].includes(auditorConsumption.error.code))throw auditorConsumption.error;
    const reportData = reportResult.data || {},
      incidents = Array.isArray(reportData.incidents) ? reportData.incidents : [],
      unique = [...new Map(incidents.map((row) => [row.id, row])).values()];
    return filterReportUnits({
      records: [...mapAdminRecords(unique, Array.isArray(reportData.submissions) ? reportData.submissions : []),...auditorReportRecords(Array.isArray(auditorConsumption.data)?auditorConsumption.data:[])],
      submissions: Array.isArray(reportData.submissions) ? reportData.submissions : [],
      svbChecklists: Array.isArray(reportData.svb_checklists) ? reportData.svb_checklists : [],
      svbRoster: Array.isArray(reportData.svb_roster) ? reportData.svb_roster : null,
      bpChecklists: Array.isArray(bpResult.data) ? bpResult.data : [],
      slChecklists: Array.isArray(slResult.data) ? slResult.data : [],
      virChecklists: Array.isArray(virResult.data) ? virResult.data : [],
      vehicleAudits: Array.isArray(auditResult.data) ? auditResult.data : [],
      tsnu: {...(tsnuResult.data || { shifts: [], withdrawals: [] }),roster:reportData.tsnu_roster || []},
    },exportLot,exportZone);
  }
  function openConsumptionCorrection() {
    const zone = adminAccess?.role === "supervisor" ? adminAccess.zone || "" : correctionZone;
    setCorrectionZone(zone);
    setCorrectionType("TSU");
    setCorrectionDate(nowParts().date);
    setCorrectionRows([]);
    setCorrectionIncidentId("");
    setCorrectionMaterial("");
    setCorrectionQuantity("");
    setCorrectionReason("Error humano de marcaje");
    setCorrectionOpen(true);
  }
  async function loadCorrectableConsumptions() {
    if (!correctionLot || !correctionZone || !correctionDate)
      return flash("Selecciona lote, supervisión y fecha");
    const units = Object.keys(LOTS[correctionLot]?.[correctionZone] || {}).map(displayUnit).filter(unit => correctionService(unit, correctionLot, correctionZone) === "TSU"),
      supervisorUnit = `Material Supervisor · ${correctionZone}`,
      [year, month, day] = correctionDate.split("-"),
      guardCode = `${day}${month}${year.slice(-2)}`;
    setCorrectionLoading(true);
    try {
      await ensureAnonymousSession();
      let rows;
      if (correctionType === "TSNU") {
        const {data,error} = await supabase.rpc("get_tsnu_report_data", {p_lot:correctionLot,p_zone:correctionZone,p_from:correctionDate,p_to:correctionDate});
        if (error) throw error;
        rows = tsnuCorrectionRows(data);
      } else {
        const { data, error } = await supabase
          .from("incidents")
          .select("id,incident_code,unit,warehouse,occurred_at,materials,updated_at")
          .in("unit", [...units, supervisorUnit])
          .eq("incident_code", guardCode)
          .order("unit", { ascending: true });
        if (error) throw error;
        rows = (data || []).map(row => ({...row,service:"TSU"}));
      }
      setCorrectionRows(rows);
      setCorrectionIncidentId("");
      setCorrectionMaterial("");
      setCorrectionQuantity("");
      if (!rows.length) flash("No hay consumos registrados para esta fecha");
    } catch (error) {
      flash(error?.message || "No se han podido cargar los consumos");
    } finally {
      setCorrectionLoading(false);
    }
  }
  async function applyConsumptionCorrection() {
    const corrected = Number(correctionQuantity);
    if (!correctionIncidentId || !correctionMaterial)
      return flash("Selecciona el registro y el material");
    if (!Number.isInteger(corrected) || corrected < 0)
      return flash("La cantidad correcta debe ser un número entero igual o superior a cero");
    if (correctionReason.trim().length < 5)
      return flash("Indica el motivo de la corrección");
    if (!window.confirm(`Se cambiará ${materialLabel(correctionMaterial)} de ${selectedCorrectionPrevious} a ${corrected}. ¿Confirmar corrección?`))
      return;
    setCorrectionLoading(true);
    try {
      await ensureAnonymousSession();
      const [rpc,params] = consumptionCorrectionRequest(selectedCorrectionRecord, {lot:correctionLot,material:correctionMaterial,quantity:corrected,previous:selectedCorrectionPrevious,reason:correctionReason.trim()});
      const { error } = await supabase.rpc(rpc, params);
      if (error) throw error;
      flash("Consumo corregido. Stock, reposición e historial actualizados");
      await loadCorrectableConsumptions();
    } catch (error) {
      const message = String(error?.message || error || "");
      flash(
        message.includes("CORRECTION_WITHOUT_CHANGES")
          ? "La cantidad indicada ya es la registrada"
          : message.includes("CORRECTION_CONFLICT")
            ? "El consumo ha cambiado. Busca de nuevo los consumos antes de corregirlo."
          : message.includes("PGRST202")
            ? "Falta activar la corrección de TSNU en el servidor. Contacta con administración."
          : message.includes("GUARD_STILL_ACTIVE")
            ? "La guardia todavía está activa. Corrígelo desde la unidad y vuelve a enviar el total."
          : message.includes("ADMIN_ZONE_ACCESS_DENIED")
            ? "No tienes permiso para corregir consumos de esta zona"
            : "No se ha podido aplicar la corrección",
      );
    } finally {
      setCorrectionLoading(false);
    }
  }
  async function generateReport(type) {
    if (!exportZone) return flash("Selecciona una supervisión");
    if (!exportFrom || !exportTo)
      return flash("Selecciona la fecha inicial y final");
    if (exportFrom > exportTo)
      return flash("La fecha inicial no puede ser posterior a la final");
    setReportLoading(true);
    try {
      await ensureAnonymousSession();
      const selected = await loadSelectedAdminRecords();
      setAdminRecords([]);
      setAdminLoaded(false);
      if (type === "excel") await exportExcel(selected.records, selected.submissions, selected.tsnu, selected.svbChecklists, selected.vehicleAudits, selected.svbRoster, selected.bpChecklists,selected.slChecklists,selected.virChecklists);
      else exportPdf(selected.records, selected.submissions, selected.tsnu);
    } catch (error) {
      flash("No se pueden cargar los datos seleccionados");
    } finally {
      setReportLoading(false);
    }
  }
  async function changePin() {
    const ownerCode = prompt("Clave exclusiva para cambiar el PIN");
    if (ownerCode === null) return;
    const ownerValid = await verifyOwnerCode(ownerCode);
    if (ownerValid !== true) {
      if (ownerValid === false)
        flash("No tienes autorización para cambiar el PIN");
      return;
    }
    const currentPin = prompt("PIN actual");
    if (currentPin === null) return;
    const newPin = prompt("Nuevo PIN de 4 a 8 dígitos");
    if (!/^\d{4,8}$/.test(newPin || "")) return flash("PIN no válido");
    const repeatPin = prompt("Repite el nuevo PIN");
    if (newPin !== repeatPin) return flash("Los PIN no coinciden");
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("change_admin_pin", {
        input_owner_code: ownerCode,
        input_current_pin: currentPin,
        input_new_pin: newPin,
      });
      if (error) throw error;
      if (!data) return await showAccessRejection('unit_pin', 'No se ha cambiado el PIN. Revisa los códigos');
      flash("PIN cambiado para todos los dispositivos");
    } catch (error) {
      flash("No se puede cambiar el PIN ahora");
    }
  }
  async function rotateDeviceActivationCode() {
    const ownerCode = prompt("Clave exclusiva del propietario");
    if (ownerCode === null) return;
    const newCode = prompt("Nuevo código de activación (8 a 12 cifras)");
    if (newCode === null) return;
    if (!/^\d{8,12}$/.test(newCode))
      return flash("El código debe contener entre 8 y 12 cifras");
    const repeated = prompt("Repite el nuevo código de activación");
    if (newCode !== repeated) return flash("Los códigos no coinciden");
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("rotate_device_activation_code", {
        input_owner_code: ownerCode,
        p_new_code: newCode,
      });
      if (error) throw error;
      flash(`Nueva autorización activada (generación ${data}). Los dispositivos anteriores quedan bloqueados.`, 4000);
    } catch {
      flash("No se ha podido renovar el código de dispositivos");
    }
  }
  async function configureAdminAccessCodes() {
    setAccessCodesError("");
    const values = Object.values(accessCodesDraft);
    if (!/^\d{4,12}$/.test(accessCodesOwnerKey))
      return setAccessCodesError("La clave exclusiva del propietario no es válida.");
    if (values.some((value) => !/^[A-Za-z0-9]{6,13}$/.test(value)))
      return setAccessCodesError("Todos los códigos deben tener entre 6 y 13 letras o números.");
    if (new Set(values).size !== values.length)
      return setAccessCodesError("Cada perfil debe tener un código diferente.");
    setAccessCodesLoading(true);
    try {
      await ensureAnonymousSession();
      const labels = {
        owner: "Propietario", logistics: "Logística", olot: "Supervisión Olot",
        blanes: "Supervisión Blanes", figueres: "Supervisión Figueres", girona: "Supervisión Girona",
      };
      for (const [accessKey, code] of Object.entries(accessCodesDraft)) {
        const { data, error } = await supabase.rpc("stage_admin_access_code", {
          input_owner_code: accessCodesOwnerKey,
          p_access_key: accessKey,
          p_code: code,
        });
        if (error || !data) {
          const stagedError = error || new Error("OWNER_AUTHORIZATION_REQUIRED");
          stagedError.accessLabel = labels[accessKey];
          throw stagedError;
        }
      }
      const { data, error } = await supabase.rpc("finalize_admin_access_codes", {
        input_owner_code: accessCodesOwnerKey,
      });
      if (error || !data) throw error || new Error("OWNER_AUTHORIZATION_REQUIRED");
      setAccessCodesOpen(false);
      setAccessCodesOwnerKey("");
      setAccessCodesDraft({ owner: "", logistics: "", olot: "", figueres: "", blanes: "", girona: "" });
      setAdminOk(false);
      setAdminAccess(null);
      setStockDemoOpen(false);
      flash("Códigos configurados. Entra de nuevo con tu código de propietario", 4000);
    } catch (error) {
      const message = String(error?.message || "");
      if (message.includes("OWNER_AUTHORIZATION_REQUIRED")) {
        const status = await supabase.rpc("get_access_attempt_status", { p_scope: 'owner' });
        setAccessCodesError(accessAttemptMessage(status.error ? null : status.data, "La clave exclusiva del propietario no es correcta"));
      } else if (message.includes("INVALID_ACCESS_CODE")) {
        setAccessCodesError("Algún código no cumple el formato de 6 a 13 letras o números.");
      } else if (message.includes("DUPLICATED_ACCESS_CODE")) {
        setAccessCodesError("Cada perfil debe tener un código diferente.");
      } else if (message.includes("Authentication required")) {
        setAccessCodesError("No se ha podido iniciar la sesión segura. Inténtalo de nuevo.");
      } else if (error?.accessLabel) {
        setAccessCodesError(`No se ha podido guardar el código de ${error.accessLabel}. Inténtalo de nuevo.`);
      } else {
        setAccessCodesError("No se han podido guardar los códigos. Revisa la conexión e inténtalo de nuevo.");
      }
    } finally {
      setAccessCodesLoading(false);
    }
  }
  async function openDeviceManager() {
    if (!canViewDevices(adminAccess)) return;
    setDeviceAuditOpen(false);
    setDeviceAudit([]);
    setAuthorizedDevices([]);
    setDeviceLotFilter(hasLotManagement(adminAccess,'devices') ? adminAccess.management_lot : '');
    setDeviceZoneFilter('');
    setDeviceServiceFilter('all');
    setShowRevokedDevices(false);
    setDeviceManagerLoading(true);
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc(deviceListRpc(adminAccess));
      if (error) throw error;
      setAuthorizedDevices(Array.isArray(data) ? data : []);
      setDeviceManagerOpen(true);
    } catch {
      flash("No tienes autorización para gestionar dispositivos");
    } finally {
      setDeviceManagerLoading(false);
    }
  }
  async function refreshAuthorizedDevices() {
    if (!canViewDevices(adminAccess)) return;
    setDeviceManagerLoading(true);
    try {
      const { data, error } = await supabase.rpc(deviceListRpc(adminAccess));
      if (error) throw error;
      setAuthorizedDevices(Array.isArray(data) ? data : []);
    } catch {
      flash("No se ha podido actualizar la lista de dispositivos");
    } finally {
      setDeviceManagerLoading(false);
    }
  }
  async function revokeAuthorizedDevice(device) {
    if (!canManageDevices(adminAccess)) return;
    const expectedUnit=displayUnit(device.unit);
    const confirmation=prompt(
      `ATENCIÓN: vas a revocar el dispositivo de ${expectedUnit}.\n\nLote: ${device.lot}\nSupervisión: ${managedDeviceZone(device, LOTS) || 'Sin zona identificada'}\n\nEscribe ${expectedUnit} para confirmar:`,
      '',
    );
    if(confirmation===null) return;
    if(confirmation.trim().toUpperCase()!==expectedUnit.toUpperCase()) return flash('No se ha revocado: la unidad escrita no coincide',4000);
    setDeviceManagerLoading(true);
    try {
      const { data, error } = await supabase.rpc("revoke_authorized_device_for_admin", {
        p_user_id: device.user_id,
      });
      if (error) throw error;
      if (!data) return flash("El dispositivo ya estaba revocado");
      await refreshAuthorizedDevices();
      flash("Dispositivo revocado correctamente");
    } catch {
      flash("No se ha podido revocar el dispositivo");
    } finally {
      setDeviceManagerLoading(false);
    }
  }
  async function loadDeviceAuthorizationAudit() {
    if (!canManageDevices(adminAccess)) return;
    setDeviceManagerLoading(true);
    try {
      const {data,error}=await fetchNamedDeviceHistory(supabase);
      if(error) throw error;
      setDeviceAudit(Array.isArray(data)?data:[]);
      setDeviceAuditOpen(true);
    } catch {
      flash('No se ha podido cargar el historial de autorizaciones');
    } finally { setDeviceManagerLoading(false); }
  }
  function closeDeviceManager() {
    setDeviceManagerOpen(false);
    setAuthorizedDevices([]);
    setDeviceAudit([]);
    setDeviceAuditOpen(false);
  }
  async function changeAssignedUnit() {
    const enteredPin = changeUnitPin;
    setChangeUnitPin("");
    const valid = await verifyAdminPin(enteredPin);
    if (valid !== true) {
      if (valid === false) denyPin(true);
      return;
    }
    if (!changeZone) return flash("Selecciona una supervisión");
    if (!nextUnit) return flash("Selecciona una unidad");
    let config;
    try {
      const scope=getWarehouseScope(changeLot,changeZone), selected=scope?.warehouses.find(w=>w.id===changeWarehouse);
      config = validateUnitChecklist({service:changeService, checklist:changeChecklist, unit:nextUnit, lot:changeLot, zone:changeZone, shift:changeShiftStart, warehouse:selected?.name, warehouseId:selected?.id, supervisor:isSupervisorMaterial(nextUnit)}, changeService === 'TSNU' ? TSNU_UNITS[changeLot]?.[changeZone] : LOTS[changeLot]?.[changeZone]);
    } catch (error) { return flash(error.message); }
    if (
      changeService !== 'TSNU' && !isSupervisorMaterial(nextUnit) &&
      !/^(07|08|09):00$/.test(changeShiftStart)
    )
      return flash("Selecciona la hora de inicio de guardia");
    const normalizedVehicle = changeVehicle.replace(/\D/g, "").slice(0, 4);
    if (changeService === "TSU" && ["SVB","SVB 4x4"].includes(changeChecklist) && !/^\d{4}$/.test(normalizedVehicle))
      return flash("Introduce las 4 cifras de la rotulación del vehículo");
    if(changeService==='TSNU'){
      try{const {error}=await supabase.rpc('configure_tsnu_assignment',{p_admin_pin:enteredPin,p_lot:changeLot,p_zone:changeZone,p_unit:nextUnit,p_warehouse_id:changeWarehouse});if(error)throw error;}
      catch{return flash('No se ha podido guardar la asignación TSNU');}
    }
    await forgetRecoverySession().catch(() => {});
    localStorage.removeItem(AUTH_IDENTITY_KEY);
    localStorage.setItem(UNIT_CHECKLIST_KEY, JSON.stringify(config));
    localStorage.setItem(KEY.unit, nextUnit);
    localStorage.setItem(KEY.lot, changeLot);
    localStorage.setItem(
      KEY.shift,
      config.shift,
    );
    if (config.service === "TSU" && ["SVB","SVB 4x4"].includes(config.checklist)) {
      writeSvbVehicleAssignment(localStorage, displayUnit(nextUnit), normalizedVehicle);
    }
    localStorage.removeItem("cma_svb_checklist_context_v1");
    localStorage.removeItem(DEVICE_AUTH_CACHE);
    setDeviceAuth({ checked: false, enforcement: true, authorized: false, unit: "", version: 0 });
    setUnit(nextUnit);
    setLot(changeLot);
    setChangeZone("");
    setNextUnit("");
    setChangeWarehouse("");
    setChangeShiftStart("");
    setChangeVehicle("");
    setChangeUnitOpen(false);
    flash("Unidad cambiada correctamente", 2000);
  }
  async function unassignDevice() {
    const enteredPin = changeUnitPin;
    setChangeUnitPin("");
    const valid = await verifyAdminPin(enteredPin);
    if (valid !== true) {
      if (valid === false) denyPin(true);
      return;
    }
    if (records.some((record) => !record.synced)) {
      return flash(
        "No se puede retirar la asignación: hay registros pendientes de sincronizar",
      );
    }
    await forgetRecoverySession().catch(() => {});
    localStorage.removeItem(AUTH_IDENTITY_KEY);
    localStorage.removeItem(KEY.unit);
    localStorage.removeItem(UNIT_CHECKLIST_KEY);
    localStorage.removeItem(KEY.lot);
    localStorage.removeItem(KEY.shift);
    localStorage.removeItem(DEVICE_AUTH_CACHE);
    localStorage.removeItem("cma_svb_checklist_context_v1");
    setDeviceAuth({ checked: true, enforcement: true, authorized: false, unit: "", version: 0 });
    setUnit("");
    setLot("");
    setSelectedLot("");
    setSelectedZone("");
    setSelectedShiftStart("");
    setChangeZone("");
    setNextUnit("");
    setChangeShiftStart("");
    setChangeUnitOpen(false);
    flash("Móvil sin asignar. Ya puedes configurarlo de nuevo");
  }
  async function loadRemoteStock(timeoutMs = 20000) {
    if (!stockScopeAllowed) return;
    const request = ++stockLoadSequence.current;
    setStockRemoteLoaded(false);
    setStockRemoteLoading(true);
    const controller = new AbortController();
    try {
      // The deadline includes session recovery and all queries. Aborted/late
      // responses never reach the state setters below or block the next attempt.
      const { data, materialSettings } = await boundedReplenishment(async () => {
      await ensureAnonymousSession();
      if (controller.signal.aborted) throw new Error('STOCK_READ_ABORTED');
      const inventoryResults = await Promise.all(
        Object.values(STOCK_REMOTE_IDS).map((warehouseId) =>
          supabase
            .from("warehouse_inventory")
            .select("warehouse_id,material,quantity,minimum_quantity,minimum_base_quantity,safety_percentage,pending_replenishment")
            .eq("warehouse_id", warehouseId).abortSignal(controller.signal),
        ),
      );
      const failed = inventoryResults.find((result) => result.error);
      if (failed) throw failed.error;
      const data = inventoryResults.flatMap((result) => result.data || []);
      const { data: materialSettings, error: materialSettingsError } = await supabase
        .rpc("get_material_configuration", {
          p_lot: stockDemoLot,
          p_zone: stockDemoZone,
        }).abortSignal(controller.signal);
      if (materialSettingsError) throw materialSettingsError;
      return { data, materialSettings };
      }, null, timeoutMs);
      const levels = Object.fromEntries(
        STOCK_DEMO_LOCATIONS.map((location) => [location, stockLevel({}, 0)]),
      );
      const minimums = Object.fromEntries(
        STOCK_DEMO_LOCATIONS.map((location) => [location, stockLevel({}, 0)]),
      );
      const minimumBases = Object.fromEntries(
        STOCK_DEMO_LOCATIONS.map((location) => [location, stockLevel({}, 0)]),
      );
      const safetyPercentages = Object.fromEntries(
        STOCK_DEMO_LOCATIONS.map((location) => [location, stockLevel({}, 30)]),
      );
      const pendingReplenishment = Object.fromEntries(
        STOCK_DEMO_LOCATIONS.map((location) => [location, stockLevel({}, 0)]),
      );
      (data || []).forEach((row) => {
        const location = Object.keys(STOCK_REMOTE_IDS).find(
          (name) => STOCK_REMOTE_IDS[name] === row.warehouse_id,
        );
        if (location) {
          levels[location][row.material] = Number(row.quantity);
          minimums[location][row.material] = Number(row.minimum_quantity || 0);
          minimumBases[location][row.material] = Number(row.minimum_base_quantity || 0);
          safetyPercentages[location][row.material] = Number(row.safety_percentage ?? 30);
          pendingReplenishment[location][row.material] = Number(row.pending_replenishment || 0);
        }
      });
      if (request !== stockLoadSequence.current) return;
      setStockDemo({ levels, movements: [] });
      setStockRemoteLoaded(true);
      setStockMinimums(minimums);
      setStockMinimumBases(minimumBases);
      setStockSafetyPercentages(safetyPercentages);
      setStockPendingReplenishment(pendingReplenishment);
      setStockMaterialTypes(Object.fromEntries(
        (materialSettings || []).map((item) => [item.material, item.supply_type]),
      ));
      const scopedVisibility = materialVisibilityFromRows(MATERIALS, DEFAULT_MATERIAL_VISIBILITY, materialSettings);
      setMaterialVisibility(scopedVisibility);
      saveMaterialVisibility(localStorage, scopedVisibility, stockDemoLot, stockDemoZone);
      return { levels, minimums, minimumBases, safetyPercentages, pendingReplenishment,
        groups: replenishmentGroups(STOCK_DEMO_LOCATIONS,STOCK_DEMO_MATERIALS,levels,minimums,pendingReplenishment,
          Object.fromEntries((materialSettings || []).map(item=>[item.material,item.supply_type]))) };
    } catch (error) {
      if (request !== stockLoadSequence.current) return;
      flash("No se ha podido cargar el inventario");
      return null;
    } finally {
      controller.abort();
      if (request === stockLoadSequence.current) setStockRemoteLoading(false);
    }
  }
  function openStockPicker(type) {
    if (!stockScopeAllowed || !stockRemoteLoaded || stockRemoteLoading) return;
    if (type === "transfer" && !STOCK_DEMO_LOCATIONS.slice(1).includes(stockDemoTarget)) {
      return flash("Selecciona un subalmacén de esta zona");
    }
    setStockPickerSearch("");
    setStockPickerQuantities({});
    setStockPickerTarget(type === "transfer" ? stockDemoTarget : "");
    setStockPickerOpen(type);
  }
  function changeStockPickerQuantity(material, amount) {
    setStockPickerQuantities((current) => ({
      ...current,
      [material]: Math.max(0, Number(current[material] || 0) + amount),
    }));
  }
  async function applyStockPicker() {
    if (!stockScopeAllowed || !stockRemoteLoaded || stockRemoteLoading) return;
    if (stockPickerOpen === "transfer" && !STOCK_DEMO_LOCATIONS.slice(1).includes(stockPickerTarget)) {
      return flash("Selecciona un subalmacén de esta zona");
    }
    const selected = Object.entries(stockPickerQuantities).filter(
      ([, quantity]) => Number(quantity) > 0,
    );
    if (!selected.length) return flash("Selecciona al menos un material");
    const items = Object.fromEntries(
      selected.map(([material, quantity]) => [material, Number(quantity)]),
    );
    try {
      await ensureAnonymousSession();
      if (stockPickerOpen === "entry") {
        const { error } = await supabase.rpc("receive_central_stock", {
          p_warehouse_id: STOCK_REMOTE_IDS[STOCK_DEMO_CENTRAL],
          p_items: items,
        });
        if (error) throw error;
        flash(`Entrada registrada en ${STOCK_DEMO_CENTRAL}`);
      } else if (stockPickerOpen === "transfer") {
        const transferChecks = Object.entries(items).map(([material, quantity]) => {
          const current = Number(stockDemo.levels[STOCK_DEMO_CENTRAL]?.[material] || 0);
          const minimum = Number(stockMinimums[STOCK_DEMO_CENTRAL]?.[material] || 0);
          const requested = Number(quantity);
          return { material, current, minimum, requested, remaining: current - requested };
        });
        const insufficientMaterials = transferChecks.filter((item) => item.remaining < 0);
        if (insufficientMaterials.length) {
          const details = insufficientMaterials
            .map((item) => `${materialLabel(item.material)}: hay ${item.current} y solicitas ${item.requested}`)
            .join("\n");
          alert(`No hay suficiente material en el almacén central:\n\n${details}`);
          return;
        }
        const belowMinimumMaterials = transferChecks.filter((item) => item.remaining < item.minimum);
        if (belowMinimumMaterials.length) {
          const details = belowMinimumMaterials
            .map((item) => `${materialLabel(item.material)}: quedarán ${item.remaining} (mínimo ${item.minimum})`)
            .join("\n");
          if (!confirm(
            `Hay existencias suficientes, pero estos materiales quedarán por debajo del mínimo del almacén central:\n\n${details}\n\n¿Quieres continuar por una necesidad excepcional?`,
          )) return;
        }
        const { error } = await supabase.rpc("transfer_stock_recorded", {
          p_origin_id: STOCK_REMOTE_IDS[STOCK_DEMO_CENTRAL],
          p_destination_id: STOCK_REMOTE_IDS[stockPickerTarget],
          p_items: items,
        });
        if (error) throw error;
        flash("Reposición del subalmacén confirmada");
      } else {
        return flash("La simulación de consumo está desactivada");
      }
      setStockPickerOpen("");
      setStockPickerTarget("");
      await loadRemoteStock();
    } catch (error) {
      const insufficient = String(error?.message || "").includes("Insufficient stock");
      flash(
        insufficient
          ? "No hay suficiente material en el almacén central"
          : "No se ha podido guardar el movimiento de stock",
      );
    }
  }
  async function openStockHistory() {
    setStockHistoryMessage("");
    setStockHistoryOpen(true);
  }
  async function changeMaterialSupplyType(material, supplyType) {
    if (!adminCanAccessAllZones || !["standard", "supervisor"].includes(supplyType)) return;
    setStockMaterialTypeSaving(material);
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("set_material_configuration", {
        p_lot: stockDemoLot,
        p_zone: stockDemoZone,
        p_material: material,
        p_supply_type: supplyType,
        p_unit_visible: materialVisibility[material] !== false,
      });
      if (error) throw error;
      if (!Number.isInteger(data) || data < 1) throw new Error("MATERIAL_CONFIGURATION_NOT_SAVED");
      setStockMaterialTypes((current) => ({ ...current, [material]: supplyType }));
      materialReadCache.current?.clear();
      flash(supplyType === "supervisor" ? "Material clasificado como supervisor" : "Material clasificado como estándar");
    } catch {
      flash("No se ha podido cambiar el tipo de material");
    } finally {
      setStockMaterialTypeSaving("");
    }
  }
  async function discardConflictingPendingAndRecover() {
    const currentUnit=localStorage.getItem(KEY.unit), targetLot=localStorage.getItem(KEY.lot) || lot;
    const guard=guardState(currentUnit,localStorage.getItem(KEY.shift));
    if(!currentUnit || !guard.active) return flash('No hay una guardia activa para recuperar');
    const pin=guardRecoveryPin;
    setGuardRecoveryPin("");
    const authorized=await verifyAdminPin(pin);
    if(authorized!==true) return;
    const original=getRecords();
    const scope={unit:currentUnit,lot:targetLot,guardCode:guard.code};
    const {affected}=isolateGuardPending(original,scope);
    if(!affected.length) {setGuardRecoveryBlocked(false);setGuardRecoveryPinOpen(false);return flash('No hay consumos conflictivos en la guardia actual');}
    setSyncing(true);
    try {
      await recoverGuardPendingTransaction({
        records:original,
        scope,
        persist:(next)=>{saveRecords(next);setRecords(next);},
        recover:async()=>{
          localStorage.setItem(GUARD_HANDOFF_KEY,JSON.stringify({unit:currentUnit,lot:targetLot}));
          await prepareDeviceGuard(currentUnit);
        },
      });
      setGuardRecoveryBlocked(false);
      setGuardRecoveryPinOpen(false);
      flash(`Guardia recuperada. Se ha descartado solo el pendiente local de ${guard.code}; los datos confirmados y las demás guardias se conservan.`,7000);
    } catch(error) {
      // If the server baseline cannot be restored, restore the exact local
      // state too. A failed recovery must never cause a second data loss.
      setGuardRecoveryBlocked(true);
      flash(recoveryErrorMessage(error),7000);
    } finally {setSyncing(false);}
  }
  async function changeMaterialUnitVisibility(material, visible) {
    if (!adminCanAccessAllZones) return;
    setStockMaterialTypeSaving(material);
    try {
      await ensureAnonymousSession();
      const { data, error } = await supabase.rpc("set_material_configuration", {
        p_lot: stockDemoLot,
        p_zone: stockDemoZone,
        p_material: material,
        p_supply_type: stockMaterialTypes[material] || "standard",
        p_unit_visible: visible,
      });
      if (error) throw error;
      if (!Number.isInteger(data) || data < 1) throw new Error("MATERIAL_CONFIGURATION_NOT_SAVED");
      const next = { ...materialVisibility, [material]: visible };
      materialReadCache.current?.clear();
      setMaterialVisibility(next);
      saveMaterialVisibility(localStorage, next, stockDemoLot, stockDemoZone);
      flash(visible ? "Material visible para las unidades" : "Material oculto para las unidades");
    } catch {
      flash("No se ha podido cambiar la visibilidad del material");
    } finally {
      setStockMaterialTypeSaving("");
    }
  }
  async function exportStockHistoryExcel() {
    if (stockHistoryLoading || !stockScopeAllowed) return;
    setStockHistoryMessage("");
    if (!stockHistoryFrom || !stockHistoryTo) {
      return setStockHistoryMessage("Selecciona la fecha inicial y la fecha final");
    }
    if (stockHistoryFrom > stockHistoryTo) {
      return setStockHistoryMessage("El periodo seleccionado no es correcto");
    }
    if (stockHistoryDestination && !stockScope.warehouseIds.includes(stockHistoryDestination)) {
      return setStockHistoryMessage("Selecciona un destino de esta zona");
    }
    setStockHistoryLoading(true);
    const locationName = (id) => Object.keys(STOCK_REMOTE_IDS).find((name) => STOCK_REMOTE_IDS[name] === id) || id;
    const filtered = [];
    try {
      await ensureAnonymousSession();
      const pageSize = 1000;
      let offset = 0;
      while (true) {
        let query = supabase
          .from("stock_movements")
          .select("id,warehouse_id,material,delta,movement_type,created_at,operation_id,performed_role,performed_zone,performed_name,previous_quantity,new_quantity")
          .in("movement_type", ["central_receipt", "transfer_in", "inventory_adjustment"])
          .in("warehouse_id", stockScope.warehouseIds)
          .gte("created_at", `${stockHistoryFrom}T00:00:00.000Z`)
          .lte("created_at", `${stockHistoryTo}T23:59:59.999Z`)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (stockHistoryDestination) query = query.eq("warehouse_id", stockHistoryDestination);
        const { data, error } = await query;
        if (error) throw error;
        filtered.push(...(data || []));
        if (!data || data.length < pageSize) break;
        offset += pageSize;
      }
    } catch {
      setStockHistoryLoading(false);
      return setStockHistoryMessage("No se ha podido descargar el historial de movimientos. Puedes volver a intentarlo.");
    }
    if (!filtered.length) {
      setStockHistoryLoading(false);
      return setStockHistoryMessage("No hay movimientos para exportar con estos filtros. Puedes cambiar las fechas o el destino.");
    }
    try {
    const operationNumbers = new Map();
    let nextOperation = 1;
    const rows = filtered.map((row) => {
      const key = row.operation_id || `legacy-${row.id}`;
      if (!operationNumbers.has(key)) operationNumbers.set(key, nextOperation++);
      const date = new Date(row.created_at);
      return {
        "N.º operación": operationNumbers.get(key),
        Fecha: date.toLocaleDateString("es-ES"),
        Hora: date.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
        "Tipo de movimiento": row.movement_type === "central_receipt"
          ? "Entrada al almacén central"
          : row.movement_type === "inventory_adjustment"
            ? "Ajuste manual de inventario"
            : "Traslado a subalmacén",
        Origen: row.movement_type === "central_receipt"
          ? "Entrada externa"
          : row.movement_type === "inventory_adjustment"
            ? locationName(row.warehouse_id)
            : STOCK_DEMO_CENTRAL,
        Destino: locationName(row.warehouse_id),
        "Realizado por": row.performed_name || (row.performed_role === "owner"
          ? "Propietario"
          : row.performed_role === "logistics"
            ? "Logística"
            : row.performed_role === "supervisor"
              ? `Supervisión ${row.performed_zone || ""}`
              : "No registrado"),
        Material: materialLabel(row.material),
        Cantidad: row.movement_type === "inventory_adjustment" ? "" : Math.abs(Number(row.delta || 0)),
        "Cantidad anterior": row.movement_type === "inventory_adjustment" ? Number(row.previous_quantity) : "",
        "Cantidad nueva": row.movement_type === "inventory_adjustment" ? Number(row.new_quantity) : "",
        Diferencia: row.movement_type === "inventory_adjustment" ? Number(row.delta || 0) : "",
      };
    });
    const XLSX = await import("xlsx-js-style");
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 14 }, { wch: 13 }, { wch: 9 }, { wch: 30 }, { wch: 24 }, { wch: 35 }, { wch: 22 }, { wch: 46 }, { wch: 12 }, { wch: 18 }, { wch: 16 }, { wch: 12 }];
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    for (let column = range.s.c; column <= range.e.c; column += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: column })];
      if (cell) cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "C8102E" } }, alignment: { horizontal: "center" } };
    }
    XLSX.utils.book_append_sheet(workbook, sheet, "Movimientos reales");
    const output = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([output], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `historial_movimientos_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    setStockHistoryLoading(false);
    setStockHistoryOpen(false);
    flash("Historial exportado en Excel");
    } catch {
      setStockHistoryMessage("No se ha podido generar el Excel. Puedes volver a intentarlo.");
    } finally {
      setStockHistoryLoading(false);
    }
  }
  async function openStockInventoryEditor() {
    if (stockRemoteLoading || !stockRemoteLoaded || !stockDemoReady || !STOCK_REMOTE_IDS[stockDemoLocation]) return;
    const target = { location: stockDemoLocation, id: STOCK_REMOTE_IDS[stockDemoLocation] };
    const fresh = await loadRemoteStock();
    if (!fresh || target.location !== stockDemoLocation || target.id !== STOCK_REMOTE_IDS[stockDemoLocation])
      return flash("El almacén seleccionado ha cambiado. Vuelve a abrir Editar inventario.");
    setStockInventoryTarget(target);
    const values = Object.fromEntries(
      STOCK_DEMO_MATERIALS.map((material) => [
        material,
        String(fresh.levels[target.location]?.[material] || 0),
      ]),
    );
    setStockInventoryEditSearch("");
    setStockInventoryDrafts(values);
    setStockInventoryOriginals(values);
    setStockInventoryEditOpen(true);
  }
  async function saveStockInventory() {
    if (stockInventorySaving) return;
    const target = stockInventoryTarget;
    if (!target || target.location !== stockDemoLocation || target.id !== STOCK_REMOTE_IDS[stockDemoLocation] || !stockDemoReady) {
      setStockInventoryEditOpen(false);
      return flash("El almacén seleccionado ha cambiado. Abre de nuevo Editar inventario.");
    }
    const changes = Object.fromEntries(
      Object.entries(stockInventoryDrafts)
        .filter(([material, value]) => String(value) !== String(stockInventoryOriginals[material]))
        .map(([material, value]) => [material, Number(value)]),
    );
    const invalid = Object.entries(stockInventoryDrafts)
      .filter(([material, value]) => String(value) !== String(stockInventoryOriginals[material]))
      .some(([, value]) => {
        const quantity = Number(value);
        return value === "" || !Number.isInteger(quantity) || quantity < 0;
      });
    if (invalid) return flash("Las existencias modificadas deben ser números enteros iguales o superiores a cero");
    if (!Object.keys(changes).length) {
      setStockInventoryEditOpen(false);
      return flash("No hay cambios en el inventario");
    }
    setStockInventorySaving(true);
    try {
      await Promise.race([
        ensureAnonymousSession(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("SESSION_TIMEOUT")), 20000)),
      ]);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const { error } = await supabase.rpc("set_inventory_quantities_optimistic", {
        p_warehouse_id: target.id,
        p_items: changes,
        p_expected: Object.fromEntries(Object.keys(changes).map((material) => [material, Number(stockInventoryOriginals[material])])),
      }).abortSignal(controller.signal);
      clearTimeout(timeout);
      if (error) throw error;
      setStockDemo((current) => ({
        ...current,
        levels: {
          ...current.levels,
          [target.location]: {
            ...current.levels[target.location],
            ...changes,
          },
        },
      }));
      setStockInventoryEditOpen(false);
      flash(`${Object.keys(changes).length} existencias actualizadas correctamente`);
    } catch (error) {
      console.error("No se ha podido guardar el inventario", error);
      if (String(error?.message || error).includes("INVENTORY_CONFLICT")) {
        setStockInventoryEditOpen(false);
        await loadRemoteStock();
        flash("El inventario ha cambiado desde otro dispositivo. Datos actualizados: revisa antes de guardar.", 5000);
      } else if (/ADMIN_ROLE_ACCESS_DENIED|ADMIN_ACCESS_REQUIRED/.test(String(error?.message || error))) {
        setStockInventoryEditOpen(false);
        setAdminOk(false);
        setAdminAccess(null);
        flash("La sesión de administración ha caducado. Entra de nuevo con tu código y repite el cambio.", 7000);
      } else if (/AbortError|SESSION_TIMEOUT|Failed to fetch|NetworkError|Load failed/i.test(String(error?.message || error))) {
        flash("El sistema tarda demasiado en responder. No se ha modificado el inventario; vuelve a intentarlo.", 7000);
      } else {
        const detail = String(error?.message || error || "ERROR_DESCONOCIDO").slice(0, 180);
        flash(`No se ha podido aplicar el cambio (${detail}). No se ha modificado el inventario.`, 9000);
      }
    } finally {
      setStockInventorySaving(false);
    }
  }
  async function openStockMinimumEditor() {
    if (!adminCanManageMinimums || !stockScopeAllowed || !stockRemoteLoaded || stockRemoteLoading || !STOCK_REMOTE_IDS[stockDemoLocation]) return;
    const targetLocation = stockDemoLocation,
      targetId = STOCK_REMOTE_IDS[targetLocation],
      editingSafety = targetLocation === STOCK_DEMO_CENTRAL,
      fresh = await loadRemoteStock();
    if (!fresh || targetLocation !== stockDemoLocation || targetId !== STOCK_REMOTE_IDS[stockDemoLocation])
      return flash("El almacén seleccionado ha cambiado. Vuelve a abrir Editar mínimos.");
    const values = Object.fromEntries(
      STOCK_DEMO_MATERIALS.map((material) => [
        material,
        String(editingSafety
          ? (fresh.safetyPercentages[targetLocation]?.[material] ?? 30)
          : (fresh.minimums[targetLocation]?.[material] || 0)),
      ]),
    );
    setStockMinimumSearch("");
    setStockMinimumDrafts(values);
    setStockMinimumOriginals(values);
    setStockMinimumOpen(true);
  }
  async function saveStockMinimums() {
    if (!adminCanManageMinimums || !stockScopeAllowed || !STOCK_REMOTE_IDS[stockDemoLocation]) return;
    const editingSafety = stockDemoLocation === STOCK_DEMO_CENTRAL;
    const invalid = Object.values(stockMinimumDrafts).some((value) => {
      const quantity = Number(value);
      return value === "" || !Number.isInteger(quantity) || quantity < 0 || (editingSafety && quantity > 200);
    });
    if (invalid) return flash(editingSafety
      ? "Los porcentajes deben ser números enteros entre 0 y 200"
      : "Todos los mínimos deben ser números enteros iguales o superiores a cero");
    const changes = Object.fromEntries(
      Object.entries(stockMinimumDrafts)
        .filter(([material, value]) => String(value) !== String(stockMinimumOriginals[material]))
        .map(([material, value]) => [material, Number(value)]),
    );
    if (!Object.keys(changes).length) {
      setStockMinimumOpen(false);
      return flash("No hay cambios en los mínimos");
    }
    try {
      await ensureAnonymousSession();
      const { error } = await supabase.rpc(editingSafety ? "set_safety_percentages_optimistic" : "set_inventory_minimums_optimistic", {
        p_warehouse_id: STOCK_REMOTE_IDS[stockDemoLocation],
        p_items: changes,
        p_expected: Object.fromEntries(Object.keys(changes).map((material) => [material, Number(stockMinimumOriginals[material])])),
      });
      if (error) throw error;
      // Supabase puede recalcular también el mínimo del almacén central.
      // Recargamos todos los almacenes para mostrar el resultado inmediatamente.
      await loadRemoteStock();
      setStockMinimumOpen(false);
      flash(editingSafety
        ? `${Object.keys(changes).length} márgenes de seguridad actualizados`
        : `${Object.keys(changes).length} mínimos actualizados correctamente`);
    } catch (error) {
      if (String(error?.message || error).includes("INVENTORY_CONFLICT")) {
        setStockMinimumOpen(false);
        await loadRemoteStock();
        flash("Los mínimos han cambiado desde otro dispositivo. Datos actualizados: revisa antes de guardar.", 5000);
      } else if (/ADMIN_MINIMUM_SCOPE_AMBIGUOUS/.test(String(error?.message || error))) {
        flash("No se puede identificar un único lote para este permiso de supervisión. Avisa al propietario para revisar el acceso.", 7000);
      } else if (/ADMIN_ROLE_ACCESS_DENIED|ADMIN_ACCESS_REQUIRED|ADMIN_ZONE_ACCESS_DENIED|WAREHOUSE_ACCESS_DENIED|ADMIN_MINIMUM_ACCESS_DENIED/.test(String(error?.message || error))) {
        flash("No tienes permiso para editar los mínimos de este almacén. Comprueba tu acceso y la zona seleccionada.", 7000);
      } else flash("No se han podido guardar los mínimos");
    }
  }
  async function exportStockInventory() {
    if (!stockScopeAllowed) return;
    try {
      setStockRemoteLoading(true);
      await ensureAnonymousSession();
      const results = await Promise.all(
        Object.entries(STOCK_REMOTE_IDS).map(async ([location, warehouseId]) => {
          const result = await supabase
            .from("warehouse_inventory")
            .select("material,quantity,minimum_quantity")
            .eq("warehouse_id", warehouseId)
            .order("material", { ascending: true });
          if (result.error) throw result.error;
          return [location, result.data || []];
        }),
      );
      const XLSX = await import("xlsx-js-style");
      const workbook = XLSX.utils.book_new();
      const usedNames = new Set();
      const sheetNameFor = (location) => {
        const base = location
          .replace(/^Almacén central /, "Central ")
          .replace(/^Subalmacén /, "Sub ")
          .replace(/[\\/?*:[\]]/g, " ")
          .slice(0, 31);
        let name = base || "Almacén";
        let suffix = 2;
        while (usedNames.has(name)) {
          const extra = ` ${suffix++}`;
          name = `${base.slice(0, 31 - extra.length)}${extra}`;
        }
        usedNames.add(name);
        return name;
      };
      results.forEach(([location, items]) => {
        const rows = items
          .map((item) => {
            const stock = Number(item.quantity || 0);
            const minimum = Number(item.minimum_quantity || 0);
            const status = stockMaterialTypes[item.material] === "supervisor"
              ? "Material supervisor"
              : minimum <= 0
                ? "Sin mínimo configurado"
              : stock < minimum
                ? "REPOSICIÓN NECESARIA"
                : "Stock correcto";
            return {
              Material: materialLabel(item.material),
              "Stock actual": stock,
              "Mínimo programado": minimum,
              "Margen sobre mínimo": stock - minimum,
              Estado: status,
            };
          })
          .sort((a, b) => a.Material.localeCompare(b.Material, "es", { sensitivity: "base", numeric: true }));
        const sheet = XLSX.utils.json_to_sheet(rows);
        sheet["!cols"] = [{ wch: 46 }, { wch: 14 }, { wch: 20 }, { wch: 21 }, { wch: 24 }];
        const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:E1");
        for (let column = range.s.c; column <= range.e.c; column += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: column })];
          if (cell) cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "C8102E" } }, alignment: { horizontal: "center" } };
        }
        rows.forEach((row, index) => {
          const style = row.Estado === "REPOSICIÓN NECESARIA"
            ? { fill: { fgColor: { rgb: "F4CCCC" } }, font: { color: { rgb: "9C0006" }, bold: true } }
            : row.Estado === "Stock correcto"
                ? { fill: { fgColor: { rgb: "D9EAD3" } }, font: { color: { rgb: "274E13" } } }
                : null;
          if (!style) return;
          for (let column = range.s.c; column <= range.e.c; column += 1) {
            const cell = sheet[XLSX.utils.encode_cell({ r: index + 1, c: column })];
            if (cell) cell.s = style;
          }
        });
        XLSX.utils.book_append_sheet(workbook, sheet, sheetNameFor(location));
      });
      const output = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
      const date = new Date().toISOString().slice(0, 10);
      saveAs(new Blob([output], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `inventario_almacenes_${date}.xlsx`);
      flash("Inventario de almacenes exportado");
    } catch (error) {
      flash("No se ha podido exportar el inventario de almacenes");
    } finally {
      setStockRemoteLoading(false);
    }
  }
  async function exportStockReplenishmentExcel() {
    if (!stockScopeAllowed || !stockRemoteLoaded || stockRemoteLoading) return;
    const XLSX = await import("xlsx-js-style");
    const { fitWorkbookToLandscapeA4 } = await import("./excel-print.js");
    const workbook = XLSX.utils.book_new();
    const usedNames = new Set();
    stockReplenishmentGroups.forEach((group) => {
      const rows = group.items.map((item) => ({
        Material: materialLabel(item.material),
        "Stock actual": item.quantity,
        "Mínimo": item.minimum,
        [group.location === STOCK_DEMO_CENTRAL ? "Pedir / recibir" : "Llevar desde central"]: item.replenish,
        Prioridad: item.urgent ? "BAJO MÍNIMO" : "CONSUMO PENDIENTE",
      }));
      const sheet = XLSX.utils.aoa_to_sheet([[group.location], ["Qué llevar a cada almacén"]]);
      XLSX.utils.sheet_add_json(sheet, rows, { origin: "A4" });
      sheet["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } }];
      sheet.A1.s = { font: { bold: true, sz: 18, color: { rgb: "C8102E" } }, alignment: { horizontal: "center", vertical: "center" } };
      sheet.A2.s = { font: { sz: 12 }, alignment: { horizontal: "center", vertical: "center" } };
      sheet["!rows"] = [{ hpt: 30 }, { hpt: 22 }, { hpt: 10 }, { hpt: 30 }];
      sheet["!cols"] = [{ wch: 46 }, { wch: 14 }, { wch: 12 }, { wch: 23 }, { wch: 22 }];
      const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:E1");
      for (let column = range.s.c; column <= range.e.c; column += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: 3, c: column })];
        if (cell) cell.s = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "C8102E" } }, alignment: { horizontal: "center" } };
      }
      rows.forEach((row, index) => {
        const style = row.Prioridad === "URGENTE"
          ? { fill: { fgColor: { rgb: "F4CCCC" } }, font: { color: { rgb: "9C0006" }, bold: true } }
          : { fill: { fgColor: { rgb: "FCE5CD" } }, font: { color: { rgb: "9C5700" }, bold: true } };
        for (let column = range.s.c; column <= range.e.c; column += 1) {
          const cell = sheet[XLSX.utils.encode_cell({ r: index + 4, c: column })];
          if (cell) cell.s = style;
        }
      });
      let base = group.location.replace(/^Almacén central /, "Central ").replace(/^Subalmacén /, "Sub ").replace(/[\\/?*:[\]]/g, " ").slice(0, 31) || "Almacén";
      let name = base;
      let suffix = 2;
      while (usedNames.has(name)) {
        const extra = ` ${suffix++}`;
        name = `${base.slice(0, 31 - extra.length)}${extra}`;
      }
      usedNames.add(name);
      XLSX.utils.book_append_sheet(workbook, sheet, name);
      workbook.Workbook ||= {};
      workbook.Workbook.Names ||= [];
      workbook.Workbook.Names.push({
        Name: "_xlnm.Print_Titles",
        Sheet: workbook.SheetNames.length - 1,
        Ref: `'${name.replace(/'/g, "''")}'!$1:$4`,
      });
    });
    const output = fitWorkbookToLandscapeA4(XLSX.write(workbook, { bookType: "xlsx", type: "array" }));
    saveAs(
      new Blob([output], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `lista_reposicion_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    flash("Lista de reposición exportada en Excel");
  }
  function exportStockReplenishmentPdf() {
    if (!stockScopeAllowed || !stockRemoteLoaded || stockRemoteLoading) return;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    let page = 0;
    const addHeader = (location) => {
      if (page > 0) doc.addPage();
      page += 1;
      doc.setFillColor(200, 16, 46);
      doc.rect(0, 0, 210, 27, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text("LISTA DE REPOSICION", 14, 12);
      doc.setFontSize(11);
      doc.text(location, 14, 20);
      doc.setTextColor(30, 45, 50);
    };
    stockReplenishmentGroups.forEach((group) => {
      addHeader(group.location);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(
        group.location === STOCK_DEMO_CENTRAL
          ? "Material que se debe pedir o recibir en el almacén central."
          : "Material que se debe llevar desde el almacén central.",
        14,
        34,
      );
      let y = 42;
      if (!group.items.length) {
        doc.setFontSize(11);
        doc.text("No hay materiales por debajo del mínimo.", 14, y);
        return;
      }
      group.items.forEach((item) => {
        if (y > 279) {
          addHeader(`${group.location} (continuación)`);
          y = 38;
        }
        if (item.urgent) doc.setFillColor(253, 226, 226);
        else doc.setFillColor(255, 240, 220);
        doc.roundedRect(12, y - 5, 186, 12, 2, 2, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(materialLabel(item.material), 16, y + 1, { maxWidth: 112 });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(`Stock ${item.quantity} | Minimo ${item.minimum}`, 130, y + 1);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(`${group.location === STOCK_DEMO_CENTRAL ? "PEDIR" : "LLEVAR"}: ${item.replenish}`, 194, y + 1, { align: "right" });
        y += 14;
      });
    });
    doc.save(`lista_reposicion_${new Date().toISOString().slice(0, 10)}.pdf`);
    flash("Lista de reposición exportada en PDF");
  }
  async function exportExcel(source = adminRecords, submissions = [], tsnuData = {}, svbChecklists = [], vehicleAudits = [], svbRoster = null, bpChecklists = [],slChecklists=[],virChecklists=[]) {
    if (!exportZone) return flash("Selecciona una supervisión");
    if (!exportFrom || !exportTo)
      return flash("Selecciona la fecha inicial y final");
    if (exportFrom > exportTo)
      return flash("La fecha inicial no puede ser posterior a la final");
    const XLSX = await import("xlsx-js-style"),
      timeText = (value) =>
        new Date(value).toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      submissionsFor = (r) =>
        submissions.filter(
          (submission) =>
            submission.unit === r.unit && submission.guard_code === r.id,
        ),
      selected = source.filter(
        (r) =>
          recordZone(r) === exportZone &&
          r.date >= exportFrom &&
          r.date <= exportTo,
      ),
      origin = (r) =>
        r.origin==='Auditor'?'Auditor':/^Material supervisor · /i.test(r.unit) ? "Supervisor" : "Unidad",
      rows = selected.map((r) => {
        const a = aggregate(r);
        return {
          "Fecha de guardia": r.date,
          "Inicio de guardia": r.time,
          "Tipo de registro": origin(r),
          Unidad: r.unit,
          Almacén: reportWarehouse(r.warehouse),
          "Contiene material crítico": recordCritical(r) ? "Sí" : "No",
          "Resumen de material":
            Object.entries(a)
              .map(([m, n]) => `${n} ${materialLabel(m)}`)
              .join(" · ") || "Sin material",
        };
      }).sort((a, b) =>
        String(a["Fecha de guardia"] || "").localeCompare(String(b["Fecha de guardia"] || "")) ||
        compareUnits(a.Unidad, b.Unidad) ||
        String(a["Inicio de guardia"] || "").localeCompare(String(b["Inicio de guardia"] || ""))),
      detail = [],
      critical = [],
      servicesByDay = {},
      tsnuShifts = (Array.isArray(tsnuData?.shifts) ? [...tsnuData.shifts] : []).sort((a, b) =>
        reportDateKey(a.started_at).localeCompare(reportDateKey(b.started_at)) ||
        compareUnits(a.unit, b.unit) || new Date(a.started_at) - new Date(b.started_at)),
      tsnuWithdrawals = Array.isArray(tsnuData?.withdrawals) ? tsnuData.withdrawals : [],
      tsnuShiftById = new Map(tsnuShifts.map((shift) => [shift.id, shift])),
      tsnuDetail = [],
      tsnuCritical = [];
    selected.forEach((r) => {
      const a = aggregate(r),
        base = {
          "Fecha de guardia": r.date,
          "Inicio de guardia": r.time,
          "Tipo de registro": origin(r),
          Unidad: r.unit,
          Almacén: reportWarehouse(r.warehouse),
        };
      Object.entries(a).forEach(([m, n]) => {
        const row = {
          ...base,
          "Material crítico": isCritical(m) ? "Sí" : "No",
          Material: materialLabel(m),
          Cantidad: n,
        };
        detail.push(row);
        if (isCritical(m)) critical.push({ ...base, Material: materialLabel(m), Cantidad: n });
      });
      if (Object.keys(a).length === 0)
        detail.push({
          ...base,
          "Material crítico": "No",
          Material: "Sin material",
          Cantidad: 0,
        });
      if (origin(r) === "Unidad") {
        servicesByDay[r.date] = (servicesByDay[r.date] || 0) + 1;
      }
    });
    tsnuWithdrawals.forEach((withdrawal) => {
      const shift = tsnuShiftById.get(withdrawal.shift_id) || {},
        when = new Date(withdrawal.created_at),
        base = {
          Fecha: when.toLocaleDateString("es-ES", {day:"2-digit",month:"2-digit",year:"numeric"}),
          Hora: when.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
          Servicio: "TSNU",
          Unidad: withdrawal.unit || shift.unit || "",
          Población: withdrawal.warehouse || shift.warehouse || "",
          Almacén: withdrawal.warehouse || shift.warehouse || "",
        };
      Object.entries(withdrawal.materials || {})
        .sort(([a], [b]) => materialLabel(a).localeCompare(materialLabel(b), "es", { sensitivity: "base", numeric: true }))
        .forEach(([material, quantity]) => {
          const row = { ...base, Material: materialLabel(material), Cantidad: Number(quantity) };
          tsnuDetail.push(row);
          if (isCritical(material)) tsnuCritical.push(row);
        });
    });
    const dailyRows = [],
      currentDay = new Date(`${exportFrom}T12:00:00`),
      lastDay = new Date(`${exportTo}T12:00:00`);
    while (currentDay <= lastDay) {
      const date = currentDay.toISOString().slice(0, 10),
        [year, month, day] = date.split("-"),
        guardCode = `${day}${month}${year.slice(-2)}`;
      Object.keys(SUPERVISIONS[exportZone] || {})
        .filter(unit=>reportUnitVisible(exportLot,exportZone,unit))
        .filter((unit) => !isSupervisorMaterial(unit))
        .sort((a, b) => a.localeCompare(b))
        .forEach((unit) => {
          const record = selected.find(
              (r) => r.unit === unit && r.id === guardCode,
            );
          dailyRows.push({
            "Fecha de guardia": date,
            Unidad: unit,
            Población: unitWarehouse(unit),
            Estado: record
              ? Object.keys(aggregate(record)).length
                ? "Enviado con consumo"
                : "Guardia finalizada - cero consumos"
              : "Sin registro",
          });
        });
      currentDay.setDate(currentDay.getDate() + 1);
    }
    // Cada cambio conserva su fecha y hora reales; un reenvío sin cambios
    // no vuelve a sumar consumos. El resumen diario se mantiene en Resumen.
    const supervisorDeliveries = supervisorReportEvents(submissions, exportZone, exportFrom, exportTo)
      .map(event => ({
        Fecha: event.date, Hora: event.time, Supervisor: event.unit,
        Almacén: reportWarehouse(event.warehouse), Material: materialLabel(event.material),
        "Cantidad registrada": event.quantity
      }));
    detail.sort((a, b) =>
      String(a["Fecha de guardia"] || "").localeCompare(String(b["Fecha de guardia"] || "")) ||
      compareUnits(a.Unidad, b.Unidad) ||
      String(a["Inicio de guardia"] || "").localeCompare(String(b["Inicio de guardia"] || "")) ||
      compareUnits(a.Material, b.Material));
    tsnuDetail.sort((a, b) =>
      String(a.Fecha || "").split("/").reverse().join("").localeCompare(String(b.Fecha || "").split("/").reverse().join("")) ||
      compareUnits(a.Unidad, b.Unidad) ||
      String(a.Hora || "").localeCompare(String(b.Hora || "")) ||
      compareUnits(a.Material, b.Material));
    dailyRows.sort((a, b) =>
      String(a["Fecha de guardia"] || "").localeCompare(String(b["Fecha de guardia"] || "")) ||
      compareUnits(a.Unidad, b.Unidad));
    const wb = XLSX.utils.book_new(),
      ws1 = XLSX.utils.json_to_sheet(rows),
      ws2 = XLSX.utils.json_to_sheet(detail),
      ws5 = XLSX.utils.json_to_sheet(dailyRows),
      ws6 = XLSX.utils.json_to_sheet(supervisorDeliveries),
      tsuDetail = detail.map((row) => ({
        Servicio: row["Tipo de registro"] === "Supervisor" ? "Supervisor" : "TSU",
        Fecha: /^\d{4}-\d{2}-\d{2}$/.test(row["Fecha de guardia"] || "")
          ? row["Fecha de guardia"].split("-").reverse().join("/")
          : row["Fecha de guardia"],
        Hora: row["Inicio de guardia"],
        Unidad: row.Unidad,
        Población: unitWarehouse(row.Unidad),
        Almacén: row.Almacén,
        Material: row.Material,
        Cantidad: row.Cantidad,
      })),
      generalDetail = [...tsuDetail, ...tsnuDetail].sort((a, b) =>
        reportDateKey(a.Fecha).localeCompare(reportDateKey(b.Fecha)) ||
        compareUnits(a.Unidad, b.Unidad) ||
        String(a.Hora || "").localeCompare(String(b.Hora || "")) ||
        String(a.Material || "").localeCompare(String(b.Material || ""), "es", { sensitivity: "base", numeric: true })
      ),
      checklistTsnuRows = withMissingChecklists(tsnuShifts.map(shift=>({...shift,guard_started_at:shift.started_at,submitted_at:shift.checklist_submitted_at})),tsnuData.roster || [],exportFrom,exportTo).map((shift) => {
        const answers = shift.checklist_answers || {},
          issues = Object.entries(answers).filter(([, value]) => value === "issue").map(([item]) => withChecklistNote(tsnuReportedItemLabel(item,answers),shift.checklist_notes,item));
        return {
          Fecha: shift.report_date ? shift.report_date.split('-').reverse().join('/') : new Date(shift.started_at).toLocaleDateString("es-ES", {timeZone:'Europe/Madrid',day:"2-digit",month:"2-digit",year:"numeric"}),
          "Inicio de guardia": shift.started_at ? new Date(shift.started_at).toLocaleTimeString("es-ES", {timeZone:'Europe/Madrid',hour:"2-digit",minute:"2-digit"}) : '',
          Unidad: shift.unit,
          Almacén: shift.warehouse || '',
          "Checklist enviado": shift.checklist_submitted_at ? "Sí" : "No",
          "Hora de checklist": shift.checklist_submitted_at ? new Date(shift.checklist_submitted_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "",
          Estado: !shift.checklist_submitted_at ? "No realizado" : issues.length ? "Con incidencia" : "Correcto",
          Incidencias: issues.join(" · "),
          "Guardia finalizada": shift.ended_at ? shift.close_source === "automatic" ? "Sí · Automática" : "Sí · Manual" : "No",
        };
      }),
      checklistTsuRecords = combinedTsuChecklists(svbChecklists,bpChecklists,svbRoster,exportFrom,exportTo,slChecklists,virChecklists),
      checklistTsuRows = checklistTsuRecords.map((checklist) => {
        const answers = checklist.answers || {},
          zoneNames = checklistReportZoneNames,
          issues = [];
        Object.entries(answers).filter(([zone])=>!zone.startsWith('_')).forEach(([zone, sections]) =>
          Object.entries(sections || {}).forEach(([section, items]) =>
            Object.entries(items || {}).forEach(([item, value]) => {
              if (value === "issue") {const note=svbIncidentNote(answers,zone,section,item);issues.push(`${zoneNames[zone] || zone} · ${section} · ${materialLabel(item)}${note?` — ${note}`:''}`);}
            }),
          ),
        );
        const zoneState = (zone) => checklistReportZoneState(checklist,zone,isBpUnit(checklist.unit));
        return {
          Fecha: checklist.report_date ? checklist.report_date.split('-').reverse().join('/') : new Date(checklist.guard_started_at).toLocaleDateString("es-ES", {timeZone:'Europe/Madrid',day:"2-digit",month:"2-digit",year:"numeric"}),
          "Inicio de guardia": checklist.guard_started_at ? new Date(checklist.guard_started_at).toLocaleTimeString("es-ES", {timeZone:'Europe/Madrid',hour:"2-digit",minute:"2-digit"}) : '',
          Unidad: checklist.unit,
          Población: reportUnitPopulation(LOTS, checklist.lot || exportLot, checklist.zone || exportZone, checklist.unit),
          Checklist: checklist.checklist_type || (/^SL\d+$/i.test(checklist.unit)?'SL · Logística':isBpUnit(checklist.unit) ? 'BP · Polivalente' : 'SVB'),
          Refuerzo: reportUnitReinforcement(checklist.lot || exportLot, checklist.zone || exportZone, checklist.unit),
          Vehículo: checklist.vehicle_label || '',
          "Fecha de envío": checklist.submitted_at ? madridDateTime(checklist.submitted_at).date : '',
          "Hora de checklist": checklist.submitted_at ? madridDateTime(checklist.submitted_at).time : '',
          Estado: !checklist.submitted_at ? "No realizado" : issues.length ? "Con incidencia" : "Correcto",
          "Zona izquierda": zoneState("left"),
          "Zona frontal": zoneState("front"),
          "Zona derecha": zoneState("right"),
          "Cabina de conducción": zoneState("cabin"),
          VIR: zoneState("vir"),
          "Puerta corredera izquierda": zoneState("door"),
          "Puerta trasera izquierda": zoneState("rear-left"),
          "Puerta trasera derecha": zoneState("rear-right"),
          "Debajo del colchón de vacío": zoneState("under-vacuum"),
          Incidencias: issues.join(" · ") || "—",
        };
      }),
      allCritical = [
        ...critical.map((row) => ({
          Servicio: row["Tipo de registro"] === "Supervisor" ? "Supervisor" : "TSU",
          Fecha: row["Fecha de guardia"],
          Hora: row["Inicio de guardia"],
          Unidad: row.Unidad,
          Población: unitWarehouse(row.Unidad),
          Almacén: row.Almacén,
          Material: row.Material,
          Cantidad: row.Cantidad,
        })),
        ...tsnuCritical,
      ].sort((a, b) =>
        reportDateKey(a.Fecha).localeCompare(reportDateKey(b.Fecha)) ||
        compareUnits(a.Unidad, b.Unidad) ||
        String(a.Material || "").localeCompare(String(b.Material || ""), "es", { sensitivity: "base", numeric: true })
      ),
      wsGeneral = XLSX.utils.json_to_sheet(generalDetail),
      wsTsu = XLSX.utils.json_to_sheet(tsuDetail),
      wsTsnu = XLSX.utils.json_to_sheet(tsnuDetail),
      wsChecklistTsnu = XLSX.utils.json_to_sheet(checklistTsnuRows),
      wsChecklistTsu = XLSX.utils.json_to_sheet(checklistTsuRows),
      criticalHeaders = [
        "Fecha de guardia",
        "Inicio de guardia",
        "Tipo de registro",
        "Unidad",
        "Almacén",
        "Material",
        "Cantidad",
      ],
      ws4 = XLSX.utils.aoa_to_sheet([["Servicio", "Fecha", "Hora", "Unidad", "Población", "Almacén", "Material", "Cantidad"]]);
    if (allCritical.length)
      XLSX.utils.sheet_add_json(ws4, allCritical, {
        origin: "A2",
        skipHeader: true,
        header: ["Servicio", "Fecha", "Hora", "Unidad", "Población", "Almacén", "Material", "Cantidad"],
      });
    const configure = (ws, widths) => {
      if (ws["!ref"]) ws["!autofilter"] = { ref: ws["!ref"] };
      ws["!cols"] = widths.map((w) => ({ wch: w }));
    };
    configure(ws1, [14, 12, 16, 18, 16, 24, 22, 55]);
    configure(ws2, [14, 12, 9, 18, 24, 22, 16, 42, 12]);
    configure(ws4, [14, 14, 10, 14, 24, 24, 42, 12]);
    configure(wsGeneral, [14, 14, 12, 14, 18, 24, 24, 42, 12]);
    configure(wsTsu, [14, 14, 12, 14, 18, 24, 24, 42, 12]);
    configure(wsTsnu, [14, 10, 12, 14, 24, 24, 42, 12]);
    configure(wsChecklistTsnu, checklistReportWidths(checklistTsnuRows));
    configure(wsChecklistTsu, checklistReportWidths(checklistTsuRows));
    colorChecklistReportRows(XLSX, wsChecklistTsnu, checklistTsnuRows);
    colorChecklistReportRows(XLSX, wsChecklistTsu, checklistTsuRows);
    const wsChecklistIncidents = addChecklistIncidentDetails(XLSX, wsChecklistTsu, checklistTsuRows, checklistTsuRecords, materialLabel);
    configure(ws5, [16, 12, 28, 38, 18]);
    configure(ws6, [14, 10, 16, 28, 22, 42, 20, 14]);
    const dailyHeaderStyle = {
        fill: { fgColor: { rgb: "D71920" } },
        font: { bold: true, color: { rgb: "FFFFFF" } },
        alignment: { vertical: "center", horizontal: "center" },
      },
      dailyGoodStyle = {
        fill: { fgColor: { rgb: "E2F0D9" } },
        font: { color: { rgb: "006100" } },
        border: { bottom: { style: "thin", color: { rgb: "A9D18E" } } },
      },
      dailyMissingStyle = {
        fill: { fgColor: { rgb: "FCE8E6" } },
        font: { color: { rgb: "9C0006" } },
        border: { bottom: { style: "thin", color: { rgb: "F4B7B2" } } },
      };
    for (let column = 0; column < 5; column += 1) {
      const headerCell = ws5[XLSX.utils.encode_cell({ r: 0, c: column })];
      if (headerCell) headerCell.s = dailyHeaderStyle;
    }
    dailyRows.forEach((row, rowIndex) => {
      const style = row.Estado === "Sin registro" ? dailyMissingStyle : dailyGoodStyle;
      for (let column = 0; column < 5; column += 1) {
        const cell = ws5[XLSX.utils.encode_cell({ r: rowIndex + 1, c: column })];
        if (cell) cell.s = style;
      }
    });
    XLSX.utils.book_append_sheet(wb, wsGeneral, "Resumen general");
    XLSX.utils.book_append_sheet(wb, wsChecklistTsu, "Checklist SVB");
    if(svbRoster===null) XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([{Aviso:'Control de pendientes no disponible: falta actualizar la función de informes. Este listado contiene solo los registros recibidos.'}]),'Aviso pendientes');
    wsChecklistIncidents.forEach(({sheet,name})=>XLSX.utils.book_append_sheet(wb, sheet, name));
    const auditReport=vehicleAuditReport(XLSX,vehicleAudits,materialLabel,madridDateTime);
    XLSX.utils.book_append_sheet(wb, auditReport.summary, "Auditorías vehículos");
    auditReport.details.forEach(({sheet,name})=>XLSX.utils.book_append_sheet(wb,sheet,name));
    XLSX.utils.book_append_sheet(wb, wsTsu, "Consumo TSU");
    XLSX.utils.book_append_sheet(wb, wsTsnu, "Consumo TSNU");
    XLSX.utils.book_append_sheet(wb, ws1, "Resumen guardias TSU");
    XLSX.utils.book_append_sheet(wb, ws5, "Control diario unidades");
    XLSX.utils.book_append_sheet(wb, ws6, "Entregas supervisor");
    XLSX.utils.book_append_sheet(wb, ws2, "Detalle consumo");
    XLSX.utils.book_append_sheet(wb, ws4, "Material crítico");
    XLSX.utils.book_append_sheet(wb, wsChecklistTsnu, "Checklist TSNU");
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(
      new Blob([out], { type: "application/octet-stream" }),
      "control_material_ambulancias.xlsx",
    );
    setExportOpen(false);
  }
  function exportPdf(source = adminRecords, submissions = [], tsnuData = {}) {
    if (!exportZone) return flash("Selecciona una supervisión");
    if (!exportFrom || !exportTo)
      return flash("Selecciona la fecha inicial y final");
    if (exportFrom > exportTo)
      return flash("La fecha inicial no puede ser posterior a la final");
    const criticalCategory = (m) => {
        const name = m.toLowerCase();
        return name.includes("kit quemados")
          ? "Kit quemados"
          : name.includes("torniquet")
            ? "Torniquet"
            : name.includes("faixa") || name.includes("faja")
              ? "Faja p\u00e9lvica"
              : name.includes("dea")
                ? "Parches DEA"
                : name.includes("schiller")
                  ? "Parches Schiller"
                  : "";
      },
      tsnuShifts = (Array.isArray(tsnuData?.shifts) ? [...tsnuData.shifts] : []).sort((a, b) =>
        reportDateKey(a.started_at).localeCompare(reportDateKey(b.started_at)) ||
        compareUnits(a.unit, b.unit) || new Date(a.started_at) - new Date(b.started_at)),
      tsnuWithdrawals = Array.isArray(tsnuData?.withdrawals) ? tsnuData.withdrawals : [],
      tsnuShiftById = new Map(tsnuShifts.map((shift) => [shift.id, shift])),
      tsnuWarehouseByUnit = new Map(tsnuShifts.map((shift) => [shift.unit, shift.warehouse || ""])),
      unitWithBase = (u) =>
        /^(Material supervisor|Auditor) · /i.test(u)
          ? u
          : u + " — " + (unitWarehouse(u) || tsnuWarehouseByUnit.get(u) || ""),
      selected = source.filter(
        (r) =>
          recordZone(r) === exportZone &&
          r.date >= exportFrom &&
          r.date <= exportTo,
      ),
      services = {},
      materials = {},
      unitMaterials = {},
      supervisorMaterials = {},
      warehouses = {},
      criticalUnits = {},
      weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    const submissionTime = (value) =>
        new Date(value).toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      reportUnitList = Object.keys(SUPERVISIONS[exportZone] || {})
        .filter(unit=>reportUnitVisible(exportLot,exportZone,unit))
        .filter((unit) => !isSupervisorMaterial(unit))
        .sort((a, b) => a.localeCompare(b)),
      complianceRows = [],
      complianceDay = new Date(`${exportFrom}T12:00:00`),
      complianceLastDay = new Date(`${exportTo}T12:00:00`);
    while (complianceDay <= complianceLastDay) {
      const date = complianceDay.toISOString().slice(0, 10),
        [year, month, day] = date.split("-"),
        guardCode = `${day}${month}${year.slice(-2)}`;
      reportUnitList.forEach((reportUnit) => {
        const record = selected.find(
            (item) => item.unit === reportUnit && item.id === guardCode,
          ),
          sends = submissions.filter(
            (submission) =>
              submission.unit === reportUnit &&
              submission.guard_code === guardCode,
          );
        complianceRows.push([
          date,
          reportUnit,
          unitWarehouse(reportUnit),
          record
            ? Object.keys(aggregate(record)).length
              ? "CONSUMO"
              : "CERO CONSUMOS"
            : "SIN REGISTRO",
          sends[0] ? submissionTime(sends[0].submitted_at) : record ? submissionTime(record.createdAt) : "",
          sends.at(-1) ? submissionTime(sends.at(-1).submitted_at) : record ? submissionTime(record.updatedAt) : "",
          record ? sends.length || 1 : 0,
        ]);
      });
      complianceDay.setDate(complianceDay.getDate() + 1);
    }
    selected.forEach((r) => {
      const isSupervisor = r.origin==='Auditor'||/^Material supervisor · /i.test(r.unit),
        used = aggregate(r);
      if (!isSupervisor) {
        services[r.unit] = (services[r.unit] || 0) + 1;
        weekdayTotals[(new Date(r.date + "T12:00:00").getDay() + 6) % 7]++;
      }
      const warehouse = reportWarehouse(r.warehouse);
      warehouses[warehouse] = warehouses[warehouse] || {};
      Object.entries(used).forEach(([m, n]) => {
        const quantity = Number(n);
        materials[m] = (materials[m] || 0) + quantity;
        if (!isSupervisor)
          unitMaterials[r.unit] = (unitMaterials[r.unit] || 0) + quantity;
        else supervisorMaterials[m] = (supervisorMaterials[m] || 0) + quantity;
        const critical = criticalCategory(m);
        if (critical) {
          criticalUnits[r.unit] = criticalUnits[r.unit] || {};
          criticalUnits[r.unit][critical] =
            (criticalUnits[r.unit][critical] || 0) + quantity;
        }
        warehouses[warehouse][m] = (warehouses[warehouse][m] || 0) + quantity;
      });
    });
    tsnuWithdrawals.forEach((withdrawal) => {
      const shift = tsnuShiftById.get(withdrawal.shift_id) || {},
        unit = withdrawal.unit || shift.unit || "TSNU",
        warehouse = reportWarehouse(withdrawal.warehouse || shift.warehouse),
        used = withdrawal.materials || {};
      warehouses[warehouse] = warehouses[warehouse] || {};
      Object.entries(used).forEach(([m, n]) => {
        const quantity = Number(n);
        materials[m] = (materials[m] || 0) + quantity;
        unitMaterials[unit] = (unitMaterials[unit] || 0) + quantity;
        const critical = criticalCategory(m);
        if (critical) {
          criticalUnits[unit] = criticalUnits[unit] || {};
          criticalUnits[unit][critical] = (criticalUnits[unit][critical] || 0) + quantity;
        }
        warehouses[warehouse][m] = (warehouses[warehouse][m] || 0) + quantity;
      });
    });
    Object.keys(SUPERVISIONS[exportZone] || {})
      .filter(unit=>reportUnitVisible(exportLot,exportZone,unit))
      .filter((u) => !isSupervisorMaterial(u))
      .forEach((u) => {
        services[u] = services[u] || 0;
        unitMaterials[u] = unitMaterials[u] || 0;
      });
    const serviceRows = Object.entries(services).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      ),
      weekdayRows = [
        "Lunes",
        "Martes",
        "Miércoles",
        "Jueves",
        "Viernes",
        "Sábado",
        "Domingo",
      ].map((day, index) => [day, weekdayTotals[index]]),
      materialRows = Object.entries(materials).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      ),
      unitMaterialRows = Object.entries(unitMaterials).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      ),
      supervisorMaterialRows = Object.entries(supervisorMaterials).sort(
        ([a], [b]) => a.localeCompare(b),
      ),
      warehouseRows = Object.entries(warehouses)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([warehouse, items]) => [
          warehouse,
          Object.entries(items).sort(([a], [b]) => a.localeCompare(b)),
        ]),
      topMaterialRows = materialRows.slice(0, 12),
      tsuGuardTotal = selected.filter((record) => !/^Material supervisor · /i.test(record.unit)).length,
      tsnuShiftTotal = tsnuShifts.length,
      serviceTotal = serviceRows.reduce((sum, [, value]) => sum + value, 0),
      totalMaterial = materialRows.reduce((sum, [, value]) => sum + value, 0),
      unitPercentRows = unitMaterialRows.map(([unit, value]) => [
        unit,
        value,
        totalMaterial ? (100 * value) / totalMaterial : 0,
      ]),
      topMaterialUnit = unitPercentRows[0],
      inactiveUnits = serviceRows
        .filter(([, value]) => value === 0)
        .map(([unit]) => unit),
      criticalMatrixRows = Object.entries(criticalUnits)
        .sort(
          ([a], [b]) =>
            (unitWarehouse(a) || tsnuWarehouseByUnit.get(a) || "").localeCompare(unitWarehouse(b) || tsnuWarehouseByUnit.get(b) || "") ||
            a.localeCompare(b),
        )
        .map(([unit, items]) => [
          unitWithBase(unit),
          items["Faja p\u00e9lvica"] || 0,
          items["Parches DEA"] || 0,
          items["Parches Schiller"] || 0,
          items["Torniquet"] || 0,
          items["Kit quemados"] || 0,
        ]),
      doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    let firstPage = true;
    const header = (page) => {
      doc.setFillColor(255, 30, 40);
      doc.rect(0, 0, 297, 18, "F");
      doc.addImage(FALCK_PDF_LOGO, "PNG", 270, 2, 14, 14);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("FALCK | INFORME DE SUPERVISIÓN", 15, 7);
      doc.setFontSize(20);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.text(exportZone.toUpperCase(), 148.5, 15, {
        align: "center",
        renderingMode: "fillThenStroke",
      });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(22, 50, 58);
      doc.setFontSize(10);
      doc.text("Periodo: " + exportFrom + " a " + exportTo, 15, 27);
      doc.setFontSize(8);
      doc.text("Página " + page, 276, 27, { align: "right" });
    };
    const card = (x, label, value, rgb) => {
      doc.setFillColor(...rgb);
      doc.roundedRect(x, 42, 66, 18, 3, 3, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text(label, x + 33, 49, { align: "center" });
      doc.setFontSize(15);
      doc.text(String(value), x + 33, 57, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(22, 50, 58);
    };
    const compactUnitCharts = (rows) => {
      doc.setFontSize(13);
      doc.text("Material consumido por unidad (TSU + TSNU)", 15, 88);
      doc.text("Material consumido por unidad (TSU + TSNU)", 151, 88);
      if (!rows.length) {
        doc.setFontSize(10);
        doc.text("No hay consumo en este periodo.", 15, 100);
        return;
      }
      const maximum = Math.max(...rows.map(([, value]) => value), 1);
      rows.slice(0, 24).forEach(([label, value], index) => {
        const column = Math.floor(index / 12),
          row = index % 12,
          x = 15 + column * 136,
          y = 95 + row * 8,
          width = (80 * value) / maximum;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(String(label), x, y + 4.5, { maxWidth: 27 });
        const labelEnd = Math.min(
          x + 27,
          x + doc.getTextWidth(String(label)) + 2,
        );
        doc.setDrawColor(120, 130, 134);
        doc.setLineWidth(0.45);
        doc.setLineDashPattern([1, 1], 0);
        doc.line(labelEnd, y + 2.5, x + 23, y + 2.5);
        doc.setLineDashPattern([], 0);
        doc.setFillColor(232, 237, 240);
        doc.roundedRect(x + 24, y, 88, 5, 1, 1, "F");
        doc.setFillColor(215, 25, 32);
        doc.roundedRect(x + 24, y, width, 5, 1, 1, "F");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(String(value), x + 118, y + 4);
      });
      if (rows.length > 24) {
        doc.setFontSize(8);
        doc.setTextColor(107, 125, 131);
        doc.text(
          "El resto de unidades continúa en las páginas siguientes.",
          15,
          196,
        );
        doc.setTextColor(22, 50, 58);
      }
    };
    const summary = () => {
      header(1);
      doc.setFontSize(15);
      doc.text("Resumen operativo TSU + TSNU", 15, 37);
      card(5, "Guardias TSU", tsuGuardTotal, [11, 95, 115]);
      card(79, "Material consumido", totalMaterial, [215, 25, 32]);
      card(153, "Guardias TSNU", tsnuShiftTotal, [232, 117, 0]);
      card(227, "Unidades TSU + TSNU", serviceRows.length + new Set(tsnuShifts.map((shift) => shift.unit)).size, [11, 95, 115]);
      doc.setFillColor(244, 246, 248);
      doc.roundedRect(15, 65, 267, 12, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(177, 85, 0);
      doc.text("UNIDADES SIN REGISTROS EN EL PERIODO:", 20, 72);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(22, 50, 58);
      doc.text(
        inactiveUnits.length ? inactiveUnits.join(" · ") : "Cap",
        85,
        72,
        { maxWidth: 190 },
      );
      compactUnitCharts(unitMaterialRows);
      firstPage = false;
    };
    const chart = (title, rows, rgb) => {
      doc.setFontSize(14);
      doc.text(title, 15, 40);
      if (!rows.length) {
        doc.setFontSize(11);
        doc.text("No hay datos en este periodo.", 15, 54);
        return;
      }
      const maximum = Math.max(...rows.map(([, value]) => value), 1);
      rows.forEach(([label, value], index) => {
        const y = 51 + index * 11,
          width = (165 * value) / maximum;
        doc.setFontSize(8);
        doc.text(String(label), 15, y + 4, { maxWidth: 66 });
        doc.setFillColor(232, 237, 240);
        doc.roundedRect(86, y, 165, 7, 1, 1, "F");
        doc.setFillColor(...rgb);
        doc.roundedRect(86, y, width, 7, 1, 1, "F");
        doc.setFontSize(9);
        doc.text(String(value), 257, y + 5);
      });
      doc.setFontSize(8);
      doc.setTextColor(107, 125, 131);
      doc.text("Cantidad", 251, 47);
      doc.setTextColor(22, 50, 58);
    };
    const chartPages = (title, rows, rgb) => {
      const chunks = [];
      for (let i = 0; i < Math.max(rows.length, 1); i += 15)
        chunks.push(rows.slice(i, i + 15));
      chunks.forEach((chunk, index) => {
        if (!firstPage) doc.addPage();
        firstPage = false;
        header(doc.getNumberOfPages());
        chart(
          chunks.length > 1
            ? title + " (" + (index + 1) + "/" + chunks.length + ")"
            : title,
          chunk,
          rgb,
        );
      });
    };
    const percentagePages = (rows) => {
      const chunks = [];
      for (let i = 0; i < Math.max(rows.length, 1); i += 24)
        chunks.push(rows.slice(i, i + 24));
      chunks.forEach((chunk, index) => {
        doc.addPage();
        header(doc.getNumberOfPages());
        doc.setFontSize(14);
        doc.text(
          chunks.length > 1
            ? "Consumo de material por unidad (" +
                (index + 1) +
                "/" +
                chunks.length +
                ")"
            : "Consumo de material por unidad",
          15,
          40,
        );
        doc.setFontSize(9);
        doc.setTextColor(107, 125, 131);
        doc.text(
          "Porcentaje sobre todo el material consumido en la supervisión durante el periodo.",
          15,
          47,
        );
        doc.setTextColor(22, 50, 58);
        if (!chunk.length) {
          doc.setFontSize(11);
          doc.text("No hay consumo de unidades en este periodo.", 15, 62);
          return;
        }
        chunk.forEach(([unit, value, percent], row) => {
          const y = 54 + row * 6;
          if (row % 2 === 0) {
            doc.setFillColor(244, 246, 248);
            doc.rect(15, y - 3.5, 252, 5, "F");
          }
          doc.setFontSize(7);
          doc.text(String(unit), 19, y);
          doc.text(String(value), 212, y, { align: "right" });
          doc.setFontSize(8);
          doc.setTextColor(8, 122, 72);
          doc.text(percent.toFixed(1).replace(".", ",") + "%", 258, y, {
            align: "right",
          });
          doc.setTextColor(22, 50, 58);
        });
      });
    };
    const supervisorMaterialPages = (rows) => {
      if (!rows.length) return;
      const chunks = [];
      for (let i = 0; i < rows.length; i += 16)
        chunks.push(rows.slice(i, i + 16));
      chunks.forEach((chunk, index) => {
        doc.addPage();
        header(doc.getNumberOfPages());
        doc.setFontSize(14);
        doc.text(
          chunks.length > 1
            ? "Reposición de material de supervisión (" +
                (index + 1) +
                "/" +
                chunks.length +
                ")"
            : "Reposición de material de supervisión",
          15,
          40,
        );
        doc.setFillColor(255, 236, 204);
        doc.roundedRect(15, 46, 267, 16, 3, 3, "F");
        doc.setTextColor(177, 85, 0);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("REPOSICIÓN NECESARIA EN EL ALMACÉN DE SUPERVISIÓN", 22, 53);
        doc.setTextColor(22, 50, 58);
        doc.setFontSize(12);
        doc.text("Almacén de Supervisión " + exportZone, 22, 59);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(107, 125, 131);
        doc.text(
          "Material introducido por Material Supervisor. No es un servicio de ambulancia, pero debe reponerse en el almacén indicado.",
          15,
          70,
        );
        doc.setTextColor(22, 50, 58);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text("Material que se debe reponer", 19, 81);
        doc.text("Cantidad", 258, 81, { align: "right" });
        doc.setFont("helvetica", "normal");
        chunk.forEach(([material, value], row) => {
          const y = 90 + row * 6.5;
          if (row % 2 === 0) {
            doc.setFillColor(244, 246, 248);
            doc.rect(15, y - 4.5, 252, 6, "F");
          }
          doc.setFontSize(9);
          doc.text(String(material), 19, y, { maxWidth: 205 });
          doc.setFontSize(10);
          doc.text(String(value), 258, y, { align: "right" });
        });
      });
    };
    const criticalPages = (rows) => {
      const chunks = [];
      for (let i = 0; i < Math.max(rows.length, 1); i += 14)
        chunks.push(rows.slice(i, i + 14));
      chunks.forEach((chunk, index) => {
        doc.addPage();
        header(doc.getNumberOfPages());
        doc.setFontSize(14);
        doc.text(
          chunks.length > 1
            ? "Material crítico por unidad (" +
                (index + 1) +
                "/" +
                chunks.length +
                ")"
            : "Material crítico por unidad",
          15,
          40,
        );
        doc.setFontSize(8);
        doc.setTextColor(107, 125, 131);
        doc.text(
          "Las variantes adulta y pediátrica están sumadas dentro de cada tipo de parche.",
          15,
          47,
        );
        doc.setTextColor(22, 50, 58);
        if (!chunk.length) {
          doc.setFontSize(11);
          doc.text("No hay material crítico en este periodo.", 15, 62);
          return;
        }
        const columns = [
          [18, "Unidad / población", "left"],
          [102, "Uso", "center"],
          [126, "Faja", "center"],
          [153, "Parches DEA", "center"],
          [190, "Parches Schiller", "center"],
          [226, "Torniquet", "center"],
          [253, "Kit quemados", "center"],
          [275, "Total", "center"],
        ];
        doc.setFontSize(8);
        columns.forEach(([x, label, align]) =>
          doc.text(label, x, 57, { align }),
        );
        chunk.forEach(
          ([unit, faixa, dea, schiller, torniquet, kitQuemados], row) => {
            const y = 64 + row * 9,
              total = torniquet + faixa + dea + schiller + kitQuemados;
            if (total > 0) {
              doc.setFillColor(255, 204, 128);
              doc.rect(15, y - 5, 267, 7, "F");
              doc.setDrawColor(232, 117, 0);
              doc.setLineWidth(1.2);
              doc.line(16, y - 5, 16, y + 2);
            } else if (row % 2 === 0) {
              doc.setFillColor(244, 246, 248);
              doc.rect(15, y - 5, 267, 7, "F");
            }
            doc.setFontSize(8);
            doc.text(String(unit), 18, y, { maxWidth: 88 });
            doc.setFont("helvetica", "bold");
            doc.setTextColor(
              total > 0 ? 232 : 125,
              total > 0 ? 117 : 135,
              total > 0 ? 0 : 140,
            );
            doc.text(total > 0 ? "SÍ" : "NO", 102, y, { align: "center" });
            doc.setFont("helvetica", "normal");
            doc.setTextColor(22, 50, 58);
            doc.setFontSize(9);
            doc.text(String(faixa), 126, y, { align: "center" });
            doc.text(String(dea), 153, y, { align: "center" });
            doc.text(String(schiller), 190, y, { align: "center" });
            doc.text(String(torniquet), 226, y, { align: "center" });
            doc.text(String(kitQuemados), 253, y, { align: "center" });
            doc.setTextColor(177, 24, 24);
            doc.text(String(total), 275, y, { align: "center" });
            doc.setTextColor(22, 50, 58);
          },
        );
      });
    };
    const tsnuChecklistPages = (shifts) => {
      const rows = shifts.map((shift) => {
          const answers = shift.checklist_answers || {},
            issues = Object.entries(answers).filter(([, value]) => value === "issue").map(([item]) => withChecklistNote(tsnuReportedItemLabel(item,answers),shift.checklist_notes,item)),
            started = new Date(shift.started_at),
            submitted = shift.checklist_submitted_at ? new Date(shift.checklist_submitted_at) : null;
          return {
            date: started.toLocaleDateString("es-ES"),
            time: started.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
            unit: shift.unit,
            warehouse: shift.warehouse || "",
            submitted: submitted ? submitted.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "—",
            status: !submitted ? "NO REALIZADO" : issues.length ? "INCIDENCIA" : "CORRECTO",
            closure: shift.ended_at ? shift.close_source === "automatic" ? "AUTOMÁTICA" : "MANUAL" : "NO",
            issues: issues.join(" · ") || "—",
          };
        }),
        chunks = [];
      for (let i = 0; i < Math.max(rows.length, 1); i += 14) chunks.push(rows.slice(i, i + 14));
      chunks.forEach((chunk, index) => {
        doc.addPage();
        header(doc.getNumberOfPages());
        doc.setFontSize(14);
        doc.text(`Control de checklist TSNU${chunks.length > 1 ? ` (${index + 1}/${chunks.length})` : ""}`, 15, 40);
        doc.setFontSize(8);
        doc.setTextColor(107, 125, 131);
        doc.text("Una fila por guardia TSNU iniciada dentro del lote, zona y periodo seleccionados.", 15, 47);
        doc.setTextColor(22, 50, 58);
        if (!chunk.length) {
          doc.setFontSize(11);
          doc.text("No hay guardias TSNU en este periodo.", 15, 62);
          return;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.text("Fecha", 18, 57);
        doc.text("Inicio", 48, 57);
        doc.text("Unidad", 68, 57);
        doc.text("Almacén", 96, 57);
        doc.text("Enviado", 148, 57);
        doc.text("Estado", 174, 57);
        doc.text("Cierre", 207, 57);
        doc.text("Incidencias", 235, 57);
        doc.setFont("helvetica", "normal");
        chunk.forEach((row, rowIndex) => {
          const y = 66 + rowIndex * 9;
          if (row.status === "CORRECTO") doc.setFillColor(226, 240, 217);
          else if (row.status === "INCIDENCIA") doc.setFillColor(255, 220, 69);
          else doc.setFillColor(252, 232, 230);
          doc.rect(15, y - 5.5, 267, 7.5, "F");
          doc.setTextColor(22, 50, 58);
          doc.setFontSize(7.5);
          doc.text(row.date, 18, y);
          doc.text(row.time, 48, y);
          doc.setFont("helvetica", "bold");
          doc.text(row.unit, 68, y);
          doc.setFont("helvetica", "normal");
          doc.text(row.warehouse, 96, y, { maxWidth: 47 });
          doc.text(row.submitted, 148, y);
          doc.setFont("helvetica", "bold");
          doc.text(row.status, 174, y);
          doc.setFont("helvetica", "normal");
          doc.text(row.closure, 207, y);
          doc.text(row.issues, 235, y, { maxWidth: 45 });
        });
      });
    };
    const replenishmentPages = (groups) => {
      if (!groups.length) groups = [["Sin almacén", []]];
      groups = [
        [
          `Almacén central ${exportZone}`,
          [...materialRows].sort(([a], [b]) => a.localeCompare(b)),
        ],
        ...groups
          .filter(
            ([warehouse]) =>
              String(warehouse).toLowerCase() !== exportZone.toLowerCase(),
          )
          .map(([warehouse, rows]) => [`Subalmacén ${warehouse}`, rows]),
      ];
      groups.forEach(([warehouse, rows]) => {
        const chunks = [];
        for (let i = 0; i < Math.max(rows.length, 1); i += 18)
          chunks.push(rows.slice(i, i + 18));
        chunks.forEach((chunk, index) => {
          doc.addPage();
          header(doc.getNumberOfPages());
          doc.setFontSize(14);
          doc.text(
            "Reposición - almacén: " +
              warehouse +
              (chunks.length > 1
                ? " (" + (index + 1) + "/" + chunks.length + ")"
                : ""),
            15,
            40,
          );
          doc.setFontSize(9);
          doc.setTextColor(107, 125, 131);
          doc.text(
            warehouse === `Almacén central ${exportZone}`
              ? "Suma de todo el material que el almacén central debe preparar para la supervisión en este periodo."
              : "El/la supervisor/a debe solicitar este material para reponer este almacén.",
            15,
            47,
          );
          doc.setTextColor(22, 50, 58);
          if (!chunk.length) {
            doc.setFontSize(11);
            doc.text("No hay material consumido en este periodo.", 15, 62);
            return;
          }
          chunk.forEach(([label, value], row) => {
            const y = 54 + row * 10;
            if (row % 2 === 0) {
              doc.setFillColor(244, 246, 248);
              doc.rect(15, y - 4, 252, 8, "F");
            }
            doc.setFontSize(9);
            doc.text(String(label), 19, y + 1, { maxWidth: 205 });
            doc.setFontSize(10);
            doc.text(String(value), 255, y + 1, { align: "right" });
          });
        });
      });
    };
    summary();
    percentagePages(unitPercentRows);
    criticalPages(criticalMatrixRows);
    tsnuChecklistPages(tsnuShifts);
    chartPages(
      "Material m\u00e1s utilizado (incluye supervisión)",
      topMaterialRows,
      [232, 117, 0],
    );
    doc.save("informe_supervisio_" + exportZone.toLowerCase() + ".pdf");
    setExportOpen(false);
  }
  const currentUnit = localStorage.getItem(KEY.unit),
    visibleDevices = isSupervisorDeviceView(adminAccess)
      ? supervisorDeviceRows(authorizedDevices,adminAccess,deviceServiceFilter)
      : filterManagedDevices(authorizedDevices, deviceServiceFilter, showRevokedDevices, {lot:deviceLotFilter,zone:deviceZoneFilter}, LOTS),
    currentChecklistConfig = readUnitChecklist(localStorage, currentUnit, localStorage.getItem(KEY.lot)),
    currentGuard = guardState(currentUnit, localStorage.getItem(KEY.shift), new Date(guardTick)),
    currentGuardAlreadySubmitted = records.some(
      (record) => record.unit === currentUnit && record.id === currentGuard.code && (!record.recoveredBaseline || record.serverIncidentId),
    ),
    pending = records.filter((r) => !r.synced).length,
    adminReportOnly = isReportsOnlyAccess(adminAccess),
    adminCanAccessAllReportZones = canReadAllReportZones(adminAccess),
    adminCanAccessAllZones = ["owner", "logistics"].includes(adminAccess?.role),
    adminCanManageCodes = adminAccess?.role === "owner",
    adminCanManageDevices = canManageDevices(adminAccess),
    adminCanChooseStockZones = adminCanAccessAllZones || hasLotManagement(adminAccess,'inventory'),
    adminCanManageMinimums = canManageWarehouseMinimums(adminAccess, stockScope),
    selectedCorrectionRecord = correctionRows.find((row) => row.id === correctionIncidentId) || null,
    selectedCorrectionMaterials = [...new Set([
      ...Object.keys(selectedCorrectionRecord?.materials || {}),
      ...MATERIALS,
    ])]
      .sort((a, b) => materialLabel(a).localeCompare(materialLabel(b), "es", { sensitivity: "base", numeric: true }))
      .map((material) => [material, Number(selectedCorrectionRecord?.materials?.[material] || 0)]),
    selectedCorrectionPrevious = Number(selectedCorrectionRecord?.materials?.[correctionMaterial] || 0),
    adminZones = Object.keys(SUPERVISIONS)
      .filter((zone) => adminCanAccessAllReportZones || zone === adminAccess?.zone)
      .sort((a, b) => a.localeCompare(b)),
    stockDemoReady = stockScopeAllowed,
    stockReplenishmentGroups = stockScopeAllowed && stockRemoteLoaded
      ? replenishmentGroups(STOCK_DEMO_LOCATIONS,STOCK_DEMO_MATERIALS,stockDemo.levels,
          stockMinimums,stockPendingReplenishment,stockMaterialTypes)
      : [],
    stockUrgentCount = stockReplenishmentGroups.reduce(
      (total, group) => total + group.items.filter((item) => item.urgent).length,
      0,
    );
  return (
    <div className="app">
      <header className="header">
        <div className="header-copy">
          <h1>Control de material <span className="app-version">v327</span></h1>
          <small>
            {mode === "admin" ? "Administración" : currentChecklistConfig.service === 'TSNU' ? "Checklist TSNU" : currentChecklistConfig.checklist === 'VIR' ? "Checklist VIR · Inoperatividades" : "Registro de consumo"}
          </small>
          {mode === "worker" && currentUnit && (
            <>
              {!canUnitDeclareInoperability(displayUnit(currentUnit),currentChecklistConfig.service) ? <div className="unit-header">{displayUnit(currentUnit)}</div> : <React.Suspense fallback={<div className="unit-header" data-unit-operability-active="true">{displayUnit(currentUnit)}</div>}><UnitOperability key={`${lot}:${currentUnit}`} lot={localStorage.getItem(KEY.lot)||lot} unit={displayUnit(currentUnit)} service={currentChecklistConfig.service} initialVehicle={readSvbVehicleAssignment(localStorage,displayUnit(currentUnit))} authorized={deviceAuth.checked&&deviceAuth.authorized}/></React.Suspense>}
              <button
                className="change-unit-button"
                onClick={() => {
                  setChangeUnitPin("");
                  setChangeLot("");
                  setChangeZone("");
                  setNextUnit("");
                  setChangeShiftStart("");
                  setChangeService("");
                  setChangeChecklist("");
                  setShiftPickerOpen(false);
                  setChangeUnitOpen(true);
                }}
              >
                Cambiar unidad
              </button>
              <div className="unit-supervision">{lot}</div>
              <div className="unit-supervision">
                Supervisión {currentChecklistConfig.zone || unitZone(currentUnit)}
              </div>
            </>
          )}
        </div>
        <img
          className="falck-header-logo"
          src="./falck-symbol-2026.png"
          alt="Falck"
        />
      </header>
      <main className="container">
        {status === "sent" && (
          <div className="sent-confirmation">
            <span className="sent-check">✓</span>
            <strong>ENVIADO</strong>
            <small>Consumo de guardia guardado correctamente</small>
          </div>
        )}
        {status === "demo" && (
          <div className="sent-confirmation demo-confirmation">
            <strong>SIMULACIÓN</strong>
            <small>Demostración completada. No se han enviado datos.</small>
          </div>
        )}
        {deviceActivationOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2 style={{ textAlign: "center" }}>Autorizar dispositivo</h2>
              <p style={{ textAlign: "center" }}>
                La unidad ya está asignada, pero aún no puede enviar datos reales. Introduce el código de activación del dispositivo; es distinto del PIN de asignación.
              </p>
              <label>Código de activación</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={deviceActivationCode}
                onChange={(event) =>
                  setDeviceActivationCode(event.target.value.replace(/\D/g, "").slice(0, 12))
                }
              />
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => {
                    setDeviceActivationCode("");
                    setDeviceActivationOpen(false);
                  }}
                >
                  Cancelar
                </button>
                <button className="primary" onClick={() => activateThisDevice(false)} disabled={deviceAuthLoading}>
                  {deviceAuthLoading ? "Comprobando..." : "Autorizar"}
                </button>
              </div>
            </div>
          </div>
        )}
        {deviceReplacementOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal" role="dialog" aria-modal="true" aria-labelledby="device-replacement-title">
              <h2 id="device-replacement-title" style={{ textAlign: "center", color: "#b42318" }}>
                ATENCIÓN: sustitución de dispositivo
              </h2>
              <p style={{ textAlign: "center" }}>
                Estás autorizando este móvil como <strong>{displayUnit(localStorage.getItem(KEY.unit))}</strong> en <strong>{localStorage.getItem(KEY.lot) || lot}</strong>.
              </p>
              <p style={{ textAlign: "center" }}>
                Se revocarán automáticamente {deviceReplacementCount} dispositivo(s) anterior(es) de esta misma unidad. Sus datos ya enviados no se borrarán.
              </p>
              <label style={{ textAlign: "center" }}>
                Para confirmar, escribe <strong>{displayUnit(localStorage.getItem(KEY.unit))}</strong>
              </label>
              <input
                autoComplete="off"
                value={deviceReplacementUnitInput}
                onChange={(event) => setDeviceReplacementUnitInput(event.target.value.toUpperCase())}
              />
              <div className="toolbar">
                <button className="secondary" onClick={() => { setDeviceReplacementOpen(false); setDeviceReplacementUnitInput(""); }}>
                  Cancelar
                </button>
                <button
                  className="danger"
                  disabled={deviceAuthLoading || deviceReplacementUnitInput.trim().toUpperCase() !== displayUnit(localStorage.getItem(KEY.unit)).toUpperCase()}
                  onClick={() => activateThisDevice(true)}
                >
                  {deviceAuthLoading ? "Comprobando..." : "Sustituir dispositivo"}
                </button>
              </div>
            </div>
          </div>
        )}
        {zoneOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Elige la supervisión</h2>
              <p className="muted">
                Selecciona la zona antes de elegir la ambulancia.
              </p>
              <div className="zone-options">
                {Object.keys(LOTS[selectedLot] || {})
                  .sort((a, b) => a.localeCompare(b))
                  .map((zone) => (
                    <button
                      key={zone}
                      className="secondary full"
                      onClick={() => {
                        setSelectedZone(zone);
                        setUnit("");
                        setZoneOpen(false);
                      }}
                    >
                      Supervisión {zone}
                    </button>
                  ))}
              </div>
              <button
                className="secondary full"
                style={{ marginTop: 12 }}
                onClick={() => setZoneOpen(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
        {changeUnitOpen && (
          <div className="modal-backdrop unit-backdrop">
            <div className="card export-modal unit-modal assignment-modal">
              <h2>Cambiar unidad</h2>
              <button className="secondary full" onClick={chooseAuditorProfile}>Cambiar este móvil al perfil Auditor</button>
              <div className="assignment-modal-body">
              <p className="muted">
                Introduce el PIN de administrador para reasignar este móvil.
              </p>
              <label>PIN administrador</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                name="change-unit-pin"
                value={changeUnitPin}
                onChange={(e) => setChangeUnitPin(e.target.value)}
              />
              <label>Lot</label>
              <select
                value={changeLot}
                onChange={(e) => {
                  setChangeLot(e.target.value);
                  setChangeZone("");
                  setNextUnit("");
                }}
              >
                <option value="">Selecciona...</option>
                {Object.keys(LOTS).map((name) => (
                  <option
                    key={name}
                    value={name}
                    disabled={!Object.keys(LOTS[name] || {}).length}
                  >
                    {name}
                    {Object.keys(LOTS[name] || {}).length
                      ? ""
                      : " — próximamente"}
                  </option>
                ))}
              </select>
              <label>Supervisión</label>
              <select
                value={changeZone}
                onChange={(e) => {
                  setChangeZone(e.target.value);
                  setNextUnit("");
                }}
              >
                <option value="">Selecciona...</option>
                {Object.keys(LOTS[changeLot] || {})
                  .sort((a, b) => a.localeCompare(b))
                  .map((zone) => (
                    <option key={zone} value={zone}>
                      Supervisión {zone}
                    </option>
                  ))}
              </select>
              {changeZone && (
                <>
                  <label>Tipo de servicio</label>
                  <select value={changeService} onChange={e=>{setChangeService(e.target.value);setChangeChecklist('');setChangeVehicle('');setChangeWarehouse('');setNextUnit('');setChangeShiftStart('');}}>
                    <option value="">Selecciona TSU o TSNU</option><option>TSU</option><option>TSNU</option>
                  </select>
                  {changeService === 'TSNU' && <p>Checklist TSNU automático, por fecha y sin horario.{!Object.keys(TSNU_UNITS[changeLot]?.[changeZone] || {}).length && ' No hay unidades TSNU configuradas en esta zona.'}</p>}
                  <label>Nueva unidad</label>
                  <UnitSelector value={nextUnit} units={changeService === 'TSU' ? LOTS[changeLot]?.[changeZone] || {} : changeService === 'TSNU' ? TSNU_UNITS[changeLot]?.[changeZone] || {} : {}} onChange={u=>{setNextUnit(u);setChangeWarehouse('');setChangeShiftStart('');setChangeChecklist('');setChangeVehicle('');setShiftPickerOpen(false);}} />
                </>
              )}
              {nextUnit && changeService === 'TSNU' && <><p className="selected-zone">Checklist TSNU · {tsnuChecklistLabel(nextUnit)} · Detectado automáticamente</p><label>Almacén asignado</label><select value={changeWarehouse} onChange={e=>setChangeWarehouse(e.target.value)}><option value="">Selecciona el almacén</option>{(getWarehouseScope(changeLot,changeZone)?.warehouses||[]).map(w=><option key={w.id} value={w.id}>{w.kind==='central'?'Almacén central':'Subalmacén'} · {w.name}</option>)}</select>{changeWarehouse&&<p className="selected-zone">Los consumos futuros se descontarán de este almacén.</p>}</>}
              {nextUnit && !isSupervisorMaterial(nextUnit) && changeService === 'TSU' && <>
                <label>Checklist asignado</label>
                <select value={changeChecklist} onChange={e=>{setChangeChecklist(e.target.value);setChangeVehicle('');if(e.target.value){setShiftPickerTarget('change');setShiftPickerOpen(true);}}}>
                  <option value="">Selecciona checklist</option>{TSU_CHECKLISTS.map(v=><option key={v}>{v}</option>)}
                </select>
                {["SVB","SVB 4x4"].includes(changeChecklist) && <><label>Rotulación del vehículo TSU</label><input inputMode="numeric" maxLength="4" placeholder="Ej. 5439" value={changeVehicle} onChange={e=>setChangeVehicle(e.target.value.replace(/\D/g,'').slice(0,4))}/><p className="muted">Los técnicos podrán cambiarla si se sustituye el vehículo.</p></>}
              </>}
              {nextUnit && !isSupervisorMaterial(nextUnit) && changeService === 'TSU' && (
                <p className="selected-zone">
                  Inicio de guardia: {changeShiftStart || "pendiente"}
                </p>
              )}
              </div>
              <div className="assignment-modal-footer">
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => {
                    setChangeUnitPin("");
                    setChangeZone("");
                    setNextUnit("");
                    setChangeUnitOpen(false);
                  }}
                >
                  Cancelar
                </button>
                <button className="primary" onClick={changeAssignedUnit}>
                  Asignar unidad
                </button>
              </div>
              <button
                className="secondary full"
                style={{ marginTop: 12 }}
                onClick={unassignDevice}
              >
                Dejar móvil sin asignar
              </button>
              </div>
            </div>
          </div>
        )}
        {shiftPickerOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Inicio de guardia</h2>
              <p className="muted">
                Selecciona la hora a la que empieza la guardia de esta unidad.
              </p>
              <div className="zone-options">
                <button
                  className="primary full"
                  onClick={() => {
                    if (shiftPickerTarget === "change")
                      setChangeShiftStart("07:00");
                    else setSelectedShiftStart("07:00");
                    setShiftPickerOpen(false);
                  }}
                >
                  07:00
                </button>
                <button
                  className="primary full"
                  onClick={() => {
                    if (shiftPickerTarget === "change")
                      setChangeShiftStart("08:00");
                    else setSelectedShiftStart("08:00");
                    setShiftPickerOpen(false);
                  }}
                >
                  08:00
                </button>
                <button
                  className="primary full"
                  onClick={() => {
                    if (shiftPickerTarget === "change")
                      setChangeShiftStart("09:00");
                    else setSelectedShiftStart("09:00");
                    setShiftPickerOpen(false);
                  }}
                >
                  09:00
                </button>
              </div>
              <button
                className="secondary full"
                style={{ marginTop: 12 }}
                onClick={() => {
                  if (shiftPickerTarget === "change") {
                    setNextUnit("");
                    setChangeShiftStart("");
                  } else {
                    setUnit("");
                    setSelectedShiftStart("");
                  }
                  setShiftPickerOpen(false);
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
        {exportLotOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Elige el lote</h2>
              <p className="muted">
                Selecciona el lote antes de elegir la supervisión.
              </p>
              <div className="zone-options">
                {Object.keys(LOTS).map((name) => (
                  <button
                    key={name}
                    className="secondary full"
                    disabled={!Object.keys(LOTS[name] || {}).length}
                    onClick={() => {
                      setExportLot(name);
                      setExportLotOpen(false);
                      setExportZoneOpen(true);
                    }}
                  >
                    {name}
                    {Object.keys(LOTS[name] || {}).length
                      ? ""
                      : " — próximamente"}
                  </button>
                ))}
              </div>
              <button
                className="secondary full"
                style={{ marginTop: 12 }}
                onClick={() => setExportLotOpen(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
        {exportZoneOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Elige la supervisión</h2>
              <p className="muted">
                Este informe solo incluirá las unidades de esta zona.
              </p>
              <div className="zone-options">
                {adminZones
                  .map((zone) => (
                    <button
                      key={zone}
                      className="secondary full"
                      onClick={() => {
                        setExportZone(zone);
                        setExportZoneOpen(false);
                        setExportOpen(true);
                      }}
                    >
                      Supervisión {zone}
                    </button>
                  ))}
              </div>
              <button
                className="secondary full"
                style={{ marginTop: 12 }}
                onClick={() => setExportZoneOpen(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
        {exportOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>
                Descargar informe - {exportLot} · Supervisión {exportZone}
              </h2>
              <p className="muted">
                Selecciona el periodo y después elige el formato que quieres
                descargar.
              </p>
              <label>Desde</label>
              <input
                type="date"
                value={exportFrom}
                onChange={(e) => setExportFrom(e.target.value)}
              />
              <label>Hasta</label>
              <input
                type="date"
                value={exportTo}
                onChange={(e) => setExportTo(e.target.value)}
              />
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => setExportOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  className="secondary"
                  onClick={() => generateReport("excel")}
                  disabled={reportLoading}
                >
                  {reportLoading ? "Cargando datos..." : "Descargar Excel"}
                </button>
                <button
                  className="primary"
                  onClick={() => generateReport("pdf")}
                  disabled={reportLoading}
                >
                  {reportLoading ? "Cargando datos..." : "Descargar PDF"}
                </button>
              </div>
            </div>
          </div>
        )}
        {correctionOpen && canCorrectConsumption(adminAccess) && (
          <div className="modal-backdrop">
            <div className="card export-modal consumption-correction-modal">
              <h2>Corregir un consumo</h2>
              <p className="muted">
                Para guardias ya finalizadas. Rectifica un error humano sin borrar el envío original: se ajustarán el stock y la reposición y quedará registrado quién hizo el cambio.
              </p>
              <label>Lote</label>
              <select
                value={correctionLot}
                disabled={correctionLoading}
                onChange={(e) => {
                  setCorrectionLot(e.target.value);
                  setCorrectionZone("");
                  setCorrectionRows([]);
                }}
              >
                {Object.keys(LOTS).map((name) => <option key={name}>{name}</option>)}
              </select>
              <label>Supervisión</label>
              <select
                value={correctionZone}
                  disabled={correctionLoading || adminAccess?.role === "supervisor"}
                onChange={(e) => { setCorrectionZone(e.target.value); setCorrectionRows([]); }}
              >
                <option value="">Selecciona...</option>
                {Object.keys(LOTS[correctionLot] || {})
                  .filter((zone) => adminCanAccessAllZones || zone === adminAccess?.zone)
                  .sort((a, b) => a.localeCompare(b))
                  .map((zone) => <option key={zone}>{zone}</option>)}
              </select>
              <label>Tipo de unidad</label>
              <select value={correctionType} disabled={correctionLoading} onChange={e=>{setCorrectionType(e.target.value);setCorrectionRows([]);setCorrectionIncidentId("");setCorrectionMaterial("");setCorrectionQuantity("");}}>
                <option value="TSU">TSU · SVB y BP</option>
                <option value="TSNU">TSNU</option>
              </select>
              <label>Fecha de guardia</label>
              <input
                type="date"
                value={correctionDate}
                disabled={correctionLoading}
                onChange={(e) => { setCorrectionDate(e.target.value); setCorrectionRows([]); }}
              />
              <p className="muted" style={{ margin: "-4px 0 12px" }}>
                {correctionType === "TSNU" ? "Se muestran los envíos de consumo de TSNU del día seleccionado. Solo se corrigen turnos finalizados." : "Los consumos de Material Supervisor se registran por día natural (00:00–24:00)."}
              </p>
              <button className="secondary full" onClick={loadCorrectableConsumptions} disabled={correctionLoading}>
                {correctionLoading ? "Consultando..." : "Buscar consumos"}
              </button>
              {!!correctionRows.length && <>
                <label>Unidad y registro</label>
                <select
                  value={correctionIncidentId}
                  onChange={(e) => {
                    setCorrectionIncidentId(e.target.value);
                    setCorrectionMaterial("");
                    setCorrectionQuantity("");
                  }}
                >
                  <option value="">Selecciona...</option>
                  {correctionRows.map((row) => (
                    <option key={row.id} value={row.id}>{row.unit} · {row.incident_code} · {row.service === "TSNU" ? madridDateTime(row.occurred_at).time + " · " : ""}{row.warehouse}{row.service === "TSNU" && !row.ended_at ? " · Turno activo" : ""}</option>
                  ))}
                </select>
              </>}
              {selectedCorrectionRecord && <>
                {selectedCorrectionRecord.service === "TSNU" && !selectedCorrectionRecord.ended_at && <p className="muted">Este turno sigue activo. Finaliza el turno antes de corregir su consumo.</p>}
                <label>Material registrado</label>
                <select
                  value={correctionMaterial}
                  onChange={(e) => {
                    const material = e.target.value;
                    setCorrectionMaterial(material);
                    setCorrectionQuantity(material ? String(selectedCorrectionRecord.materials?.[material] || 0) : "");
                  }}
                >
                  <option value="">Selecciona...</option>
                  {selectedCorrectionMaterials.map(([material, quantity]) => (
                    <option key={material} value={material}>{materialLabel(material)} · registrado: {quantity}</option>
                  ))}
                </select>
              </>}
              {correctionMaterial && <>
                <label>Cantidad correcta</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={correctionQuantity}
                  onChange={(e) => setCorrectionQuantity(e.target.value.replace(/[^0-9]/g, ""))}
                />
                <label>Motivo</label>
                <input
                  value={correctionReason}
                  maxLength={160}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                />
                <div className="correction-summary">
                  <strong>{materialLabel(correctionMaterial)}</strong>
                  <span>Registrado: {selectedCorrectionPrevious}</span>
                  <span>Correcto: {correctionQuantity === "" ? "—" : correctionQuantity}</span>
                  <span>Ajuste de stock: {correctionQuantity === "" ? "—" : selectedCorrectionPrevious - Number(correctionQuantity)}</span>
                </div>
              </>}
              <div className="toolbar">
                <button className="secondary" onClick={() => setCorrectionOpen(false)} disabled={correctionLoading}>Cerrar</button>
                <button
                  className="danger"
                  onClick={applyConsumptionCorrection}
                  disabled={correctionLoading || !correctionMaterial || correctionQuantity === "" || (selectedCorrectionRecord?.service === "TSNU" && !selectedCorrectionRecord.ended_at)}
                >
                  {correctionLoading ? "Aplicando..." : "Aplicar corrección"}
                </button>
              </div>
            </div>
          </div>
        )}
        {accessCodesOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal access-codes-modal">
              <h2>Configurar códigos de acceso</h2>
              <p className="muted">Revisa todos los campos antes de guardar. Si corriges uno, los demás se conservan.</p>
              <label>Clave exclusiva del propietario</label>
              <input
                type="password"
                value={accessCodesOwnerKey}
                onChange={(e) => setAccessCodesOwnerKey(e.target.value.replace(/\D/g, "").slice(0, 12))}
              />
              {[
                ["owner", "Propietario"], ["logistics", "Logística"],
                ["olot", "Supervisión Olot"], ["blanes", "Supervisión Blanes"],
                ["figueres", "Supervisión Figueres"], ["girona", "Supervisión Girona"],
              ].map(([key, label]) => (
                <div key={key}>
                  <label>{label}</label>
                  <input
                    type={accessCodesVisible ? "text" : "password"}
                    value={accessCodesDraft[key]}
                    maxLength={13}
                    autoComplete="new-password"
                    onChange={(e) => setAccessCodesDraft((current) => ({
                      ...current,
                      [key]: e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 13),
                    }))}
                  />
                </div>
              ))}
              <button className="secondary full" onClick={() => setAccessCodesVisible((visible) => !visible)}>
                {accessCodesVisible ? "Ocultar códigos" : "Mostrar códigos para revisar"}
              </button>
              {accessCodesError && <p className="access-codes-error">{accessCodesError}</p>}
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => { setAccessCodesOpen(false); setAccessCodesError(""); }}
                  disabled={accessCodesLoading}
                >
                  Cancelar
                </button>
                <button className="primary" onClick={configureAdminAccessCodes} disabled={accessCodesLoading}>
                  {accessCodesLoading ? "Guardando..." : "Guardar los seis códigos"}
                </button>
              </div>
            </div>
          </div>
        )}
        {systemStatusOpen && canReadSystemStatus(adminAccess) && (
          <div className="modal-backdrop">
            <div className="card export-modal system-status-modal" role="dialog" aria-modal="true" aria-labelledby="system-status-title" onKeyDown={(event) => { if (event.key === "Escape") setSystemStatusOpen(false); }}>
              <div className="system-status-header">
                <h2 id="system-status-title">Estado del sistema</h2>
                <button className="secondary" aria-label="Cerrar estado del sistema" autoFocus onClick={() => setSystemStatusOpen(false)}>×</button>
              </div>
              <div className="system-status-body">
              <p className="muted">
                Comprobación de solo lectura. No modifica registros ni stock.
              </p>
              {systemStatusLoading ? (
                <p className="system-status-loading">Comprobando el estado del sistema...</p>
              ) : (
                <>
                  <div
                    className={`system-health ${systemStatus?.connected ? "system-health-ok" : "system-health-error"}`}
                  >
                    <strong>
                      {systemStatus?.connected
                        ? "Sistema disponible"
                        : "No se puede conectar con el sistema"}
                    </strong>
                  </div>
                  {systemStatus?.connected && (
                    <div className="system-status-grid">
                      <div><strong>{systemStatus.recordsToday}</strong><span>Registros activos hoy</span></div>
                      <div><strong>{systemStatus.activeUnitsToday}</strong><span>Unidades con registro hoy</span></div>
                      <div><strong>{systemStatus.submissionsToday}</strong><span>Guardados recibidos hoy</span></div>
                      <div><strong>{systemStatus.warehouses}</strong><span>Almacenes conectados</span></div>
                    </div>
                  )}
                  {systemStatus?.connected && (
                    <div className="database-usage">
                      <div className="database-usage-heading">
                        <span>Espacio utilizado</span>
                        <strong>{systemStatus.capacity ? `${systemStatus.capacity.percent.toFixed(2).replace(".", ",")}%` : "No disponible"}</strong>
                      </div>
                      <div className="database-usage-track">
                        <span
                          className={
                            systemStatus.capacity?.percent >= 80
                              ? "database-usage-danger"
                              : systemStatus.capacity?.percent >= 60
                                ? "database-usage-warning"
                                : "database-usage-ok"
                          }
                          style={{ width: `${systemStatus.capacity?.barPercent ?? 0}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {systemStatus?.connected && (
                    <div className="system-last-contact">
                      <span>Última comunicación</span>
                      <strong>{systemStatus.lastUnit}</strong>
                      <small>
                        {systemStatus.lastCommunication
                          ? new Date(systemStatus.lastCommunication).toLocaleString("es-ES")
                          : "Todavía no hay comunicaciones registradas"}
                      </small>
                    </div>
                  )}
                </>
              )}
              </div>
              <div className="toolbar system-status-actions">
                <button className="secondary" onClick={loadSystemStatus} disabled={systemStatusLoading}>
                  Actualizar
                </button>
                <button className="primary" onClick={() => setSystemStatusOpen(false)}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
        {deviceManagerOpen && canViewDevices(adminAccess) && (
          <div className="modal-backdrop">
            <div className="card export-modal device-manager-modal">
              <div className="device-manager-heading">
                <div>
                  <h2>Dispositivos oficiales</h2>
                  <p className="muted">{isSupervisorDeviceView(adminAccess) ? `Consulta de dispositivos activos · ${adminAccess.zone}. Sin permisos de revocación.` : 'Solo estos dispositivos pueden enviar datos reales.'}</p>
                </div>
                <span className="device-count">
                  {visibleDevices.filter((device) => device.active).length} activos
                </span>
              </div>
              {!deviceAuditOpen && <div className="device-table-filters">
              {!isSupervisorDeviceView(adminAccess) && <><label>Lote
                <select value={deviceLotFilter} onChange={e=>{setDeviceLotFilter(e.target.value);setDeviceZoneFilter('');}}>
                  {!hasLotManagement(adminAccess,'devices')&&<option value="">Todos los lotes</option>}{managementLots(adminAccess,Object.keys(LOTS)).map(name=><option key={name}>{name}</option>)}
                </select>
              </label>
              <label>Supervisión
                <select value={deviceZoneFilter} onChange={e=>setDeviceZoneFilter(e.target.value)}>
                  <option value="">Todas las zonas</option>{[...new Set(deviceLotFilter ? Object.keys(LOTS[deviceLotFilter] || {}) : Object.values(LOTS).flatMap(zones=>Object.keys(zones)))].sort((a,b)=>a.localeCompare(b)).map(name=><option key={name}>{name}</option>)}
                </select>
              </label>
              </>}
              <label>Tipo de dispositivo
                <select value={deviceServiceFilter} onChange={e=>setDeviceServiceFilter(e.target.value)}>
                  <option value="all">Todos</option><option value="TSU">{isSupervisorDeviceView(adminAccess)?'TSU':'TSU / Material supervisor'}</option><option value="TSNU">TSNU</option>
                </select>
              </label>
              </div>}
              {!deviceAuditOpen && adminCanManageDevices && <label style={{display:'flex',alignItems:'center',gap:8}}><input style={{width:'auto'}} type="checkbox" checked={showRevokedDevices} onChange={e=>setShowRevokedDevices(e.target.checked)} />Mostrar revocados</label>}
              <div className="device-table-scroll" tabIndex={0} aria-label="Lista de dispositivos; desplaza para ver todas las columnas">
                {deviceAuditOpen ? (
                  !deviceAudit.length ? <p className="muted">Todavía no hay movimientos auditados.</p> :
                  <table className="device-management-table device-audit-table">
                    <thead><tr><th>Fecha</th><th>Unidad</th><th>Acción</th><th>Lote</th><th>Actor</th></tr></thead>
                    <tbody>{deviceAudit.map((event,index)=><tr key={`${event.created_at}-${index}`}>
                      <td>{new Date(event.created_at).toLocaleString('es-ES')}</td>
                      <td><strong>{displayUnit(event.unit)}</strong></td>
                      <td>{event.event_type==='manual_revocation'?'REVOCACIÓN MANUAL':event.event_type==='automatic_replacement'?'SUSTITUCIÓN AUTOMÁTICA':'ACTIVACIÓN'}</td>
                      <td>{event.lot}</td>
                      <td>{adminEventActor(event)}<small>{event.actor_profile_key?`Perfil: ${event.actor_profile_key} · `:''}ID: {event.actor_device}</small></td>
                    </tr>)}</tbody>
                  </table>
                ) : deviceManagerLoading && !authorizedDevices.length ? (
                  <p className="muted">Cargando dispositivos...</p>
                ) : !visibleDevices.length ? (
                  <p className="muted">No hay dispositivos con estos filtros.</p>
                ) : <table className="device-management-table">
                  <thead><tr><th scope="col">Unidad / dispositivo</th><th scope="col">Tipo</th><th scope="col">Lote / zona</th><th scope="col">Estado</th><th scope="col">Última conexión</th></tr></thead>
                  <tbody>{visibleDevices.map((device) => (
                    <tr className={device.active ? 'device-active-row' : 'device-revoked-row'} key={device.user_id}>
                      <td>
                        <div className="device-unit-action">
                          <strong>{displayUnit(device.unit)}</strong>
                          {adminCanManageDevices && device.active && <button className="danger" onClick={() => revokeAuthorizedDevice(device)} disabled={deviceManagerLoading} aria-label={`Revocar ${device.unit}, dispositivo ${device.device_id}`}>Revocar</button>}
                        </div>
                        <small>ID: {device.device_id}</small>
                      </td>
                      <td>{device.service || deviceServiceLabel(device.unit, device.lot)}</td>
                      <td>{device.lot}<small>{device.zone || managedDeviceZone(device, LOTS) || 'Sin zona identificada'}</small></td>
                      <td><strong>{device.active ? 'ACTIVO' : 'REVOCADO'}</strong></td>
                      <td title={`Activado: ${new Date(device.activated_at).toLocaleString('es-ES')}`}>{new Date(device.last_seen_at).toLocaleString('es-ES')}</td>
                    </tr>
                  ))}</tbody>
                </table>}
              </div>
              <div className="toolbar">
                {deviceAuditOpen ? <button className="secondary" onClick={()=>setDeviceAuditOpen(false)}>Volver a dispositivos</button> : <>
                  <button className="secondary" onClick={refreshAuthorizedDevices} disabled={deviceManagerLoading}>{deviceManagerLoading ? "Actualizando..." : "Actualizar"}</button>
                  {adminCanManageDevices && <button className="secondary" onClick={loadDeviceAuthorizationAudit} disabled={deviceManagerLoading}>Historial de autorizaciones</button>}
                </>}
                <button className="primary" onClick={closeDeviceManager}>Cerrar</button>
              </div>
            </div>
          </div>
        )}
        {pinDeniedOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Acceso no autorizado</h2>
              <p>Esta acción solo la puede realizar supervisión.</p>
            </div>
          </div>
        )}
        {coverageCheckingOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2 style={{ textAlign: "center" }}>Comprobando cobertura...</h2>
              <p>Un momento, por favor.</p>
            </div>
          </div>
        )}
        {supervisorReview&&<SupervisorConsumptionReview review={supervisorReview} labelMaterial={materialLabel}
          onCancel={()=>setSupervisorReview(null)}
          onConfirm={()=>{const confirmed=supervisorReview;setSupervisorReview(null);void submit(false,confirmed);}}/>}
        {zeroGuardOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2 style={{ textAlign: "center" }}>Finalizar guardia</h2>
              <p style={{ textAlign: "center" }}>
                ¿Confirmas que esta guardia finaliza sin consumo de material?
              </p>
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => setZeroGuardOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    setZeroGuardOpen(false);
                    setQuantities({});
                    submit(true);
                  }}
                >
                  Confirmar cero consumos
                </button>
              </div>
            </div>
          </div>
        )}
        {guardRecoveryPinOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2 style={{ textAlign: "center" }}>Recuperación supervisada</h2>
              <p style={{ textAlign: "center" }}>
                Se descartará únicamente el consumo local pendiente de la guardia actual.
                Los datos ya confirmados y los pendientes de otras guardias no se modificarán.
              </p>
              <label>PIN de supervisión</label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={guardRecoveryPin}
                onChange={(event)=>setGuardRecoveryPin(event.target.value.replace(/\D/g, "").slice(0, 12))}
              />
              <div className="toolbar">
                <button className="secondary" onClick={()=>{setGuardRecoveryPin("");setGuardRecoveryPinOpen(false);}}>Cancelar</button>
                <button className="danger" onClick={discardConflictingPendingAndRecover} disabled={syncing || !guardRecoveryPin}>
                  {syncing ? "Recuperando..." : "Confirmar recuperación"}
                </button>
              </div>
            </div>
          </div>
        )}
        {coverageEditOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Sin cobertura</h2>
              <p>Para modificar una incidencia necesitas conexión.</p>
            </div>
          </div>
        )}
        {conflictOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>ID de incidencia duplicado</h2>
              <p>
                Este registro no se ha enviado para evitar duplicar un
                incidente.
              </p>
              <p className="muted">
                Corrige el ID. El material seleccionado se conservará.
              </p>
              <label>Nuevo ID de incidencia</label>
              <input
                value={conflictNewId}
                inputMode="numeric"
                maxLength={9}
                onChange={(e) =>
                  setConflictNewId(
                    e.target.value.replace(/\D/g, "").slice(0, 9),
                  )
                }
              />
              <div className="toolbar">
                <button
                  className="secondary"
                  onClick={() => setConflictOpen(false)}
                >
                  Cancelar
                </button>
                <button className="primary" onClick={correctPendingId}>
                  Guardar ID
                </button>
              </div>
            </div>
          </div>
        )}
        {duplicateOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Error</h2>
              <p>Este ID de incidencia ya existe en esta unidad.</p>
              <p className="muted">
                Comprueba el número o introduce un ID diferente.
              </p>
              <button
                className="primary full"
                onClick={() => setDuplicateOpen(false)}
              >
                Entendido
              </button>
            </div>
          </div>
        )}
        {missingIncidentOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Falta el ID de incidencia</h2>
              <p>
                Introduce y confirma el ID de la incidencia antes de enviar el
                registro.
              </p>
              <button
                className="primary full"
                onClick={() => {
                  setMissingIncidentOpen(false);
                  const input = document.querySelector("[data-incident-input]");
                  input?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                  input?.focus();
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        )}
        {invalidIncidentOpen && (
          <div className="modal-backdrop">
            <div className="card export-modal">
              <h2>Número de incidente incorrecto</h2>
              <p>El número debe contener exactamente 9 dígitos.</p>
              <p className="muted">
                Corrígelo y vuelve a confirmar el incidente.
              </p>
              <button
                className="primary full"
                onClick={() => {
                  setInvalidIncidentOpen(false);
                  document.querySelector("[data-incident-input]")?.focus();
                }}
              >
                Modificar número
              </button>
            </div>
          </div>
        )}
        {svbVehicleChangeOpen && (
          <div className="modal-backdrop">
            <form
              className="card export-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="svb-vehicle-change-title"
              onSubmit={(event) => {
                event.preventDefault();
                confirmSvbVehicleChange();
              }}
            >
              <h2 id="svb-vehicle-change-title">Cambiar vehículo SVB</h2>
              <label>Nueva rotulación del vehículo TSU</label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="4 cifras"
                maxLength={4}
                value={svbVehicleNewLabel}
                onChange={(event) => setSvbVehicleNewLabel(event.target.value.replace(/\D/g, "").slice(0, 4))}
                autoFocus
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSvbVehicleChangeOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary"
                  disabled={svbVehicleNewLabel.length !== 4}
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        )}
        {message && (
          <div className="modal-backdrop app-notice-backdrop" role="alert">
            <div className="card export-modal">
              <h2 style={{ textAlign: "center" }}>Aviso</h2>
              <p style={{ textAlign: "center" }}>{message}</p>
            </div>
          </div>
        )}
        {mode === "worker" && !currentUnit && (
          <div className="card">
            <h2>Configuración inicial del móvil</h2>
            <div className="card"><strong>Perfil del móvil</strong><p>Unidad o Material de supervisión: configuración habitual. Para un auditor personal, utiliza esta opción:</p><button className="secondary full" onClick={chooseAuditorProfile}>Soy Auditor · Nombre y apellidos</button></div>
            <p className="muted">
              Solo la persona administradora puede asignar la unidad.
            </p>
            <label>PIN administrador</label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              name="initial-unit-pin"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
            />
            <label>Lot</label>
            <select
              value={selectedLot}
              onChange={(e) => {
                setSelectedLot(e.target.value);
                setSelectedZone("");
                setUnit("");
              }}
            >
              <option value="">Selecciona...</option>
              {Object.keys(LOTS).map((name) => (
                <option
                  key={name}
                  value={name}
                  disabled={!Object.keys(LOTS[name] || {}).length}
                >
                  {name}
                  {Object.keys(LOTS[name] || {}).length
                    ? ""
                    : " — próximamente"}
                </option>
              ))}
            </select>
            {selectedZone && (
              <>
                <p className="selected-zone">
                  {selectedLot} · Supervisión {selectedZone}
                </p>
                <label>Tipo de servicio</label>
                <select value={selectedService} onChange={e=>{setSelectedService(e.target.value);setSelectedChecklist('');setSelectedVehicle('');setSelectedWarehouse('');setUnit('');setSelectedShiftStart('');}}>
                  <option value="">Selecciona TSU o TSNU</option><option>TSU</option><option>TSNU</option>
                </select>
                {selectedService === 'TSNU' && <p>Checklist TSNU automático, por fecha y sin horario.{!Object.keys(TSNU_UNITS[selectedLot]?.[selectedZone] || {}).length && ' No hay unidades TSNU configuradas en esta zona.'}</p>}
                <label>Unidad</label>
                <UnitSelector value={unit} units={selectedService === 'TSU' ? LOTS[selectedLot][selectedZone] : selectedService === 'TSNU' ? TSNU_UNITS[selectedLot]?.[selectedZone] || {} : {}} onChange={u=>{setUnit(u);setSelectedWarehouse('');setSelectedShiftStart('');setSelectedChecklist('');setSelectedVehicle('');setShiftPickerOpen(false);}} />
                {unit && selectedService === 'TSNU' && <><p className="selected-zone">Checklist TSNU · {tsnuChecklistLabel(unit)} · Detectado automáticamente</p><label>Almacén asignado</label><select value={selectedWarehouse} onChange={e=>setSelectedWarehouse(e.target.value)}><option value="">Selecciona el almacén</option>{(getWarehouseScope(selectedLot,selectedZone)?.warehouses||[]).map(w=><option key={w.id} value={w.id}>{w.kind==='central'?'Almacén central':'Subalmacén'} · {w.name}</option>)}</select>{selectedWarehouse&&<p className="selected-zone">Los consumos futuros se descontarán de este almacén.</p>}</>}
                {unit && !isSupervisorMaterial(unit) && selectedService === 'TSU' && <>
                  <label>Checklist asignado</label>
                  <select value={selectedChecklist} onChange={e=>{setSelectedChecklist(e.target.value);setSelectedVehicle('');if(e.target.value){setShiftPickerTarget('initial');setShiftPickerOpen(true);}}}>
                    <option value="">Selecciona checklist</option>{TSU_CHECKLISTS.map(v=><option key={v}>{v}</option>)}
                  </select>
                  {["SVB","SVB 4x4"].includes(selectedChecklist) && <><label>Rotulación del vehículo TSU</label><input inputMode="numeric" maxLength="4" placeholder="Ej. 5439" value={selectedVehicle} onChange={e=>setSelectedVehicle(e.target.value.replace(/\D/g,'').slice(0,4))}/><p className="muted">Los técnicos podrán cambiarla si se sustituye el vehículo.</p></>}
                </>}
                {unit && !isSupervisorMaterial(unit) && selectedService === 'TSU' && (
                  <p className="selected-zone">
                    Inicio de guardia: {selectedShiftStart || "pendiente"}
                  </p>
                )}
              </>
            )}
            <button
              className="primary full"
              style={{ marginTop: 12 }}
              onClick={selectedZone ? saveUnit : openZoneSelector}
            >
              {selectedZone ? "Asignar este móvil" : "Elegir supervisión"}
            </button>
          </div>
        )}
        {mode === "worker" && currentUnit && (
          <>
            {!isSupervisorMaterial(currentUnit) && <ChecklistDailyReminder lot={localStorage.getItem(KEY.lot)||lot} zone={currentChecklistConfig.zone||unitZone(currentUnit)} unit={displayUnit(currentUnit)} service={currentChecklistConfig.service} checklist={currentChecklistConfig.checklist} shift={localStorage.getItem(KEY.shift)} authorized={deviceAuth.checked&&deviceAuth.authorized} blocked={syncing} isBusy={()=>consumptionOperationRef.current} tick={guardTick}/>}
            {!isSupervisorMaterial(currentUnit) && ["SVB","SVB 4x4"].includes(currentChecklistConfig.checklist) && <ChecklistPendingNotice lot={localStorage.getItem(KEY.lot)||lot} zone={currentChecklistConfig.zone||unitZone(currentUnit)} unit={displayUnit(currentUnit)} type="SVB"/>}
            {isSupervisorMaterial(currentUnit) && (
              <React.Suspense fallback={<div className="card">Cargando auditorías...</div>}>
                <VehicleAudit key={`${currentUnit}:${lot}`} supervisor={displayUnit(currentUnit)} lot={localStorage.getItem(KEY.lot) || lot} zone={currentChecklistConfig.zone || unitZone(currentUnit)} authorized={deviceAuth.checked && deviceAuth.authorized} />
              </React.Suspense>
            )}
            {!isSupervisorMaterial(currentUnit) && currentChecklistConfig.service !== 'TSNU' && currentChecklistConfig.checklist === 'Polivalente' && (
              <React.Suspense fallback={<div className="card">Cargando checklist BP…</div>}><BpUnitChecklist key={`${lot}:${currentUnit}`} unit={displayUnit(currentUnit)} lot={localStorage.getItem(KEY.lot)||lot} zone={currentChecklistConfig.zone||unitZone(currentUnit)} shift={localStorage.getItem(KEY.shift)} authorized={deviceAuth.checked&&deviceAuth.authorized}/></React.Suspense>
            )}
            {!isSupervisorMaterial(currentUnit) && currentChecklistConfig.service !== 'TSNU' && currentChecklistConfig.checklist === 'Logística' && (
              <React.Suspense fallback={<div className="card">Cargando checklist SL…</div>}><SlUnitChecklist key={`${lot}:${currentUnit}`} unit={displayUnit(currentUnit)} lot={localStorage.getItem(KEY.lot)||lot} zone={currentChecklistConfig.zone||unitZone(currentUnit)} shift={localStorage.getItem(KEY.shift)} authorized={deviceAuth.checked&&deviceAuth.authorized}/></React.Suspense>
            )}
            {!isSupervisorMaterial(currentUnit) && currentChecklistConfig.service !== 'TSNU' && currentChecklistConfig.checklist === 'VIR' && (
              <React.Suspense fallback={<div className="card">Cargando checklist VIR…</div>}><VirUnitChecklist key={`${lot}:${currentUnit}`} unit={displayUnit(currentUnit)} lot={localStorage.getItem(KEY.lot)||lot} zone={currentChecklistConfig.zone||unitZone(currentUnit)} shift={localStorage.getItem(KEY.shift)} authorized={deviceAuth.checked&&deviceAuth.authorized}/></React.Suspense>
            )}
            {!isSupervisorMaterial(currentUnit) && currentChecklistConfig.service !== 'TSNU' && !['Polivalente','Logística','VIR'].includes(currentChecklistConfig.checklist) && (
              <div className="card">
                <button type="button" disabled={["SVB","SVB 4x4"].includes(currentChecklistConfig.checklist) ? !svbAssignedGuard(localStorage.getItem(KEY.shift), new Date(guardTick)) : !currentGuard.active} className="full" style={{ background: "#ffdc45", color: "#222", border: "2px solid #bc9500", fontWeight: 800, padding: 16, borderRadius: 12 }} onClick={() => openSvbChecklist()}>
                  Checklist
                </button>
                {["SVB","SVB 4x4"].includes(currentChecklistConfig.checklist) && (
                  <button type="button" className="secondary full" style={{ marginTop: 10 }} onClick={changeSvbVehicle}>
                    Cambiar vehículo SVB
                  </button>
                )}
              </div>
            )}
            {currentChecklistConfig.service === 'TSNU' && deviceAuth.authorized && (
              <React.Suspense fallback={<div className="card"><p>Cargando checklist TSNU...</p></div>}>
                <ChecklistDemo
                  unit={currentUnit}
                  lot={localStorage.getItem(KEY.lot) || lot}
                  zone={currentChecklistConfig.zone || unitZone(currentUnit)}
                  warehouse={currentChecklistConfig.warehouse || tsnuWarehouse(currentUnit, localStorage.getItem(KEY.lot) || lot, currentChecklistConfig.zone || unitZone(currentUnit))}
                  assignedChecklist="TSNU"
                  production
                  materials={MATERIALS.filter(m=>materialVisibility[m]!==false&&isTsnuMaterial(m)).sort((a,b)=>compareMaterialLabels(a,b,materialLabel))}
                />
              </React.Suspense>
            )}
            {currentChecklistConfig.service !== 'TSNU' && !unitUsesWarehouse(currentUnit) && (
              <div className="card" role="status">
                <strong>Abastecimiento externo</strong>
                <p>Esta unidad recibe el material por canales externos. No registra consumos ni descuenta material de los almacenes Falck.</p>
              </div>
            )}
            {deviceAuth.checked && deviceAuth.enforcement && (
              <div className={`card device-auth-card ${deviceAuth.authorized ? "device-authorized" : "device-demo"}`}>
                <div>
                  <strong>
                    {deviceAuth.verificationPending ? "Acceso pendiente de verificar" : deviceAuth.authorized ? "Dispositivo autorizado" : "Modo demostración"}
                  </strong>
                  <p className="small">
                    {deviceAuth.verificationPending
                      ? "Puedes seguir registrando el trabajo en este móvil. Los envíos quedarán pendientes hasta recuperar la sesión y confirmar la autorización."
                      : currentChecklistConfig.service === 'TSNU'
                      ? deviceAuth.authorized
                        ? "Dispositivo TSNU autorizado. El checklist y los consumos están conectados con el almacén asignado."
                        : "Unidad TSNU asignada, pero dispositivo sin autorización vigente. La administración debe autorizarlo para registrarlo en Dispositivos oficiales. El checklist todavía no está activo."
                      : currentChecklistConfig.checklist === 'VIR'
                        ? deviceAuth.authorized
                          ? "Dispositivo VIR autorizado. Solo se enviarán checklist e inoperatividades."
                          : "Puedes consultar el checklist VIR, pero debes autorizar el dispositivo para enviar datos."
                        : deviceAuth.authorized
                          ? "Los consumos se enviarán y actualizarán el stock."
                          : "Puedes probar la aplicación, pero no se enviará ningún dato ni se modificará el stock."}
                  </p>
                </div>
                {!deviceAuth.authorized && (
                  <>
                    {readAuthDiagnostic(localStorage)?.unit === currentUnit && !readAuthDiagnostic(localStorage)?.resolvedAt && (
                      <p className="small" role="status">
                        Diagnóstico de sesión: {authDiagnosticLabel(readAuthDiagnostic(localStorage)?.reason)}
                        {" "}Detectado el {new Date(readAuthDiagnostic(localStorage).detectedAt).toLocaleString("es-ES")} ({readAuthDiagnostic(localStorage).version}).
                      </p>
                    )}
                    <button className="primary" onClick={() => setDeviceActivationOpen(true)}>
                      Autorizar dispositivo
                    </button>
                  </>
                )}
              </div>
            )}
            {currentChecklistConfig.service !== 'TSNU' && <>
            {unitUsesWarehouse(currentUnit) && <>
            <div className="card">
              <div className="section-title">
                <div>
                  <h2>Consumo de guardia</h2>
                </div>
                <div className="small muted">
                  Almacén: {unitWarehouse(currentUnit)}
                </div>
              </div>
              <div className={`guard-summary ${currentGuard.active ? "guard-active" : "guard-closed"}`}>
                <strong>{currentGuard.active ? "Guardia activa" : "Guardia cerrada"}</strong>
                <span>
                  {currentGuard.active
                    ? `Registro ${currentGuard.code} · ${currentGuard.label}`
                    : currentGuard.reason}
                </span>
              </div>
              <label>Buscar material</label>
              <input
                value={search}
                disabled={!currentGuard.active}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Escribe el nombre del material..."
              />
            </div>
            <div className="card">
              <h3>Material consumido</h3>
              <p className="muted small">
                Todo comienza a 0. Solo se guardará el material con cantidad
                superior a cero.
              </p>
              {filtered.map((m) => (
                <div
                  className={`material${(quantities[m] || 0) > 0 ? " material-selected" : ""}`}
                  key={m}
                >
                  <span>
                    {materialLabel(m)}
                    {isCritical(m) ? (
                      <span
                        className="critical-icon"
                        title="Material crítico"
                        aria-label="Material crítico"
                      >
                        ⚠
                      </span>
                    ) : (
                      ""
                    )}
                  </span>
                  <div className="counter">
                    <button disabled={!currentGuard.active} onClick={() => dec(m)}>-</button>
                    <span className="qty">{quantities[m] || 0}</span>
                    <button disabled={!currentGuard.active} onClick={() => inc(m)}>+</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="send-actions">
              <button
                className="primary full send-button"
                onClick={() => submit(false)}
                disabled={!currentGuard.active}
              >
                Guardar consumo
              </button>
              <button
                className="secondary full sync-button"
                onClick={syncPending}
                disabled={syncing || pending === 0}
              >
                {syncing
                  ? "Sincronizando..."
                  : `Sincronizar pendientes (${pending})`}
              </button>
              {guardRecoveryBlocked && (
                <button className="danger full" onClick={()=>{setGuardRecoveryPin("");setGuardRecoveryPinOpen(true);}} disabled={syncing}>
                  Recuperar la guardia actual con supervisión
                </button>
              )}
              {!isSupervisorMaterial(currentUnit) &&
                !currentGuardAlreadySubmitted &&
                Object.values(quantities).every((quantity) => !quantity) && (
                  <button
                    className="secondary full zero-guard-button"
                    onClick={() => setZeroGuardOpen(true)}
                    disabled={!currentGuard.active}
                  >
                    Finalizar guardia - cero consumos
                  </button>
                )}
            </div>
            </>}
            </>}
          </>
        )}
        {mode === "admin" && !adminOk && (
          <div className="card">
            <h2>Administración</h2>
            <label>Código de acceso</label>
            <input
              type="password"
              inputMode="text"
              autoComplete="new-password"
              name="admin-access-code"
              maxLength={13}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
            />
            <button
              className="primary full"
              style={{ marginTop: 12 }}
              onClick={adminLogin}
            >
              Entrar
            </button>
          </div>
        )}
        {mode === "admin" && adminOk && (
          <>
            <React.Suspense fallback={null}><UnitOperabilityReport access={adminAccess} lots={LOTS} open={inoperabilityReportOpen} onClose={()=>setInoperabilityReportOpen(false)}/></React.Suspense>
            <div className="card">
              <div className="admin-panel-heading">
                <h2>Panel de administración</h2>
                <React.Suspense fallback={null}><AuditorManager access={adminAccess} compact/></React.Suspense>
                {!adminReportOnly && <React.Suspense fallback={null}><ChecklistReference access={adminAccess} compact/></React.Suspense>}
              </div>
              <div className="admin-access-summary">
                <strong>
                  {adminAccessLabel(adminAccess)}
                </strong>
                <span>
                  {hasLotManagement(adminAccess,'inventory') ? `Gestión de dispositivos e inventarios · ${adminAccess.management_lot} · Todas sus zonas` : adminReportOnly ? "Solo consulta y descarga de informes · Todos los lotes y zonas" : adminCanAccessAllZones ? "Acceso a todas las zonas" : "Acceso limitado a su zona"}
                </span>
              </div>
              <div className="toolbar">
                <div className="admin-report-actions">
                <button
                  className="admin-report-general"
                  onClick={() => setExportLotOpen(true)}
                >
                  Descargar informe
                </button>
                {canReadInoperability(adminAccess) && <button className="admin-report-inoperability" onClick={()=>setInoperabilityReportOpen(true)}>
                  Informe de inoperatividades
                </button>}
                </div>
                {canCorrectConsumption(adminAccess) && <button className="secondary" onClick={openConsumptionCorrection}>
                  Corregir consumo
                </button>}
                {adminCanManageCodes && (
                  <button className="secondary" onClick={changePin}>Cambiar PIN de unidades</button>
                )}
                {canReadSystemStatus(adminAccess) && (
                  <button className="secondary" onClick={loadSystemStatus}>Estado del sistema</button>
                )}
                {adminCanManageCodes && (
                  <button className="secondary" onClick={rotateDeviceActivationCode}>Renovar código dispositivos</button>
                )}
                {adminCanManageCodes && (
                  <button className="secondary" onClick={() => { setAccessCodesError(""); setAccessCodesOpen(true); }}>
                    Configurar códigos de acceso
                  </button>
                )}
                {canViewDevices(adminAccess) && (
                  <button className="secondary" onClick={openDeviceManager} disabled={deviceManagerLoading}>
                    {isSupervisorDeviceView(adminAccess)?'Ver dispositivos activos':'Gestionar dispositivos'}
                  </button>
                )}
                {!adminReportOnly && <button
                  className="secondary"
                  onClick={() => {
                    const opening = !stockDemoOpen;
                    setStockDemoOpen(opening);
                    if (opening) {
                      setStockDemoLocation("");
                    }
                  }}
                >
                  {stockDemoOpen ? "Cerrar STOCK" : "STOCK"}
                </button>}
              </div>
            </div>
            {stockDemoOpen && !adminReportOnly && (
              <section className="card stock-demo">
                <div className="stock-demo-title">
                  <div>
                    <h2>Stock</h2>
                    <p className="muted">
                      Inventario real compartido y actualizado.
                    </p>
                  </div>
                  <div className="stock-demo-title-actions">
                    <button className="secondary" onClick={loadRemoteStock} disabled={stockRemoteLoading}>
                      {stockRemoteLoading ? "Actualizando..." : "Actualizar stock"}
                    </button>
                    <button className="secondary" onClick={exportStockInventory} disabled={stockRemoteLoading || !stockDemoReady}>
                      Exportar inventario
                    </button>
                    {(adminCanChooseStockZones || adminAccess?.zone === stockDemoZone) && (
                      <button className="primary" onClick={() => setStockReplenishmentOpen(true)} disabled={stockRemoteLoading || !stockRemoteLoaded || !stockDemoReady}>
                        Qué llevar a cada almacén
                      </button>
                    )}
                    <button className="secondary" onClick={openStockHistory} disabled={stockRemoteLoading || !stockDemoReady}>
                      Historial de movimientos
                    </button>
                  </div>
                </div>
                <div className="stock-demo-scope">
                  <div>
                    <label>Lote</label>
                    <select
                      value={stockDemoLot}
                      disabled={stockInventorySaving || stockInventoryEditOpen || stockMinimumOpen || !!stockPickerOpen || stockHistoryLoading || stockRemoteLoading}
                      onChange={(e) => {
                        setStockDemoLot(e.target.value);
                        setStockDemoZone("");
                      }}
                    >
                      {managementLots(adminAccess,Object.keys(LOTS)).map((lot) => (
                        <option key={lot}>{lot}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Almacén central</label>
                    <select
                      value={stockDemoZone}
                      onChange={(e) => setStockDemoZone(e.target.value)}
                      disabled={!Object.keys(LOTS[stockDemoLot] || {}).length || stockInventorySaving || stockInventoryEditOpen || stockMinimumOpen || !!stockPickerOpen || stockHistoryLoading || stockRemoteLoading}
                    >
                      <option value="">Selecciona...</option>
                      {Object.keys(LOTS[stockDemoLot] || {})
                        .filter((zone) => adminCanChooseStockZones || zone === adminAccess?.zone)
                        .sort((a, b) => a.localeCompare(b))
                        .map((zone) => (
                          <option key={zone}>{zone}</option>
                        ))}
                    </select>
                  </div>
                </div>
                {stockDemoReady ? (
                  <>
                <div className="stock-demo-cards">
                  <div>
                    <small>Almacén central</small>
                    <strong>{stockScope.central.name}</strong>
                    <span>{STOCK_DEMO_MATERIALS.length} artículos disponibles</span>
                  </div>
                  <div>
                    <small>Subalmacenes</small>
                    <strong>{stockScope.warehouses.filter((warehouse) => warehouse.kind === "subwarehouse").length}</strong>
                    <span>{stockScope.warehouses.filter((warehouse) => warehouse.kind === "subwarehouse").map((warehouse) => warehouse.name).join(", ")}</span>
                  </div>
                  <div>
                    <small>Unidades vinculadas</small>
                    <strong>{Object.keys(stockScope.unitAssignments).filter((unit) => !unit.startsWith("Material Supervisor") && !unit.startsWith("SUPERVISOR_")).length}</strong>
                    <span>Unidades asignadas al central o a su subalmacén</span>
                  </div>
                </div>
                <div className="stock-demo-actions">
                  <div className="stock-demo-action">
                    <h3>1. Recibir pedido</h3>
                    <p className="muted small">
                      Selecciona todos los artículos y cantidades que han llegado
                      al almacén central de {stockScope.central.name}.
                    </p>
                    <button className="primary full" onClick={() => openStockPicker("entry")}>
                      Seleccionar material recibido
                    </button>
                  </div>
                  <div className="stock-demo-action">
                    <h3>2. Reponer subalmacén</h3>
                    <p className="muted small">
                      Resta del central y suma en el destino elegido.
                    </p>
                    <label>Destino</label>
                    <select
                      value={stockDemoTarget}
                      onChange={(e) => setStockDemoTarget(e.target.value)}
                    >
                      {STOCK_DEMO_LOCATIONS.slice(1).map((location) => (
                        <option key={location}>{location}</option>
                      ))}
                    </select>
                    <button className="primary full" onClick={() => openStockPicker("transfer")}>
                      Seleccionar material para reponer
                    </button>
                  </div>
                </div>
                <div className="stock-demo-bottom">
                  <div className="stock-demo-stock">
                    <div className="stock-demo-subtitle">
                      <h3>Existencias actuales</h3>
                      <select
                        value={stockDemoLocation}
                        onChange={(e) => {
                          setStockInventoryEditOpen(false);
                          setStockInventoryTarget(null);
                          setStockInventoryDrafts({});
                          setStockInventoryOriginals({});
                          setStockDemoLocation(e.target.value);
                          if (e.target.value) loadRemoteStock();
                        }}
                        disabled={stockRemoteLoading || stockInventorySaving || stockInventoryEditOpen}
                      >
                        <option value="">Selecciona un almacén...</option>
                        {STOCK_DEMO_LOCATIONS.map((location) => (
                          <option key={location}>{location}</option>
                        ))}
                      </select>
                      {stockDemoLocation && (
                        <button className="stock-edit-button" onClick={openStockInventoryEditor} disabled={stockRemoteLoading || !stockRemoteLoaded || stockInventorySaving}>
                          Editar inventario
                        </button>
                      )}
                      {adminCanManageMinimums && stockDemoLocation && (
                        <button className="stock-minimum-button" onClick={openStockMinimumEditor} disabled={stockRemoteLoading || !stockRemoteLoaded}>
                          Editar mínimos
                        </button>
                      )}
                    </div>
                    {stockDemoLocation && !stockRemoteLoading ? (
                      <>
                        {stockRemoteLoading && (
                          <p className="muted">Cargando inventario...</p>
                        )}
                        <label>Buscar material en inventario</label>
                        <input
                          value={stockInventorySearch}
                          onChange={(e) => setStockInventorySearch(e.target.value)}
                          placeholder="Escribe el nombre del material..."
                        />
                        <div className="stock-table-scroll" role="region" aria-label="Existencias del almacén" tabIndex="0">
                        <table className="stock-inventory-table">
                          <thead>
                            <tr>
                              <th>Material</th>
                              <th>Cantidad</th>
                              <th>Mínimo</th>
                              <th>Tipo</th>
                              <th>Unidades</th>
                              <th>Estado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {STOCK_DEMO_MATERIALS.filter((material) =>
                              materialLabel(material).toLowerCase().includes(stockInventorySearch.toLowerCase()),
                            ).map((material) => {
                              const quantity = Number(stockDemo.levels[stockDemoLocation][material] || 0);
                              const minimum = Number(stockMinimums[stockDemoLocation]?.[material] || 0);
                              const stockStatusClass = minimum <= 0
                                ? ""
                                : quantity < minimum
                                  ? "stock-below-minimum"
                                  : "stock-above-minimum";
                              const supplyType = stockMaterialTypes[material] || "standard";
                              const stockStatus = supplyType === "supervisor"
                                ? "Material supervisor"
                                : minimum <= 0
                                  ? "Sin mínimo configurado"
                                : quantity < minimum
                                  ? "Reposición necesaria"
                                  : "Stock correcto";
                              return (
                              <tr key={material} className={stockStatusClass}>
                                <td>{materialLabel(material)}</td>
                                <td>{quantity}</td>
                                <td>{minimum}</td>
                                <td className="stock-type-cell">
                                  {adminCanAccessAllZones ? (
                                    <select
                                      className="stock-type-select"
                                      value={supplyType}
                                      disabled={stockMaterialTypeSaving === material}
                                      onChange={(event) => changeMaterialSupplyType(material, event.target.value)}
                                    >
                                      <option value="standard">Estándar</option>
                                      <option value="supervisor">Supervisor</option>
                                    </select>
                                  ) : supplyType === "supervisor" ? "Supervisor" : "Estándar"}
                                </td>
                                <td className="stock-type-cell">
                                  {adminCanAccessAllZones ? (
                                    <select
                                      className="stock-type-select"
                                      value={materialVisibility[material] === false ? "hidden" : "visible"}
                                      disabled={stockMaterialTypeSaving === material}
                                      onChange={(event) => changeMaterialUnitVisibility(material, event.target.value === "visible")}
                                    >
                                      <option value="visible">Visible</option>
                                      <option value="hidden">Oculto</option>
                                    </select>
                                  ) : materialVisibility[material] === false ? "Oculto" : "Visible"}
                                </td>
                                <td className="stock-status">{stockStatus}</td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        </div>
                      </>
                    ) : (
                      <p className="muted stock-empty">
                        Selecciona un almacén para consultar o modificar sus existencias.
                      </p>
                    )}
                  </div>
                </div>
                {stockPickerOpen && (
                  <div className="modal-backdrop">
                    <div className="card export-modal stock-picker-modal">
                      <h2>
                        {stockPickerOpen === "entry"
                          ? "Material recibido"
                          : stockPickerOpen === "transfer"
                            ? "Material para reponer"
                            : "Consumo simulado"}
                      </h2>
                      <p className="muted">
                        {stockPickerOpen === "entry" ? "Escribe la cantidad recibida o usa los botones + / −." : stockPickerOpen === "transfer" ? "Escribe la cantidad para reponer o usa los botones + / −." : "Usa el buscador y los botones + / −."} Puedes seleccionar
                        varios artículos en la misma operación.
                      </p>
                      {stockPickerOpen === "transfer" && (
                        <div className="stock-transfer-destination" role="status">
                          <small>DESTINO CONFIRMADO</small>
                          <strong>{stockPickerTarget}</strong>
                          <span>Origen: {STOCK_DEMO_CENTRAL}</span>
                        </div>
                      )}
                      <label>Buscar material</label>
                      <input
                        autoFocus
                        value={stockPickerSearch}
                        onChange={(e) => setStockPickerSearch(e.target.value)}
                        placeholder="Escribe el nombre del material..."
                      />
                      <div className="stock-picker-list">
                        {STOCK_DEMO_MATERIALS.filter((material) =>
                          materialLabel(material).toLowerCase().includes(stockPickerSearch.toLowerCase()),
                        ).map((material) => (
                          <div
                            className={`material${(stockPickerQuantities[material] || 0) > 0 ? " material-selected" : ""}`}
                            key={material}
                          >
                            <span>{materialLabel(material)}</span>
                            <div className="counter">
                              <button onClick={() => changeStockPickerQuantity(material, -1)}>-</button>
                              {stockPickerOpen === "entry" || stockPickerOpen === "transfer" ? (
                                <input
                                  className="stock-entry-quantity"
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  aria-label={`${stockPickerOpen === "transfer" ? "Cantidad para reponer de" : "Cantidad recibida de"} ${materialLabel(material)}`}
                                  value={stockPickerQuantities[material] ?? 0}
                                  onFocus={(event) => event.target.select()}
                                  onChange={(event) => {
                                    const quantity = stockEntryQuantity(event.target.value);
                                    if (quantity !== null) setStockPickerQuantities((current) => ({ ...current, [material]: quantity }));
                                  }}
                                  onBlur={() => setStockPickerQuantities((current) => ({ ...current, [material]: Number(current[material] || 0) }))}
                                />
                              ) : <span className="qty">{stockPickerQuantities[material] || 0}</span>}
                              <button onClick={() => changeStockPickerQuantity(material, 1)}>+</button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="toolbar">
                        <button className="secondary" onClick={() => { setStockPickerOpen(""); setStockPickerTarget(""); }}>Cancelar</button>
                        <button className="primary" onClick={applyStockPicker}>
                          {stockPickerOpen === "entry" ? "Registrar entrada" : stockPickerOpen === "transfer" ? `Confirmar en ${stockPickerTarget}` : "Registrar consumo"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {stockInventoryEditOpen && (
                  <div className="modal-backdrop">
                    <div className="card export-modal stock-minimum-modal">
                      <h2>Editar inventario</h2>
                      <p className="muted">{stockInventoryTarget?.location}</p>
                      <label>Buscar material</label>
                      <input
                        autoFocus
                        value={stockInventoryEditSearch}
                        onChange={(e) => setStockInventoryEditSearch(e.target.value)}
                        placeholder="Escribe el nombre del material..."
                      />
                      <div className="stock-minimum-list">
                        {STOCK_DEMO_MATERIALS.filter((material) =>
                          materialLabel(material).toLowerCase().includes(stockInventoryEditSearch.toLowerCase()),
                        ).map((material) => (
                          <div className="stock-minimum-row" key={material}>
                            <div>
                              <strong>{materialLabel(material)}</strong>
                              <small>Mínimo: {stockMinimums[stockInventoryTarget?.location]?.[material] || 0}</small>
                            </div>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              aria-label={`Existencias de ${materialLabel(material)}`}
                              value={stockInventoryDrafts[material] ?? "0"}
                              disabled={stockInventorySaving}
                              onChange={(e) => setStockInventoryDrafts((current) => ({
                                ...current,
                                [material]: e.target.value,
                              }))}
                            />
                          </div>
                        ))}
                      </div>
                      <p className="muted small">Las cantidades sustituyen el inventario actual. Solo se aplicarán los valores modificados.</p>
                      <div className="toolbar stock-minimum-toolbar">
                        <button className="secondary" disabled={stockInventorySaving} onClick={() => setStockInventoryEditOpen(false)}>Cancelar</button>
                        <button className="primary" disabled={stockInventorySaving} onClick={saveStockInventory}>
                          {stockInventorySaving ? "Guardando..." : "Guardar inventario"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {stockMinimumOpen && (
                  <div className="modal-backdrop">
                    <div className="card export-modal stock-minimum-modal">
                      <h2>{stockDemoLocation === STOCK_DEMO_CENTRAL ? "Margen de seguridad" : "Editar mínimos"}</h2>
                      <p className="muted">{stockDemoLocation}</p>
                      <label>Buscar material</label>
                      <input
                        autoFocus
                        value={stockMinimumSearch}
                        onChange={(e) => setStockMinimumSearch(e.target.value)}
                        placeholder="Escribe el nombre del material..."
                      />
                      <div className="stock-minimum-list">
                        {STOCK_DEMO_MATERIALS.filter((material) =>
                          materialLabel(material).toLowerCase().includes(stockMinimumSearch.toLowerCase()),
                        ).map((material) => (
                          <div className="stock-minimum-row" key={material}>
                            <div>
                              <strong>{materialLabel(material)}</strong>
                              {stockDemoLocation === STOCK_DEMO_CENTRAL ? (
                                <small>Base: {stockMinimumBases[stockDemoLocation]?.[material] || 0} · Mínimo final: {Math.ceil((stockMinimumBases[stockDemoLocation]?.[material] || 0) * (1 + Number(stockMinimumDrafts[material] || 0) / 100))}</small>
                              ) : (
                                <small>Stock actual: {stockDemo.levels[stockDemoLocation]?.[material] || 0}</small>
                              )}
                            </div>
                            {stockDemoLocation === STOCK_DEMO_CENTRAL ? (
                              <div className="safety-counter">
                                <button type="button" aria-label={`Reducir margen de ${materialLabel(material)}`} onClick={() => setStockMinimumDrafts((current) => ({ ...current, [material]: String(Math.max(0, Number(current[material] || 0) - 5)) }))}>−</button>
                                <strong>{stockMinimumDrafts[material] ?? "30"}%</strong>
                                <button type="button" aria-label={`Aumentar margen de ${materialLabel(material)}`} onClick={() => setStockMinimumDrafts((current) => ({ ...current, [material]: String(Math.min(200, Number(current[material] || 0) + 5)) }))}>+</button>
                              </div>
                            ) : (
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                aria-label={`Mínimo de ${materialLabel(material)}`}
                                value={stockMinimumDrafts[material] ?? "0"}
                                onChange={(e) => setStockMinimumDrafts((current) => ({ ...current, [material]: e.target.value }))}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="muted small">{stockDemoLocation === STOCK_DEMO_CENTRAL
                        ? "Todos empiezan con un 30%. Usa − y + para ajustar cada material en pasos de 5%."
                        : "El valor 0 desactiva la alerta. Solo se aplicarán los mínimos que hayas cambiado."}</p>
                      <div className="toolbar stock-minimum-toolbar">
                        <button className="secondary" onClick={() => setStockMinimumOpen(false)}>Cancelar</button>
                        <button className="primary" onClick={saveStockMinimums}>Guardar mínimos</button>
                      </div>
                    </div>
                  </div>
                )}
                {stockReplenishmentOpen && (
                  <ReplenishmentPanel key={`${stockScope.key}:${adminAccessLabel(adminAccess)}`}
                    scope={stockScope} actor={adminAccessLabel(adminAccess)}
                    groups={stockReplenishmentGroups} materials={STOCK_DEMO_MATERIALS}
                    materialLabel={materialLabel} levels={stockDemo.levels} minimums={stockMinimums}
                    inventoryReady={stockRemoteLoaded && !stockRemoteLoading}
                    onClose={()=>setStockReplenishmentOpen(false)} onRefresh={()=>loadRemoteStock(7000)}
                    onExcel={exportStockReplenishmentExcel} onPdf={exportStockReplenishmentPdf}
                    onSubmit={async request=>{
                      await ensureAnonymousSession();
                      const {data,error}=await supabase.rpc('confirm_warehouse_replenishment',request);
                      if(error)throw error;
                      return data;
                    }}/>
                )}
                {stockHistoryOpen && (
                    <div className="modal-backdrop">
                      <div className="card export-modal stock-replenishment-modal">
                        <h2>Descargar historial de movimientos</h2>
                        {stockHistoryMessage && (
                          <p role="status" style={{ padding: "12px", background: "#fff3d6", color: "#704500", border: "1px solid #dba949", borderRadius: "10px", textAlign: "center" }}>
                            {stockHistoryMessage}
                          </p>
                        )}
                        <p className="muted">Incluye entradas al almacén central y traslados a subalmacenes. Selecciona el periodo y el destino. Los movimientos se consultarán únicamente al descargar el Excel.</p>
                        <div className="stock-history-filters">
                          <label>Desde<input type="date" value={stockHistoryFrom} onChange={(e) => setStockHistoryFrom(e.target.value)} /></label>
                          <label>Hasta<input type="date" value={stockHistoryTo} onChange={(e) => setStockHistoryTo(e.target.value)} /></label>
                          <label>Destino<select value={stockHistoryDestination} onChange={(e) => setStockHistoryDestination(e.target.value)}><option value="">Todos</option>{STOCK_DEMO_LOCATIONS.map((location) => <option key={location} value={STOCK_REMOTE_IDS[location]}>{location}</option>)}</select></label>
                        </div>
                        <div className="toolbar stock-minimum-toolbar">
                          <button className="secondary" onClick={() => setStockHistoryOpen(false)}>Cerrar</button>
                          <button className="primary" onClick={exportStockHistoryExcel} disabled={stockHistoryLoading}>
                            {stockHistoryLoading ? "Descargando..." : "Descargar Excel"}
                          </button>
                        </div>
                      </div>
                    </div>
                )}
                  </>
                ) : (
                  <div className="stock-demo-coming">
                    <h3>Zona preparada para la siguiente fase</h3>
                    <p>
                      El selector ya permite trabajar por lote y supervisión. El
                      circuito de esta zona todavía no está activado. No se
                      mostrarán ni modificarán los almacenes de otra zona.
                    </p>
                    <p className="muted">
                      Cuando definamos los subalmacenes de esta zona, tendrá la misma
                      operativa: entrada de pedido, reposición y consumo vinculado.
                    </p>
                  </div>
                )}
              </section>
            )}
            <div className="card">
              <h3>Resumen</h3>
              {adminLoaded ? (
                <>
                  <p>
                    <b>Total de registros de guardia:</b> {adminRecords.length}
                  </p>
                  <p>
                    <b>Con material crítico:</b>{" "}
                    {adminRecords.filter(recordCritical).length}
                  </p>
                  <p className="muted">
                    Datos cargados: Supervisión {exportZone}, del {exportFrom}{" "}
                    al {exportTo}.
                  </p>
                </>
              ) : (
                <p className="muted">
                  Elige una supervisión y un periodo con «Descargar Excel» para
                  consultar solo esos datos.
                </p>
              )}
            </div>
            {adminLoaded && (
              <div className="card" style={{ overflowX: "auto" }}>
                <h3>Registros de guardia</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Guardia</th>
                      <th>Fecha/hora</th>
                      <th>Unidad</th>
                      <th>Material crítico</th>
                      <th>Resumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminRecords.map((r) => {
                      const c = recordCritical(r),
                        s =
                          Object.entries(aggregate(r))
                            .map(([m, n]) => `${n} ${materialLabel(m)}`)
                            .join(" · ") || "Sin material";
                      return (
                        <tr
                          key={r.id + "-" + r.unit}
                          className={c ? "yellow-row" : ""}
                        >
                          <td>{r.id}</td>
                          <td>
                            {r.date} {r.time}
                          </td>
                          <td>{r.unit}</td>
                          <td>{c ? "Sí" : "No"}</td>
                          <td>{s}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
function MobileAppRouter(){
 const [role,setRole]=useState(()=>localStorage.getItem(AUDITOR_MODE_KEY));
 const [setupIntent,setSetupIntent]=useState(false),[unresolved,setUnresolved]=useState(()=>!!readMobileProfileTransition(localStorage));
 const [routeMode,setRouteMode]=useState(currentMode);
 React.useEffect(()=>{
  const refresh=event=>{if(event?.detail?.intent==='auditor-setup')setSetupIntent(true);setRole(localStorage.getItem(AUDITOR_MODE_KEY));setUnresolved(!!readMobileProfileTransition(localStorage));setRouteMode(currentMode());};
  const storageChanged=event=>{if([AUDITOR_MODE_KEY,MOBILE_PROFILE_TRANSITION_KEY,null].includes(event.key))refresh();};
  window.addEventListener('cma-mobile-role-changed',refresh);window.addEventListener('storage',storageChanged);window.addEventListener('hashchange',refresh);
  return()=>{window.removeEventListener('cma-mobile-role-changed',refresh);window.removeEventListener('storage',storageChanged);window.removeEventListener('hashchange',refresh);};
 },[]);
 if(routeMode==='worker'&&(role==='auditor'||setupIntent||unresolved))return <React.Suspense fallback={<div className="card">Cargando perfil auditor...</div>}><AuditorPortal version="v327" provisional={setupIntent||unresolved}
  beforeAuthorize={()=>{const issue=unitProfileTransitionIssue(localStorage);if(issue)throw new Error(issue);}}
  onCancelSetup={state=>{returnFromAuditorSetup(localStorage,state,{provisional:setupIntent,unresolved:!!readMobileProfileTransition(localStorage)});setSetupIntent(false);setUnresolved(false);setRole(localStorage.getItem(AUDITOR_MODE_KEY));}}
  onAuthorized={profile=>{commitVerifiedAuditorRoute(localStorage,profile);setRole('auditor');setSetupIntent(false);setUnresolved(false);}}
  onLeave={()=>{localStorage.removeItem(AUDITOR_MODE_KEY);setSetupIntent(false);setUnresolved(false);setRole(null);}}/></React.Suspense>;
 return <App/>;
}
createRoot(document.getElementById("root")).render(<><AppUpdateNotice version="v327"/><MobileAppRouter /></>);
if ("serviceWorker" in navigator)
  addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js?v=327-hotfix", {
      updateViaCache: "none",
    }),
  );
