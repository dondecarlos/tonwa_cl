import path from 'path';
import { fileURLToPath } from 'url';

// Ruta de la sesión que guarda auth.setup.ts; compartida por las pruebas que sólo necesitan sesión.
const here = path.dirname(fileURLToPath(import.meta.url));
export const STORAGE_STATE = path.resolve(here, '..', '.auth', 'admin.json');
