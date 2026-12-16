// Revisión del código con ESLint (npm run lint).
import js from '@eslint/js';
import globals from 'globals';

const compartidos = { ico: 'readonly', llenarIconos: 'readonly', UI: 'readonly', Combo: 'readonly', nube: 'readonly', Push: 'readonly', XLSX: 'readonly', Codigos: 'readonly', Camara: 'readonly', DEMO: 'readonly', DatosDemo: 'readonly', Informes: 'readonly', Detalle: 'readonly', Cuadre: 'readonly', Consultar: 'readonly', Semanal: 'readonly' };
const reglas = {
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-control-regex': 'off',
  'no-misleading-character-class': 'off'
};

export default [
  { ignores: ['node_modules/**', 'lib/**', 'capturas/**', '_revisar/**','pruebas/firebase-*.js'] },
  js.configs.recommended,
  {
    files: ['*.js'],
    ignores: ['eslint.config.js', 'lista-pedido.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: { ...globals.browser, ...compartidos } },
    rules: reglas
  },
  {
    files: ['sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } }
  },
  {
    files: ['avisos/**/*.js', 'agente/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.serviceworker } },
    rules: reglas
  },
  {
    files: ['automatizaciones/**/*.gs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: {
        ...globals.es2023,
        console: 'readonly',
        UrlFetchApp: 'readonly',
        GmailApp: 'readonly',
        MailApp: 'readonly',
        SpreadsheetApp: 'readonly',
        DriveApp: 'readonly',
        PropertiesService: 'readonly',
        Utilities: 'readonly',
        Session: 'readonly',
        ScriptApp: 'readonly',
        LockService: 'readonly',
        Logger: 'readonly'
      }
    },
    rules: {
      ...reglas,
      'no-unused-vars': ['error', {
        args: 'none',
        caughtErrors: 'none',
        varsIgnorePattern: '^(enviarCorreos|recordatoriosDiarios|resumenSemanal|alertaPresupuesto|copiarASheets|probarTodo|instalar|desinstalar|_)$'
      }]
    }
  },
  {
    files: ['automatizaciones/n8n/**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } },
    rules: reglas
  },
  {
    files: ['pruebas/**/*.mjs', 'eslint.config.js', 'lista-pedido.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser, axe: 'readonly' } },
    rules: { ...reglas, 'no-unused-vars': 'off' }
  }
];
