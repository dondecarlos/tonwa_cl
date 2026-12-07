// Validador RUT chileno con dígito verificador

export function validarRut(rut: string): { valido: boolean; mensaje: string; rutLimpio?: string } {
  // Limpiar RUT (remover puntos y espacios)
  const rutLimpio = rut.replace(/\./g, '').replace(/\s/g, '').toUpperCase();

  // Validar formato XX.XXX.XXX-X o XXXXXXXX-X
  if (!/^\d{7,8}-[\dK]$/.test(rutLimpio)) {
    return { valido: false, mensaje: 'Formato RUT inválido. Usar: 12345678-9 o 1234567-K' };
  }

  const [numerosStr, dv] = rutLimpio.split('-');
  const numeros = parseInt(numerosStr, 10);

  // Calcular dígito verificador
  let suma = 0;
  let multiplicador = 2;

  for (let i = numerosStr.length - 1; i >= 0; i--) {
    suma += parseInt(numerosStr[i], 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);

  if (dv !== dvEsperado) {
    return {
      valido: false,
      mensaje: `Dígito verificador incorrecto. Debería ser: ${dvEsperado}`,
    };
  }

  return { valido: true, mensaje: 'RUT válido', rutLimpio };
}

export function formatearRut(rut: string): string {
  const rutLimpio = rut.replace(/\./g, '').replace(/\s/g, '').toUpperCase();
  const [numeros, dv] = rutLimpio.split('-');

  if (!numeros || !dv) return rutLimpio;

  // Formato: XX.XXX.XXX-X
  const partes = numeros.padStart(8, '0');
  return `${partes.slice(0, 2)}.${partes.slice(2, 5)}.${partes.slice(5)}-${dv}`;
}
