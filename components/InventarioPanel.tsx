'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import {
  formatFolioActa,
  generarActaInventarioPDF,
  type EstadoPrestamoInventario,
  type TipoMovimientoInventario,
} from '@/lib/pdf-inventario';
import TicketeraPanel from './TicketeraPanel';

export type CategoriaInsumo =
  | 'balones'
  | 'redes'
  | 'equipamiento'
  | 'ropa'
  | 'accesorios'
  | 'limpieza'
  | 'otro';

export type CalidadInsumo = 'excelente' | 'bueno' | 'regular' | 'critico';

export interface InventarioItem {
  id: number;
  codigo: string;
  nombre: string;
  categoria: CategoriaInsumo;
  centro_costo_codigo?: string;
  stock_total: number;
  stock_disponible: number;
  stock_en_uso: number;
  stock_danado: number;
  stock_perdido: number;
  stock_baja: number;
  estado_calidad: CalidadInsumo;
  ubicacion_base: string;
  notas: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface InventarioMovimiento {
  id: number;
  item_id: number;
  item_nombre: string;
  tipo: TipoMovimientoInventario;
  cantidad: number;
  espacio_destino: string;
  responsable_nombre: string;
  responsable_cargo: string;
  autorizado_por: string;
  estado_prestamo: EstadoPrestamoInventario;
  motivo: string;
  fecha: string | null;
  created_at: string | null;
}

interface InventarioResumen {
  total_unidades: number;
  disponibles: number;
  en_uso: number;
  danados: number;
  perdidos: number;
  bajas: number;
  prestamos_activos: number;
}

interface EspacioOption {
  id: number;
  nombre: string;
}

interface ResponsableOption {
  id: number;
  nombre: string;
  tipo: string;
  rut?: string;
  activo: number;
}

export interface InventarioConfigItem {
  id: number;
  codigo: string;
  nombre: string;
  activo: number | boolean;
  created_at?: string;
  updated_at?: string;
}

interface InventarioPanelProps {
  user: AuthUser;
  canEdit?: boolean;
  initialTab?: 'stock' | 'prestamos' | 'movimientos' | 'ticketera';
}

const DEFAULT_CENTROS_COSTO: InventarioConfigItem[] = [
  { id: 1, codigo: 'BOD', nombre: 'Bodega Central', activo: 1 },
  { id: 2, codigo: 'GYM', nombre: 'Sala de Máquinas', activo: 1 },
  { id: 3, codigo: 'CAN', nombre: 'Cancha Multipropósito', activo: 1 },
  { id: 4, codigo: 'ESG', nombre: 'Sala de Esgrima', activo: 1 },
  { id: 5, codigo: 'ADM', nombre: 'Administración', activo: 1 },
];

const DEFAULT_CATEGORIAS_CONFIG: InventarioConfigItem[] = [
  { id: 1, codigo: 'BAL', nombre: 'Balones', activo: 1 },
  { id: 2, codigo: 'RED', nombre: 'Redes y Mallas', activo: 1 },
  { id: 3, codigo: 'EQP', nombre: 'Equipamiento Deportivo', activo: 1 },
  { id: 4, codigo: 'ROP', nombre: 'Indumentaria / Petos', activo: 1 },
  { id: 5, codigo: 'ACC', nombre: 'Accesorios y Conos', activo: 1 },
  { id: 6, codigo: 'LIM', nombre: 'Limpieza', activo: 1 },
  { id: 7, codigo: 'OTR', nombre: 'Otro', activo: 1 },
];

const CATEGORIA_CODIGO_TO_SLUG: Record<string, CategoriaInsumo> = {
  BAL: 'balones',
  RED: 'redes',
  EQP: 'equipamiento',
  EQU: 'equipamiento',
  ROP: 'ropa',
  ACC: 'accesorios',
  LIM: 'limpieza',
  OTR: 'otro',
};

const SLUG_TO_CATEGORIA_CODIGO: Record<CategoriaInsumo, string> = {
  balones: 'BAL',
  redes: 'RED',
  equipamiento: 'EQP',
  ropa: 'ROP',
  accesorios: 'ACC',
  limpieza: 'LIM',
  otro: 'OTR',
};

const CATEGORIA_OPTIONS: { value: CategoriaInsumo; label: string }[] = [
  { value: 'balones', label: 'Balones' },
  { value: 'redes', label: 'Redes y Mallas' },
  { value: 'equipamiento', label: 'Equipamiento Deportivo' },
  { value: 'ropa', label: 'Indumentaria / Petos' },
  { value: 'accesorios', label: 'Accesorios y Conos' },
  { value: 'limpieza', label: 'Aseo e Higiene' },
  { value: 'otro', label: 'Otro' },
];

const CATEGORIA_LABELS: Record<CategoriaInsumo, string> = {
  balones: 'Balones',
  redes: 'Redes',
  equipamiento: 'Equipamiento',
  ropa: 'Ropa / Petos',
  accesorios: 'Accesorios',
  limpieza: 'Limpieza',
  otro: 'Otro',
};

const CALIDAD_OPTIONS: { value: CalidadInsumo; label: string }[] = [
  { value: 'excelente', label: 'Excelente' },
  { value: 'bueno', label: 'Bueno' },
  { value: 'regular', label: 'Regular' },
  { value: 'critico', label: 'Crítico' },
];

const CALIDAD_META: Record<CalidadInsumo, { label: string; badgeClass: string }> = {
  excelente: {
    label: 'Excelente',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  bueno: {
    label: 'Bueno',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
  regular: {
    label: 'Regular',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  critico: {
    label: 'Crítico',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
};

const TIPO_MOVIMIENTO_OPTIONS: { value: TipoMovimientoInventario; label: string }[] = [
  { value: 'entrega_prestamo', label: 'Entrega / Préstamo' },
  { value: 'devolucion', label: 'Devolución' },
  { value: 'ingreso_nuevo', label: 'Ingreso de Material' },
  { value: 'danado', label: 'Dañado / Pinchado' },
  { value: 'perdido', label: 'Perdido / Extraviado' },
  { value: 'baja', label: 'Baja de Insumo' },
];

const TIPO_MOVIMIENTO_META: Record<
  TipoMovimientoInventario,
  { label: string; badgeClass: string }
> = {
  entrega_prestamo: {
    label: 'Entrega / Préstamo',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  devolucion: {
    label: 'Devolución',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  ingreso_nuevo: {
    label: 'Ingreso Material',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  danado: {
    label: 'Dañado / Pinchado',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  perdido: {
    label: 'Perdido',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
  baja: {
    label: 'Baja de Insumo',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
};

const ESTADO_PRESTAMO_META: Record<
  EstadoPrestamoInventario,
  { label: string; badgeClass: string }
> = {
  activo: {
    label: 'En préstamo',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  devuelto: {
    label: 'Devuelto',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  cerrado: {
    label: 'Registrado',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
};

const RESPONSABLE_TIPO_CARGO: Record<string, string> = {
  profesor: 'Profesor / Entrenador',
  encargado_area: 'Encargado de Área',
  club: 'Representante Club',
  particular: 'Usuario Particular',
};

const BASE_ESPACIOS = [
  'Bodega Central',
  'Sala de Máquinas',
  'Cancha Multiuso / Básquetbol',
  'Cancha de Vóleibol',
];

function formatFechaHora(raw: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 16);
  return d.toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function parseNonNegInt(val: string): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.trunc(n);
}

export default function InventarioPanel({
  user,
  canEdit = true,
  initialTab = 'stock',
}: InventarioPanelProps) {
  const [activeTab, setActiveTab] = useState<'stock' | 'prestamos' | 'movimientos' | 'ticketera'>(initialTab);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Keep the selected tab synchronized with the parent section.
    setActiveTab(initialTab);
  }, [initialTab]);
  const [items, setItems] = useState<InventarioItem[]>([]);
  const [movimientos, setMovimientos] = useState<InventarioMovimiento[]>([]);
  const [resumenApi, setResumenApi] = useState<InventarioResumen | null>(null);
  const [espacios, setEspacios] = useState<EspacioOption[]>([]);
  const [responsables, setResponsables] = useState<ResponsableOption[]>([]);
  const [centrosCosto, setCentrosCosto] = useState<InventarioConfigItem[]>(DEFAULT_CENTROS_COSTO);
  const [categoriasConfig, setCategoriasConfig] = useState<InventarioConfigItem[]>(
    DEFAULT_CATEGORIAS_CONFIG
  );
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Filters: Stock
  const [stockSearch, setStockSearch] = useState('');
  const [categoriaFilter, setCategoriaFilter] = useState<'todos' | CategoriaInsumo>('todos');
  const [centroCostoFilter, setCentroCostoFilter] = useState<string>('todos');
  const [calidadFilter, setCalidadFilter] = useState<'todos' | CalidadInsumo>('todos');

  // Filters: Movimientos
  const [movSearch, setMovSearch] = useState('');
  const [movTipoFilter, setMovTipoFilter] = useState<'todos' | TipoMovimientoInventario>('todos');
  const [movEstadoFilter, setMovEstadoFilter] = useState<'todos' | EstadoPrestamoInventario>(
    'todos'
  );
  const [printingId, setPrintingId] = useState<number | null>(null);

  // Modal: Nuevo / Editar Insumo
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventarioItem | null>(null);
  const [itemCodigo, setItemCodigo] = useState('');
  const [itemCentroCostoCodigo, setItemCentroCostoCodigo] = useState('BOD');
  const [itemCategoriaCodigo, setItemCategoriaCodigo] = useState('BAL');
  const [itemNombre, setItemNombre] = useState('');
  const [itemCategoria, setItemCategoria] = useState<CategoriaInsumo>('balones');
  const [itemCalidad, setItemCalidad] = useState<CalidadInsumo>('bueno');
  const [itemUbicacion, setItemUbicacion] = useState('Bodega Central');
  const [itemStockTotal, setItemStockTotal] = useState('0');
  const [itemStockDisp, setItemStockDisp] = useState('0');
  const [itemStockUso, setItemStockUso] = useState('0');
  const [itemStockDanado, setItemStockDanado] = useState('0');
  const [itemStockPerdido, setItemStockPerdido] = useState('0');
  const [itemStockBaja, setItemStockBaja] = useState('0');
  const [itemNotas, setItemNotas] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemModalError, setItemModalError] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(false);
  const [deletingItem, setDeletingItem] = useState(false);

  // Modal: Nuevo Movimiento / Devolución
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [movItemId, setMovItemId] = useState<number | ''>('');
  const [movTipo, setMovTipo] = useState<TipoMovimientoInventario>('entrega_prestamo');
  const [movCantidad, setMovCantidad] = useState('1');
  const [movEspacioSelect, setMovEspacioSelect] = useState('Sala de Máquinas');
  const [movEspacioCustom, setMovEspacioCustom] = useState('');
  const [movRespSelect, setMovRespSelect] = useState('__custom__');
  const [movRespNombre, setMovRespNombre] = useState('');
  const [movRespCargo, setMovRespCargo] = useState('');
  const [movAutorizadoPor, setMovAutorizadoPor] = useState(user.nombre || user.usuario);
  const [movMotivo, setMovMotivo] = useState('');
  const [movOrigenId, setMovOrigenId] = useState<number | null>(null);
  const [movAutoPdf, setMovAutoPdf] = useState(false);
  const [savingMov, setSavingMov] = useState(false);
  const [movModalError, setMovModalError] = useState<string | null>(null);

  // Modal: Centros de Costo y Categorías
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configTab, setConfigTab] = useState<'centros' | 'categorias'>('centros');
  const [configModalError, setConfigModalError] = useState<string | null>(null);
  const [configModalSuccess, setConfigModalSuccess] = useState<string | null>(null);
  const [editingConfigKey, setEditingConfigKey] = useState<string | null>(null);
  const [editingConfigNombre, setEditingConfigNombre] = useState('');
  const [savingConfigKey, setSavingConfigKey] = useState<string | null>(null);
  const [newConfigCodigo, setNewConfigCodigo] = useState('');
  const [newConfigNombre, setNewConfigNombre] = useState('');
  const [creatingConfig, setCreatingConfig] = useState(false);

  const fetchInventario = useCallback(async (): Promise<{
    items: InventarioItem[] | null;
    movimientos: InventarioMovimiento[] | null;
    resumen: InventarioResumen | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/inventario', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          items: null,
          movimientos: null,
          resumen: null,
          error: data.error || 'No se pudo cargar el inventario',
        };
      }
      return {
        items: Array.isArray(data.items) ? data.items : [],
        movimientos: Array.isArray(data.movimientos) ? data.movimientos : [],
        resumen: data.resumen ?? null,
        error: null,
      };
    } catch {
      return {
        items: null,
        movimientos: null,
        resumen: null,
        error: 'Error de conexión al cargar inventario',
      };
    }
  }, []);

  const cargarInventario = useCallback(async () => {
    const result = await fetchInventario();
    if (result.items) setItems(result.items);
    if (result.movimientos) setMovimientos(result.movimientos);
    setResumenApi(result.resumen);
    if (result.error) setFeedback({ type: 'error', message: result.error });
    setLoading(false);
  }, [fetchInventario]);

  const fetchInventarioConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/inventario/config', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data) return;

      const rawCentros = Array.isArray(data.centros_costo)
        ? data.centros_costo
        : Array.isArray(data.centrosCosto)
          ? data.centrosCosto
          : null;
      const rawCategorias = Array.isArray(data.categorias)
        ? data.categorias
        : Array.isArray(data.categoriasConfig)
          ? data.categoriasConfig
          : null;

      if (rawCentros && rawCentros.length > 0) {
        setCentrosCosto(rawCentros);
      }
      if (rawCategorias && rawCategorias.length > 0) {
        setCategoriasConfig(rawCategorias);
      }
    } catch {
      // Mantener valores fallback por defecto
    }
  }, []);

  useEffect(() => {
    let active = true;

    void fetchInventario().then((result) => {
      if (!active) return;
      if (result.items) setItems(result.items);
      if (result.movimientos) setMovimientos(result.movimientos);
      setResumenApi(result.resumen);
      if (result.error) setFeedback({ type: 'error', message: result.error });
      setLoading(false);
    });

    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load configuration from the API when this panel mounts.
    void fetchInventarioConfig();

    fetch('/api/espacios?activos=true', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.espacios)) {
          setEspacios(data.espacios);
        }
      })
      .catch(() => {
        // Fallback a BASE_ESPACIOS
      });

    fetch('/api/responsables', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.responsables)) {
          setResponsables(data.responsables);
        }
      })
      .catch(() => {
        // Selector manual disponible
      });

    return () => {
      active = false;
    };
  }, [fetchInventario, fetchInventarioConfig]);

  const resumen = useMemo<InventarioResumen>(() => {
    if (resumenApi) return resumenApi;
    return items.reduce<InventarioResumen>(
      (acc, item) => {
        acc.total_unidades += Number(item.stock_total ?? 0);
        acc.disponibles += Number(item.stock_disponible ?? 0);
        acc.en_uso += Number(item.stock_en_uso ?? 0);
        acc.danados += Number(item.stock_danado ?? 0);
        acc.perdidos += Number(item.stock_perdido ?? 0);
        acc.bajas += Number(item.stock_baja ?? 0);
        return acc;
      },
      {
        total_unidades: 0,
        disponibles: 0,
        en_uso: 0,
        danados: 0,
        perdidos: 0,
        bajas: 0,
        prestamos_activos: movimientos.filter(
          (m) => m.tipo === 'entrega_prestamo' && m.estado_prestamo === 'activo'
        ).length,
      }
    );
  }, [items, movimientos, resumenApi]);

  const espacioOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of espacios) {
      if (e.nombre?.trim()) set.add(e.nombre.trim());
    }
    for (const base of BASE_ESPACIOS) {
      set.add(base);
    }
    return Array.from(set);
  }, [espacios]);

  const activeResponsables = useMemo(
    () => responsables.filter((r) => r.activo !== 0 && r.nombre?.trim()),
    [responsables]
  );

  const itemById = useMemo(() => {
    const map = new Map<number, InventarioItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  const responsableByNombre = useMemo(() => {
    const map = new Map<string, ResponsableOption>();
    for (const r of responsables) {
      if (r.nombre?.trim()) map.set(r.nombre.trim().toLowerCase(), r);
    }
    return map;
  }, [responsables]);

  const filteredItems = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (categoriaFilter !== 'todos' && item.categoria !== categoriaFilter) return false;
      if (
        centroCostoFilter !== 'todos' &&
        (item.centro_costo_codigo || 'BOD').toUpperCase() !== centroCostoFilter
      ) {
        return false;
      }
      if (calidadFilter !== 'todos' && item.estado_calidad !== calidadFilter) return false;
      if (q) {
        const hay =
          `${item.codigo} ${item.nombre} ${item.ubicacion_base} ${item.notas}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, stockSearch, categoriaFilter, centroCostoFilter, calidadFilter]);

  const filteredMovimientos = useMemo(() => {
    const q = movSearch.trim().toLowerCase();
    return movimientos.filter((mov) => {
      if (movTipoFilter !== 'todos' && mov.tipo !== movTipoFilter) return false;
      if (movEstadoFilter !== 'todos' && mov.estado_prestamo !== movEstadoFilter) return false;
      if (q) {
        const folio = formatFolioActa(mov.id).toLowerCase();
        const hay =
          `${folio} ${mov.item_nombre} ${mov.responsable_nombre} ${mov.responsable_cargo} ${mov.espacio_destino} ${mov.autorizado_por} ${mov.motivo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movimientos, movSearch, movTipoFilter, movEstadoFilter]);

  const activeCentrosCosto = useMemo(() => {
    const activos = centrosCosto.filter((c) => c.activo !== 0 && c.activo !== false);
    return activos.length > 0 ? activos : centrosCosto;
  }, [centrosCosto]);

  const activeCategoriasConfig = useMemo(() => {
    const activos = categoriasConfig.filter((c) => c.activo !== 0 && c.activo !== false);
    return activos.length > 0 ? activos : categoriasConfig;
  }, [categoriasConfig]);

  const categoriaLabelMap = useMemo(() => {
    const map: Record<string, string> = { ...CATEGORIA_LABELS };
    for (const cat of categoriasConfig) {
      const slug = CATEGORIA_CODIGO_TO_SLUG[cat.codigo.toUpperCase()];
      if (slug && cat.nombre?.trim()) {
        map[slug] = cat.nombre.trim();
      }
    }
    return map;
  }, [categoriasConfig]);

  const generatedCodigoPreview = useMemo(() => {
    let maxSeq = 0;
    for (const item of items) {
      const code = (item.codigo || '').trim().toUpperCase();
      const match = code.match(/^INV-(\d+)$/);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    return `INV-${String(maxSeq + 1).padStart(5, '0')}`;
  }, [items]);

  const openNewItemModal = () => {
    if (!canEdit) return;
    const defaultCc = activeCentrosCosto[0]?.codigo ?? 'BOD';
    const defaultCat = activeCategoriasConfig[0]?.codigo ?? 'BAL';
    setEditingItem(null);
    setItemCodigo('');
    setItemCentroCostoCodigo(defaultCc);
    setItemCategoriaCodigo(defaultCat);
    setItemNombre('');
    setItemCategoria(CATEGORIA_CODIGO_TO_SLUG[defaultCat.toUpperCase()] ?? 'balones');
    setItemCalidad('bueno');
    setItemUbicacion(espacioOptions[0] ?? 'Bodega Central');
    setItemStockTotal('10');
    setItemStockDisp('10');
    setItemStockUso('0');
    setItemStockDanado('0');
    setItemStockPerdido('0');
    setItemStockBaja('0');
    setItemNotas('');
    setItemModalError(null);
    setConfirmDeleteItem(false);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: InventarioItem) => {
    if (!canEdit) return;
    setEditingItem(item);
    setItemCodigo(item.codigo ?? '');
    setItemCentroCostoCodigo(activeCentrosCosto[0]?.codigo ?? 'BOD');
    setItemCategoriaCodigo(SLUG_TO_CATEGORIA_CODIGO[item.categoria] ?? 'OTR');
    setItemNombre(item.nombre ?? '');
    setItemCategoria(item.categoria ?? 'otro');
    setItemCalidad(item.estado_calidad ?? 'bueno');
    setItemUbicacion(item.ubicacion_base ?? 'Bodega Central');
    setItemStockTotal(String(item.stock_total ?? 0));
    setItemStockDisp(String(item.stock_disponible ?? 0));
    setItemStockUso(String(item.stock_en_uso ?? 0));
    setItemStockDanado(String(item.stock_danado ?? 0));
    setItemStockPerdido(String(item.stock_perdido ?? 0));
    setItemStockBaja(String(item.stock_baja ?? 0));
    setItemNotas(item.notas ?? '');
    setItemModalError(null);
    setConfirmDeleteItem(false);
    setItemModalOpen(true);
  };

  const stockBreakdownSum =
    parseNonNegInt(itemStockDisp) +
    parseNonNegInt(itemStockUso) +
    parseNonNegInt(itemStockDanado) +
    parseNonNegInt(itemStockPerdido) +
    parseNonNegInt(itemStockBaja);

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const nombreClean = itemNombre.trim();
    const codigoClean = itemCodigo.trim().toUpperCase();
    if (!nombreClean) {
      setItemModalError('El nombre del insumo es obligatorio');
      return;
    }

    const total = parseNonNegInt(itemStockTotal);
    const disp = parseNonNegInt(itemStockDisp);
    const uso = parseNonNegInt(itemStockUso);
    const danado = parseNonNegInt(itemStockDanado);
    const perdido = parseNonNegInt(itemStockPerdido);
    const baja = parseNonNegInt(itemStockBaja);

    if (disp + uso + danado + perdido + baja !== total) {
      setItemModalError(
        `El desglose de stock (${disp + uso + danado + perdido + baja}) debe coincidir con el Stock Total (${total}).`
      );
      return;
    }

    setSavingItem(true);
    setItemModalError(null);
    setFeedback(null);

    try {
      const resolvedCategoria = editingItem
        ? itemCategoria
        : (CATEGORIA_CODIGO_TO_SLUG[itemCategoriaCodigo.toUpperCase()] ?? 'otro');

      const payload = editingItem
        ? {
            id: editingItem.id,
            codigo: codigoClean,
            nombre: nombreClean,
            categoria: resolvedCategoria,
            stock_total: total,
            stock_disponible: disp,
            stock_en_uso: uso,
            stock_danado: danado,
            stock_perdido: perdido,
            stock_baja: baja,
            estado_calidad: itemCalidad,
            ubicacion_base: itemUbicacion.trim() || 'Bodega Central',
            notas: itemNotas.trim(),
          }
        : {
            codigo: generatedCodigoPreview,
            centro_costo_codigo: itemCentroCostoCodigo.trim().toUpperCase(),
            categoria_codigo: itemCategoriaCodigo.trim().toUpperCase(),
            nombre: nombreClean,
            categoria: resolvedCategoria,
            stock_total: total,
            stock_disponible: disp,
            stock_en_uso: uso,
            stock_danado: danado,
            stock_perdido: perdido,
            stock_baja: baja,
            estado_calidad: itemCalidad,
            ubicacion_base: itemUbicacion.trim() || 'Bodega Central',
            notas: itemNotas.trim(),
          };

      const res = await fetch('/api/inventario', {
        method: editingItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar el insumo');
      }

      setItemModalOpen(false);
      setFeedback({
        type: 'success',
        message: editingItem
          ? `Insumo "${nombreClean}" actualizado correctamente`
          : `Insumo "${nombreClean}" creado correctamente`,
      });
      await cargarInventario();
    } catch (err) {
      setItemModalError(err instanceof Error ? err.message : 'Error al guardar insumo');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!canEdit || !editingItem) return;
    setDeletingItem(true);
    setItemModalError(null);
    try {
      const res = await fetch(`/api/inventario?id=${editingItem.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar el insumo');
      }
      setItemModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Insumo "${editingItem.nombre}" eliminado del catálogo`,
      });
      await cargarInventario();
    } catch (err) {
      setItemModalError(err instanceof Error ? err.message : 'Error al eliminar insumo');
    } finally {
      setDeletingItem(false);
    }
  };

  const openMovementModal = (opts?: {
    itemId?: number;
    tipo?: TipoMovimientoInventario;
    origenMov?: InventarioMovimiento;
  }) => {
    if (!canEdit) return;
    const defaultItemId = opts?.itemId ?? opts?.origenMov?.item_id ?? items[0]?.id ?? '';
    const tipo = opts?.tipo ?? (opts?.origenMov ? 'devolucion' : 'entrega_prestamo');
    const origen = opts?.origenMov ?? null;

    setMovItemId(defaultItemId);
    setMovTipo(tipo);
    setMovCantidad(origen ? String(origen.cantidad) : '1');
    setMovOrigenId(origen ? origen.id : null);

    const defaultEspacio =
      origen?.espacio_destino ||
      (tipo === 'ingreso_nuevo' ? 'Bodega Central' : espacioOptions[0] ?? 'Sala de Máquinas');

    if (espacioOptions.includes(defaultEspacio)) {
      setMovEspacioSelect(defaultEspacio);
      setMovEspacioCustom('');
    } else {
      setMovEspacioSelect('__otro__');
      setMovEspacioCustom(defaultEspacio);
    }

    if (origen?.responsable_nombre) {
      const matched = activeResponsables.find(
        (r) => r.nombre.trim().toLowerCase() === origen.responsable_nombre.trim().toLowerCase()
      );
      if (matched) {
        setMovRespSelect(String(matched.id));
        setMovRespNombre(matched.nombre);
        setMovRespCargo(
          origen.responsable_cargo || RESPONSABLE_TIPO_CARGO[matched.tipo] || ''
        );
      } else {
        setMovRespSelect('__custom__');
        setMovRespNombre(origen.responsable_nombre);
        setMovRespCargo(origen.responsable_cargo ?? '');
      }
    } else if (activeResponsables.length > 0) {
      const first = activeResponsables[0];
      setMovRespSelect(String(first.id));
      setMovRespNombre(first.nombre);
      setMovRespCargo(RESPONSABLE_TIPO_CARGO[first.tipo] ?? '');
    } else {
      setMovRespSelect('__custom__');
      setMovRespNombre('');
      setMovRespCargo('');
    }

    setMovAutorizadoPor(user.nombre || user.usuario);
    setMovMotivo(
      origen
        ? `Devolución correspondiente a ${formatFolioActa(origen.id)}`
        : ''
    );
    setMovAutoPdf(false);
    setMovModalError(null);
    setMovModalOpen(true);
  };

  const handleSelectResponsable = (val: string) => {
    setMovRespSelect(val);
    if (val === '__custom__') {
      setMovRespNombre('');
      setMovRespCargo('');
      return;
    }
    const found = activeResponsables.find((r) => String(r.id) === val);
    if (found) {
      setMovRespNombre(found.nombre);
      setMovRespCargo(RESPONSABLE_TIPO_CARGO[found.tipo] ?? '');
    }
  };

  const handlePrintActa = async (mov: InventarioMovimiento) => {
    setPrintingId(mov.id);
    setFeedback(null);
    try {
      const item = itemById.get(mov.item_id);
      const resp = responsableByNombre.get((mov.responsable_nombre ?? '').trim().toLowerCase());
      await generarActaInventarioPDF({
        ...mov,
        item_codigo: item?.codigo,
        responsable_rut: resp?.rut || undefined,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'No se pudo generar el Acta PDF del movimiento',
      });
    } finally {
      setPrintingId(null);
    }
  };

  const handleSaveMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    if (!movItemId) {
      setMovModalError('Selecciona un insumo');
      return;
    }
    const cantidadNum = Math.trunc(Number(movCantidad));
    if (!Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      setMovModalError('La cantidad debe ser un número entero mayor a 0');
      return;
    }

    const espacioFinal =
      movEspacioSelect === '__otro__' ? movEspacioCustom.trim() : movEspacioSelect.trim();
    if (!espacioFinal) {
      setMovModalError('Selecciona o ingresa el espacio / destino');
      return;
    }

    const respNombreFinal = movRespNombre.trim();
    if (!respNombreFinal) {
      setMovModalError('Indica el responsable o receptor del movimiento');
      return;
    }

    const autorizadoFinal = movAutorizadoPor.trim() || user.nombre || user.usuario;

    setSavingMov(true);
    setMovModalError(null);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        accion: 'movimiento',
        item_id: Number(movItemId),
        tipo: movTipo,
        cantidad: cantidadNum,
        espacio_destino: espacioFinal,
        responsable_nombre: respNombreFinal,
        responsable_cargo: movRespCargo.trim(),
        autorizado_por: autorizadoFinal,
        motivo: movMotivo.trim(),
      };
      if (movOrigenId) {
        payload.movimiento_origen_id = movOrigenId;
      }

      const res = await fetch('/api/inventario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar el movimiento');
      }

      const createdMov = data.movimiento as InventarioMovimiento | undefined;
      setMovModalOpen(false);
      setFeedback({
        type: 'success',
        message: createdMov
          ? `Movimiento ${formatFolioActa(createdMov.id)} registrado correctamente`
          : 'Movimiento de inventario registrado correctamente',
      });

      await cargarInventario();

      if (movAutoPdf && createdMov) {
        await handlePrintActa(createdMov);
      }
    } catch (err) {
      setMovModalError(err instanceof Error ? err.message : 'Error al registrar movimiento');
    } finally {
      setSavingMov(false);
    }
  };

  const openConfigModal = () => {
    if (!canEdit) return;
    setConfigModalError(null);
    setConfigModalSuccess(null);
    setEditingConfigKey(null);
    setEditingConfigNombre('');
    setNewConfigCodigo('');
    setNewConfigNombre('');
    setConfigModalOpen(true);
  };

  const openConfigModalForTab = (tab: 'centros' | 'categorias') => {
    setConfigTab(tab);
    openConfigModal();
  };

  const handleCreateConfigItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const tipo = configTab === 'centros' ? 'centro_costo' : 'categoria';
    const codigo = newConfigCodigo.trim().toUpperCase();
    const nombre = newConfigNombre.trim();

    if (!/^[A-Z0-9]{2,6}$/.test(codigo)) {
      setConfigModalError('El código debe tener entre 2 y 6 caracteres alfanuméricos.');
      return;
    }
    if (nombre.length < 2 || nombre.length > 80) {
      setConfigModalError('El nombre debe tener entre 2 y 80 caracteres.');
      return;
    }

    setCreatingConfig(true);
    setConfigModalError(null);
    setConfigModalSuccess(null);

    try {
      const res = await fetch('/api/inventario/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, codigo, nombre }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo crear el registro');
      }

      if (data.item) {
        const createdItem = data.item as InventarioConfigItem;
        if (tipo === 'centro_costo') {
          setCentrosCosto((prev) => [...prev, createdItem]);
          if (itemModalOpen) {
            setItemCentroCostoCodigo(createdItem.codigo);
          }
        } else {
          setCategoriasConfig((prev) => [...prev, createdItem]);
          if (itemModalOpen) {
            setItemCategoriaCodigo(createdItem.codigo);
            setItemCategoria(CATEGORIA_CODIGO_TO_SLUG[createdItem.codigo.toUpperCase()] ?? 'otro');
          }
        }
      }
      await fetchInventarioConfig();
      setNewConfigCodigo('');
      setNewConfigNombre('');
      setConfigModalSuccess(
        tipo === 'centro_costo'
          ? `Centro de costo [${codigo}] "${nombre}" creado`
          : `Categoría [${codigo}] "${nombre}" creada`
      );
    } catch (err) {
      setConfigModalError(err instanceof Error ? err.message : 'Error al guardar configuración');
    } finally {
      setCreatingConfig(false);
    }
  };

  const handleSaveConfigEdit = async (
    tipo: 'centro_costo' | 'categoria',
    item: InventarioConfigItem
  ) => {
    if (!canEdit) return;
    const nombre = editingConfigNombre.trim();
    if (nombre.length < 2 || nombre.length > 80) {
      setConfigModalError('El nombre debe tener entre 2 y 80 caracteres.');
      return;
    }
    if (nombre === item.nombre) {
      setEditingConfigKey(null);
      return;
    }

    const key = `${tipo}:${item.id}`;
    setSavingConfigKey(key);
    setConfigModalError(null);
    setConfigModalSuccess(null);

    try {
      const res = await fetch('/api/inventario/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, id: item.id, nombre }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el nombre');
      }

      const updatedItem = (data.item as InventarioConfigItem | undefined) ?? {
        ...item,
        nombre,
      };

      if (tipo === 'centro_costo') {
        setCentrosCosto((prev) => prev.map((c) => (c.id === item.id ? updatedItem : c)));
      } else {
        setCategoriasConfig((prev) => prev.map((c) => (c.id === item.id ? updatedItem : c)));
      }
      setEditingConfigKey(null);
      setEditingConfigNombre('');
      setConfigModalSuccess(`Nombre actualizado a "${nombre}"`);
    } catch (err) {
      setConfigModalError(err instanceof Error ? err.message : 'Error al actualizar nombre');
    } finally {
      setSavingConfigKey(null);
    }
  };

  const selectedMovItem = movItemId ? itemById.get(Number(movItemId)) ?? null : null;

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* KPIs Superiores */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Unidades
            </span>
            <svg className="w-4 h-4 text-zinc-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {resumen.total_unidades}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {items.length} ítem(s)
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Disponibles
            </span>
            <svg className="w-4 h-4 text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums">
            {resumen.disponibles}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            En bodega listos
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              En Uso (Salas)
            </span>
            <svg className="w-4 h-4 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 tracking-tight tabular-nums">
            {resumen.en_uso}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {resumen.prestamos_activos} préstamo(s)
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Dañados / Pinchados
            </span>
            <svg className="w-4 h-4 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 tracking-tight tabular-nums">
            {resumen.danados}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Requieren revisión
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Perdidos
            </span>
            <svg className="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-red-600 dark:text-red-400 tracking-tight tabular-nums">
            {resumen.perdidos}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Extravíos reportados
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Dados de Baja
            </span>
            <svg className="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          </div>
          <div className="text-2xl font-semibold text-red-600 dark:text-red-400 tracking-tight tabular-nums">
            {resumen.bajas}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Retiro definitivo
          </div>
        </div>
      </div>

      {/* Main Card */}
      {activeTab === 'ticketera' ? (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs">
          <TicketeraPanel
            areaInicial="inventario"
            canManage={canEdit}
            inventarioItems={items.map((i) => ({
              id: i.id,
              nombre: i.nombre,
              stock_disponible: i.stock_disponible,
            }))}
            espacios={espacios}
            onTicketUpdated={() => cargarInventario()}
          />
        </div>
      ) : (
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {activeTab === 'stock'
              ? `Catálogo y Stock (${items.length})`
              : activeTab === 'prestamos'
                ? `En Préstamo / Ubicación (${resumen.prestamos_activos} activos)`
                : `Trazabilidad (${movimientos.length})`}
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openConfigModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span>Centros y Categorías</span>
              </button>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => openMovementModal()}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="17 1 21 5 17 9" />
                    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                    <polyline points="7 23 3 19 7 15" />
                    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                  </svg>
                  <span>+ Movimiento</span>
                </button>
              )}
              <button
                type="button"
                onClick={openNewItemModal}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-medium transition cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>+ Nuevo Insumo</span>
              </button>
            </div>
          )}
        </div>

        {/* Tab 1: Stock e Insumos */}
        {activeTab === 'stock' && (
          <>
            <div className="px-5 py-3 bg-zinc-50/70 dark:bg-zinc-950/40 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Buscar por código, nombre o sala..."
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-56 sm:w-64"
                />

                <select
                  aria-label="Filtrar por centro de costo"
                  value={centroCostoFilter}
                  onChange={(e) => setCentroCostoFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="todos">Todos los centros de costo</option>
                  {centrosCosto.map((cc) => (
                    <option key={cc.codigo} value={cc.codigo}>
                      {cc.codigo} — {cc.nombre}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por categoría"
                  value={categoriaFilter}
                  onChange={(e) =>
                    setCategoriaFilter(e.target.value as 'todos' | CategoriaInsumo)
                  }
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="todos">Todas las categorías</option>
                  {CATEGORIA_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {categoriaLabelMap[c.value] ?? c.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por calidad"
                  value={calidadFilter}
                  onChange={(e) =>
                    setCalidadFilter(e.target.value as 'todos' | CalidadInsumo)
                  }
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="todos">Todas las calidades</option>
                  {CALIDAD_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      Calidad: {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Mostrando {filteredItems.length} de {items.length} insumo(s)
              </span>
            </div>

            <div className="p-5">
              {loading ? (
                <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Cargando inventario e insumos...
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No se encontraron insumos para los filtros seleccionados.
                </div>
              ) : (
                <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            Código
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            Insumo
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            Centro / Categoría
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                            Disponibles
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                            Préstamo / Total
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            Estado / Calidad
                          </th>
                          <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                        {filteredItems.map((item) => {
                          const calidad = CALIDAD_META[item.estado_calidad] ?? CALIDAD_META.bueno;
                          const incidencias = item.stock_danado + item.stock_perdido + item.stock_baja;
                          return (
                            <tr
                              key={item.id}
                              className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                            >
                              <td className="px-4 py-3 whitespace-nowrap align-middle">
                                {item.codigo ? (
                                  <span className="font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">
                                    {item.codigo}
                                  </span>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                                )}
                              </td>

                              <td className="px-4 py-3 align-middle min-w-[180px]">
                                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                  {item.nombre}
                                </div>
                              </td>

                              <td className="px-4 py-3 align-middle">
                                <div className="flex flex-col items-start gap-1">
                                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                    {item.ubicacion_base || 'Bodega Central'}
                                  </span>
                                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">
                                    {categoriaLabelMap[item.categoria] ?? item.categoria}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                                <span className="inline-flex items-center justify-end px-2.5 py-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                                  {item.stock_disponible}
                                </span>
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                                <div className="inline-flex items-center justify-end gap-1.5 tabular-nums text-xs">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 font-semibold text-amber-700 dark:text-amber-300">
                                    {item.stock_en_uso}
                                  </span>
                                  <span className="text-zinc-400 dark:text-zinc-500">/</span>
                                  <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                                    {item.stock_total}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-3 align-middle">
                                <div className="flex flex-col items-start gap-1">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${calidad.badgeClass}`}>
                                    {calidad.label}
                                  </span>
                                  {incidencias > 0 && (
                                    <div className="flex flex-wrap gap-1 text-[11px] tabular-nums">
                                      {item.stock_danado > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                          {item.stock_danado} dañado(s)
                                        </span>
                                      )}
                                      {item.stock_perdido > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60">
                                          {item.stock_perdido} perdido(s)
                                        </span>
                                      )}
                                      {item.stock_baja > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                                          {item.stock_baja} baja(s)
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                                {canEdit ? (
                                  <div className="inline-flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openMovementModal({ itemId: item.id, tipo: 'entrega_prestamo' })}
                                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
                                    >
                                      + Prestar / Mov.
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditItemModal(item)}
                                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer"
                                    >
                                      Editar
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab 2: Movimientos y Préstamos */}
        {/* TAB: PRESTAMOS ACTIVOS / UBICACION */}
        {activeTab === 'prestamos' && (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Insumos en Préstamo y Ubicación Actual
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Visualiza rápidamente qué insumos están fuera de bodega, en qué sala o con qué responsable se encuentran.
              </p>
            </div>

            {movimientos.filter((m) => m.tipo === 'entrega_prestamo' && m.estado_prestamo === 'activo').length === 0 &&
            items.filter((i) => i.stock_en_uso > 0).length === 0 ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No hay insumos en préstamo activo en este momento.
              </div>
            ) : (
              <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Insumo
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Ubicación / Sala
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Responsable / Solicitante
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                          Cantidad
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Fecha / Estado
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {movimientos
                        .filter((m) => m.tipo === 'entrega_prestamo' && m.estado_prestamo === 'activo')
                        .map((mov) => {
                          const itemRef = itemById.get(mov.item_id);
                          const estadoMeta =
                            ESTADO_PRESTAMO_META[mov.estado_prestamo] ?? ESTADO_PRESTAMO_META.activo;
                          return (
                            <tr
                              key={mov.id}
                              className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                            >
                              <td className="px-4 py-3 align-middle min-w-[180px]">
                                <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                                  {mov.item_nombre}
                                </div>
                                {itemRef?.codigo && (
                                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                    {itemRef.codigo}
                                  </div>
                                )}
                                {mov.motivo && (
                                  <div className="text-xs text-zinc-500 dark:text-zinc-400 italic mt-0.5">
                                    {mov.motivo}
                                  </div>
                                )}
                              </td>

                              <td className="px-4 py-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 align-middle">
                                {mov.espacio_destino || 'Sin espacio especificado'}
                              </td>

                              <td className="px-4 py-3 align-middle">
                                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                  {mov.responsable_nombre || '—'}
                                </div>
                                {mov.responsable_cargo && (
                                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {mov.responsable_cargo}
                                  </div>
                                )}
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                                <span className="inline-flex items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2.5 py-0.5 text-sm font-bold tabular-nums text-amber-800 dark:text-amber-300">
                                  {mov.cantidad}×
                                </span>
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap align-middle">
                                <div className="flex flex-col items-start gap-1">
                                  <span className="text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                                    {mov.fecha || '—'}
                                  </span>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${estadoMeta.badgeClass}`}>
                                    {estadoMeta.label}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap align-middle">
                                {canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      openMovementModal({
                                        itemId: mov.item_id,
                                        tipo: 'devolucion',
                                        origenMov: mov,
                                      });
                                    }}
                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition cursor-pointer"
                                  >
                                    Devolver
                                  </button>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'movimientos' && (
          <>
            <div className="px-5 py-3 bg-zinc-50/70 dark:bg-zinc-950/40 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={movSearch}
                  onChange={(e) => setMovSearch(e.target.value)}
                  placeholder="Buscar por folio, insumo, responsable..."
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-56 sm:w-64"
                />

                <select
                  aria-label="Filtrar por tipo de movimiento"
                  value={movTipoFilter}
                  onChange={(e) =>
                    setMovTipoFilter(e.target.value as 'todos' | TipoMovimientoInventario)
                  }
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="todos">Todos los tipos</option>
                  {TIPO_MOVIMIENTO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por estado de préstamo"
                  value={movEstadoFilter}
                  onChange={(e) =>
                    setMovEstadoFilter(e.target.value as 'todos' | EstadoPrestamoInventario)
                  }
                  className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="activo">En préstamo</option>
                  <option value="devuelto">Devuelto</option>
                  <option value="cerrado">Registrado / Cerrado</option>
                </select>
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {filteredMovimientos.length} de {movimientos.length} movimiento(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
                  Cargando historial de movimientos...
                </div>
              ) : filteredMovimientos.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay movimientos registrados para los filtros seleccionados.
                </div>
              ) : (
                <table className="w-full min-w-[1040px]">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Folio / Fecha
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Tipo
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Insumo
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Cant.
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Sala / Destino
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Responsable
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Autorizado por
                      </th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Estado
                      </th>
                      <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {filteredMovimientos.map((mov) => {
                      const tipoMeta =
                        TIPO_MOVIMIENTO_META[mov.tipo] ?? TIPO_MOVIMIENTO_META.entrega_prestamo;
                      const estadoMeta =
                        ESTADO_PRESTAMO_META[mov.estado_prestamo] ?? ESTADO_PRESTAMO_META.cerrado;
                      const itemRef = itemById.get(mov.item_id);
                      const isPrestamoActivo =
                        mov.tipo === 'entrega_prestamo' && mov.estado_prestamo === 'activo';

                      return (
                        <tr
                          key={mov.id}
                          className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 align-top"
                        >
                          <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                            <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatFolioActa(mov.id)}
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {formatFechaHora(mov.fecha || mov.created_at)}
                            </div>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border ${tipoMeta.badgeClass}`}
                            >
                              {tipoMeta.label}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {mov.item_nombre}
                            </div>
                            {itemRef?.codigo && (
                              <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {itemRef.codigo}
                              </div>
                            )}
                            {mov.motivo && (
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 max-w-[220px]">
                                {mov.motivo}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right whitespace-nowrap font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {mov.cantidad}
                          </td>

                          <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                            {mov.espacio_destino || '—'}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {mov.responsable_nombre || '—'}
                            </div>
                            {mov.responsable_cargo && (
                              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                {mov.responsable_cargo}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                            {mov.autorizado_por || '—'}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border ${estadoMeta.badgeClass}`}
                            >
                              {estadoMeta.label}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {canEdit && isPrestamoActivo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openMovementModal({
                                      tipo: 'devolucion',
                                      origenMov: mov,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
                                >
                                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="9 14 4 9 9 4" />
                                    <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
                                  </svg>
                                  <span>Registrar Devolución</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={printingId === mov.id}
                                onClick={() => void handlePrintActa(mov)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
                                title="Generar y descargar Acta Oficial A4 en PDF"
                              >
                                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="6 9 6 2 18 2 18 9" />
                                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                                  <rect x="6" y="14" width="12" height="8" />
                                </svg>
                                <span>
                                  {printingId === mov.id ? 'Generando...' : 'Imprimir Acta PDF'}
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
      )}

      {/* Modal: Nuevo / Editar Insumo */}
      {itemModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Editar Insumo' : 'Nuevo Insumo'}
        >
          <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {editingItem ? 'Editar Insumo de Inventario' : 'Nuevo Insumo Deportivo'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Registra especificaciones, calidad y desglose inicial de unidades.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Cerrar modal"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-4 overflow-y-auto">
              {itemModalError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs">
                  {itemModalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    {editingItem ? 'Código' : 'Código (Auto)'}
                  </label>
                  {editingItem ? (
                    <input
                      type="text"
                      value={itemCodigo}
                      onChange={(e) => setItemCodigo(e.target.value)}
                      placeholder="Ej: INV-BOD-BAL-001"
                      maxLength={40}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  ) : (
                    <div
                      title="Código correlativo generado automáticamente según Centro de Costo y Categoría"
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-zinc-100 dark:bg-zinc-950 text-emerald-700 dark:text-emerald-400 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{generatedCodigoPreview}</span>
                      <span className="text-[10px] font-sans font-normal text-zinc-500 dark:text-zinc-400 shrink-0">
                        Preview
                      </span>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Nombre del Insumo *
                  </label>
                  <input
                    type="text"
                    required
                    value={itemNombre}
                    onChange={(e) => setItemNombre(e.target.value)}
                    placeholder="Ej: Balón Vóleibol Mikasa V200W"
                    maxLength={150}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              {!editingItem && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Centro de Costo *
                      </label>
                      <button
                        type="button"
                        onClick={() => openConfigModalForTab('centros')}
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        + Crear centro
                      </button>
                    </div>
                    <select
                      value={itemCentroCostoCodigo}
                      onChange={(e) => setItemCentroCostoCodigo(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                    >
                      {activeCentrosCosto.map((cc) => (
                        <option key={cc.id} value={cc.codigo}>
                          {cc.codigo} — {cc.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Categoría *
                      </label>
                      <button
                        type="button"
                        onClick={() => openConfigModalForTab('categorias')}
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        + Crear categoría
                      </button>
                    </div>
                    <select
                      value={itemCategoriaCodigo}
                      onChange={(e) => {
                        const code = e.target.value;
                        setItemCategoriaCodigo(code);
                        setItemCategoria(CATEGORIA_CODIGO_TO_SLUG[code.toUpperCase()] ?? 'otro');
                      }}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                    >
                      {activeCategoriasConfig.map((cat) => (
                        <option key={cat.id} value={cat.codigo}>
                          {cat.codigo} — {cat.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className={`grid grid-cols-1 ${editingItem ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                {editingItem && (
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                      Categoría
                    </label>
                    <select
                      value={itemCategoria}
                      onChange={(e) => setItemCategoria(e.target.value as CategoriaInsumo)}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                    >
                      {CATEGORIA_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {categoriaLabelMap[opt.value] ?? opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Estado / Calidad
                  </label>
                  <select
                    value={itemCalidad}
                    onChange={(e) => setItemCalidad(e.target.value as CalidadInsumo)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                  >
                    {CALIDAD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Ubicación Base
                  </label>
                  <input
                    type="text"
                    list="inventario-ubicaciones"
                    value={itemUbicacion}
                    onChange={(e) => setItemUbicacion(e.target.value)}
                    placeholder="Bodega Central"
                    maxLength={150}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                  <datalist id="inventario-ubicaciones">
                    {espacioOptions.map((esp) => (
                      <option key={esp} value={esp} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                    Desglose de Stock (Unidades)
                  </span>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      stockBreakdownSum === parseNonNegInt(itemStockTotal)
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    Suma desglose: {stockBreakdownSum} / Total: {parseNonNegInt(itemStockTotal)}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                      Stock Total
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockTotal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItemStockTotal(val);
                        if (!editingItem) {
                          setItemStockDisp(val);
                          setItemStockUso('0');
                          setItemStockDanado('0');
                          setItemStockPerdido('0');
                          setItemStockBaja('0');
                        }
                      }}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                      Disponibles
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockDisp}
                      onChange={(e) => setItemStockDisp(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
                      En Uso (Salas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockUso}
                      onChange={(e) => setItemStockUso(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
                      Dañados
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockDanado}
                      onChange={(e) => setItemStockDanado(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-red-600 dark:text-red-400 mb-1">
                      Perdidos
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockPerdido}
                      onChange={(e) => setItemStockPerdido(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-red-600 dark:text-red-400 mb-1">
                      Dados de Baja
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemStockBaja}
                      onChange={(e) => setItemStockBaja(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Notas / Observaciones
                </label>
                <textarea
                  rows={2}
                  value={itemNotas}
                  onChange={(e) => setItemNotas(e.target.value)}
                  placeholder="Marca, talla, observaciones de estado..."
                  maxLength={500}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  {editingItem && !confirmDeleteItem && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(true)}
                      className="px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                    >
                      Eliminar insumo
                    </button>
                  )}
                  {editingItem && confirmDeleteItem && (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingItem}
                        onClick={() => void handleDeleteItem()}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition cursor-pointer disabled:opacity-50"
                      >
                        {deletingItem ? 'Eliminando...' : 'Confirmar eliminación'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(false)}
                        className="px-2 py-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setItemModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingItem}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                  >
                    {savingItem
                      ? 'Guardando...'
                      : editingItem
                      ? 'Guardar Cambios'
                      : 'Crear Insumo'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Movimiento / Devolución */}
      {movModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Movimiento de Inventario"
        >
          <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {movOrigenId
                    ? `Registrar Devolución (${formatFolioActa(movOrigenId)})`
                    : 'Registrar Movimiento de Inventario'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Actualiza el stock en tiempo real y genera trazabilidad con Acta PDF oficial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMovModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Cerrar modal"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveMovimiento} className="p-5 space-y-4 overflow-y-auto">
              {movModalError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs">
                  {movModalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Insumo *
                </label>
                <select
                  value={movItemId}
                  disabled={Boolean(movOrigenId)}
                  onChange={(e) => setMovItemId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-60 cursor-pointer"
                >
                  <option value="">Seleccionar insumo...</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.codigo ? `[${item.codigo}] ` : ''}
                      {item.nombre} (Disp: {item.stock_disponible} · En uso: {item.stock_en_uso})
                    </option>
                  ))}
                </select>
                {selectedMovItem && (
                  <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span>Disponibles: {selectedMovItem.stock_disponible}</span>
                    <span>·</span>
                    <span>En uso: {selectedMovItem.stock_en_uso}</span>
                    <span>·</span>
                    <span>Dañados: {selectedMovItem.stock_danado}</span>
                    <span>·</span>
                    <span>Total: {selectedMovItem.stock_total}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Tipo de Movimiento *
                  </label>
                  <select
                    value={movTipo}
                    disabled={Boolean(movOrigenId)}
                    onChange={(e) => setMovTipo(e.target.value as TipoMovimientoInventario)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-60 cursor-pointer"
                  >
                    {TIPO_MOVIMIENTO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Cantidad *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={movCantidad}
                    onChange={(e) => setMovCantidad(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Espacio / Sala Destino *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={movEspacioSelect}
                    onChange={(e) => setMovEspacioSelect(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                  >
                    {espacioOptions.map((esp) => (
                      <option key={esp} value={esp}>
                        {esp}
                      </option>
                    ))}
                    <option value="__otro__">Otro espacio / destino...</option>
                  </select>

                  {movEspacioSelect === '__otro__' && (
                    <input
                      type="text"
                      value={movEspacioCustom}
                      onChange={(e) => setMovEspacioCustom(e.target.value)}
                      placeholder="Nombre de la sala o destino"
                      maxLength={150}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Responsable / Receptor *
                  </label>
                  <select
                    value={movRespSelect}
                    onChange={(e) => handleSelectResponsable(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                  >
                    {activeResponsables.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.nombre} ({RESPONSABLE_TIPO_CARGO[r.tipo] ?? r.tipo})
                      </option>
                    ))}
                    <option value="__custom__">Ingresar nombre manualmente...</option>
                  </select>

                  {movRespSelect === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={movRespNombre}
                      onChange={(e) => setMovRespNombre(e.target.value)}
                      placeholder="Nombre completo del responsable"
                      maxLength={150}
                      className="mt-2 w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Cargo
                  </label>
                  <input
                    type="text"
                    value={movRespCargo}
                    onChange={(e) => setMovRespCargo(e.target.value)}
                    placeholder="Ej: Encargado de Mantención, Profesor..."
                    maxLength={120}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Autorizado por
                </label>
                <input
                  type="text"
                  value={movAutorizadoPor}
                  onChange={(e) => setMovAutorizadoPor(e.target.value)}
                  placeholder="Nombre de quien autoriza o entrega"
                  maxLength={150}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Motivo / Observaciones
                </label>
                <textarea
                  rows={2}
                  value={movMotivo}
                  onChange={(e) => setMovMotivo(e.target.value)}
                  placeholder="Detalle del préstamo, taller, daño detectado o motivo de baja..."
                  maxLength={500}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={movAutoPdf}
                  onChange={(e) => setMovAutoPdf(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Generar y descargar Acta PDF automáticamente al registrar</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setMovModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMov}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                >
                  {savingMov
                    ? 'Registrando...'
                    : movOrigenId
                    ? 'Confirmar Devolución'
                    : 'Registrar Movimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Centros de Costo y Categorías */}
      {configModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Centros de Costo y Categorías"
        >
          <div className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  Centros de Costo y Categorías
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Administra códigos y edita nombres para la codificación INV-CC-CAT-NNN.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Cerrar modal"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="px-5 pt-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfigTab('centros');
                  setEditingConfigKey(null);
                  setConfigModalError(null);
                  setConfigModalSuccess(null);
                }}
                className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer ${
                  configTab === 'centros'
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Centros de Costo ({centrosCosto.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfigTab('categorias');
                  setEditingConfigKey(null);
                  setConfigModalError(null);
                  setConfigModalSuccess(null);
                }}
                className={`px-3 py-2 text-xs font-medium border-b-2 transition cursor-pointer ${
                  configTab === 'categorias'
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                Categorías ({categoriasConfig.length})
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {configModalError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs">
                  {configModalError}
                </div>
              )}
              {configModalSuccess && (
                <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 text-xs">
                  {configModalSuccess}
                </div>
              )}

              <form
                onSubmit={handleCreateConfigItem}
                className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  {configTab === 'centros' ? 'Nuevo Centro de Costo' : 'Nueva Categoría'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                      Código *
                    </label>
                    <input
                      type="text"
                      required
                      value={newConfigCodigo}
                      onChange={(e) =>
                        setNewConfigCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder={configTab === 'centros' ? 'Ej: PIS' : 'Ej: HID'}
                      maxLength={6}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono uppercase bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                      Nombre *
                    </label>
                    <input
                      type="text"
                      required
                      value={newConfigNombre}
                      onChange={(e) => setNewConfigNombre(e.target.value)}
                      placeholder={
                        configTab === 'centros' ? 'Ej: Piscina Temperada' : 'Ej: Hidratación'
                      }
                      maxLength={80}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={creatingConfig}
                      className="w-full px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                    >
                      {creatingConfig ? 'Creando...' : '+ Agregar'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                {(configTab === 'centros' ? centrosCosto : categoriasConfig).map((row) => {
                  const tipo = configTab === 'centros' ? 'centro_costo' : 'categoria';
                  const rowKey = `${tipo}:${row.id}`;
                  const isEditing = editingConfigKey === rowKey;
                  const isSaving = savingConfigKey === rowKey;

                  return (
                    <div
                      key={rowKey}
                      className="px-3.5 py-2.5 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 shrink-0">
                          {row.codigo}
                        </span>
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingConfigNombre}
                            onChange={(e) => setEditingConfigNombre(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveConfigEdit(tipo, row);
                              } else if (e.key === 'Escape') {
                                setEditingConfigKey(null);
                                setEditingConfigNombre('');
                              }
                            }}
                            maxLength={80}
                            className="w-full px-2.5 py-1 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                          />
                        ) : (
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {row.nombre}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveConfigEdit(tipo, row)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                            >
                              {isSaving ? 'Guardando...' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                setEditingConfigKey(null);
                                setEditingConfigNombre('');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs transition cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfigModalError(null);
                              setConfigModalSuccess(null);
                              setEditingConfigKey(rowKey);
                              setEditingConfigNombre(row.nombre);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer"
                          >
                            Editar nombre
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
