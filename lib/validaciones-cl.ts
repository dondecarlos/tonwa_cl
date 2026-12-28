// Utilidades reutilizables de validación y formato para Chile (RUT, teléfono personal, correo)

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function calcularDvRut(cuerpo: string): string {
  const limpio = cuerpo.replace(/\D/g, '');
  if (!limpio) return '';

  let suma = 0;
  let multiplicador = 2;

  for (let i = limpio.length - 1; i >= 0; i--) {
    suma += parseInt(limpio[i], 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function formatCuerpoConPuntos(cuerpo: string): string {
  return cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatearRutConDv(valor: string): string {
  const trimmed = valor.trim();
  if (!trimmed) return '';

  const sinPuntosNiEspacios = trimmed.replace(/[.\s]/g, '').toUpperCase();
  const conGuionMatch = /^(\d{7,8})-([\dK])$/.exec(sinPuntosNiEspacios);
  if (conGuionMatch) {
    const [, cuerpo, dv] = conGuionMatch;
    return `${formatCuerpoConPuntos(cuerpo)}-${dv}`;
  }

  const limpio = sinPuntosNiEspacios.replace(/[^0-9K]/g, '');

  // Solo cuerpo (7 u 8 dígitos, sin guión ni DV): calcula y agrega el DV automáticamente
  if (/^\d{7,8}$/.test(limpio)) {
    const dv = calcularDvRut(limpio);
    return `${formatCuerpoConPuntos(limpio)}-${dv}`;
  }

  // Ya trae DV sin guión (8 caracteres terminando en K, o 9 caracteres)
  if (/^\d{7}K$/.test(limpio) || /^\d{8}[\dK]$/.test(limpio)) {
    const cuerpo = limpio.slice(0, -1);
    const dv = limpio.slice(-1);
    return `${formatCuerpoConPuntos(cuerpo)}-${dv}`;
  }

  return trimmed;
}

export function validarRutChileno(valor: string): {
  valido: boolean;
  formateado: string;
  error?: string;
} {
  const trimmed = valor.trim();
  if (!trimmed) {
    return {
      valido: false,
      formateado: '',
      error: 'Ingresa un RUT chileno.',
    };
  }

  const formateado = formatearRutConDv(trimmed);
  const sinPuntos = formateado.replace(/\./g, '').toUpperCase();
  const match = /^(\d{7,8})-([\dK])$/.exec(sinPuntos);

  if (!match) {
    return {
      valido: false,
      formateado: trimmed,
      error: 'Formato de RUT inválido. Usa 12.345.678-9 o ingresa 7 a 8 dígitos.',
    };
  }

  const [, cuerpo, dv] = match;
  if (/^0+$/.test(cuerpo)) {
    return {
      valido: false,
      formateado,
      error: 'El RUT ingresado no es válido.',
    };
  }

  const dvEsperado = calcularDvRut(cuerpo);
  if (dv !== dvEsperado) {
    return {
      valido: false,
      formateado,
      error: `Dígito verificador incorrecto. Debería ser: ${dvEsperado}.`,
    };
  }

  return {
    valido: true,
    formateado,
  };
}

export function validarTelefonoChilenoPersonal(valor: string): {
  valido: boolean;
  normalizado: string;
  error?: string;
} {
  const trimmed = valor.trim();
  if (!trimmed) {
    return {
      valido: false,
      normalizado: '',
      error: 'Ingresa un teléfono personal chileno.',
    };
  }

  const limpio = trimmed.replace(/[\s\-()]/g, '');
  let sinPrefijo = limpio;

  if (sinPrefijo.startsWith('+56')) {
    sinPrefijo = sinPrefijo.slice(3);
  } else if (/^56\d{9,}$/.test(sinPrefijo)) {
    sinPrefijo = sinPrefijo.slice(2);
  }

  if (/^(600|700|800|900)\d*$/.test(sinPrefijo)) {
    return {
      valido: false,
      normalizado: trimmed,
      error: 'No se permiten números de empresas (600/800/700). Usa un teléfono personal chileno.',
    };
  }

  if (/^9\d{8}$/.test(sinPrefijo)) {
    return {
      valido: true,
      normalizado: `+56 9 ${sinPrefijo.slice(1, 5)} ${sinPrefijo.slice(5)}`,
    };
  }

  if (/^2\d{8}$/.test(sinPrefijo)) {
    return {
      valido: true,
      normalizado: `+56 2 ${sinPrefijo.slice(1, 5)} ${sinPrefijo.slice(5)}`,
    };
  }

  return {
    valido: false,
    normalizado: trimmed,
    error: 'Ingresa un teléfono personal chileno válido (ej. +56 9 1234 5678 o +56 2 2123 4567).',
  };
}

export function validarCorreoElectronico(valor: string): {
  valido: boolean;
  error?: string;
} {
  const limpio = valor.trim();
  if (!limpio) {
    return {
      valido: false,
      error: 'Ingresa un correo electrónico válido.',
    };
  }

  if (!EMAIL_REGEX.test(limpio)) {
    return {
      valido: false,
      error: 'El correo electrónico no tiene un formato válido (ej. nombre@dominio.cl).',
    };
  }

  return { valido: true };
}
