// Validador y formateador de RUT chileno (módulo 11, secuencia 2-7)

export function limpiarRut(rut: string): string {
  return rut.replace(/\./g, '').replace(/\s/g, '').toUpperCase().trim();
}

export function validarRut(rut: string): { valido: boolean; mensaje: string; rutLimpio?: string } {
  const rutLimpio = limpiarRut(rut);

  // Validar formato XXXXXXX-X o XXXXXXXX-X
  if (!/^\d{7,8}-[\dK]$/.test(rutLimpio)) {
    return { valido: false, mensaje: 'Formato RUT inválido. Usar: 12345678-9 o 1234567-K' };
  }

  const [numerosStr, dv] = rutLimpio.split('-');

  // Calcular dígito verificador con módulo 11 (secuencia 2-7)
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
  const rutLimpio = limpiarRut(rut);
  const [numeros, dv] = rutLimpio.split('-');

  if (!numeros || !dv) return rutLimpio;

  const conPuntos = numeros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${conPuntos}-${dv}`;
}
