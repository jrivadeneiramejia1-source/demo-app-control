export function obtenerMarca(configTxt, forzada = process.env.MARCA_N8N) {
  if (forzada && forzada !== 'real' && forzada !== 'demo') {
    throw new Error('MARCA_N8N debe ser real o demo.');
  }

  const esReal = forzada
    ? forzada === 'real'
    : /^\s*window\.PERSONAS_PRUEBA\s*=\s*false\b/m.test(configTxt);

  return esReal
    ? { nombre: 'Control REAL', prefijoArchivo: 'control-real-', esReal }
    : { nombre: 'Control', prefijoArchivo: 'control-', esReal };
}
