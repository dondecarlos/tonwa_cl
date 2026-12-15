'use client';

export default function GuiaUsoPanel() {
  const secciones = [
    {
      titulo: 'Control de Asistencia y Cupos',
      badge: 'Operación Diaria',
      pasos: [
        'Selecciona el Espacio activo en la barra superior (Sala de Máquinas, Cancha Multipropósito, Sala de Esgrima, etc.).',
        'Si el espacio es multipropósito, elige la Actividad o Disciplina en curso (Baile, Básquetbol, Vóleibol, Ajedrez).',
        'Usa Ingreso Rápido (F2) digitando el RUT del alumno para registrar entrada en segundos.',
      ],
    },
    {
      titulo: 'Espacios Multipropósito y Reservas',
      badge: 'Salas y Canchas',
      pasos: [
        'En Mantenedor de Espacios define el Nivel/Piso, si es Multipropósito, sus Actividades permitidas y si aplica horario de Colación (ej. 13:00–14:00).',
        'Si una sala entra en mantención o queda fuera de servicio, cambia su Estado Operativo para que quede registrado y visible.',
        'Al reservar una sala en Reservar Espacio, puedes agregar insumos del inventario o ítems libres (parlante, alargador) que enviarán un ticket automático a Inventario.',
      ],
    },
    {
      titulo: 'Inventario, Préstamos y Trazabilidad',
      badge: 'Bodega',
      pasos: [
        'Catálogo y Stock muestra cada producto en tarjeta limpia con Disponibles, En Préstamo y Total.',
        'En Préstamo / Ubicación lista únicamente lo que está fuera de bodega, en qué sala/con quién está y permite devolverlo en 1 clic.',
        'Trazabilidad guarda el historial completo de ingresos, préstamos, devoluciones, daños y bajas con Acta PDF descargable.',
      ],
    },
    {
      titulo: 'Módulo Ticketera y Flujo de Seguimiento',
      badge: 'Coordinación',
      pasos: [
        'Usa la vista Lista para gestionar detalles o Tablero Kanban para ver el estado global por columnas (Pendientes, Observadas/Escaladas, Aprobadas, Finalizadas).',
        'Si un ticket llega al departamento equivocado, usa Derivar para traspasarlo a otra área (ej. General → Insumos o Mantenimiento) dejando registro en el timeline.',
        'Si un ticket es Observado (ej. falta especificar o solo hay 4 de 5 balones), el solicitante puede Editar y reenviar o Aceptar disponibilidad.',
        'Comunicados y Reuniones permite difundir avisos a todos los roles y publicarlos automáticamente en los calendarios de Personal, Inventario y Mantenimiento.',
      ],
    },
    {
      titulo: 'Dashboards y Calendarios',
      badge: 'Dirección',
      pasos: [
        'El bloque Dashboards y Monitoreo reúne Dashboard General, Actividad de Hoy, Monitoreo Diario, KPIs, Reportes y Bitácora.',
        'Cada área operativa cuenta con su propio calendario (Salas, Personal, Inventario y Mantenimiento) sincronizado solo con reservas y comunicados relevantes.',
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
          Guía de Uso del Sistema
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Referencia rápida para todos los equipos del complejo deportivo.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {secciones.map((sec) => (
          <div
            key={sec.titulo}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {sec.titulo}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {sec.badge}
              </span>
            </div>
            <ul className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300 list-disc pl-4">
              {sec.pasos.map((paso, idx) => (
                <li key={idx} className="leading-relaxed">
                  {paso}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
