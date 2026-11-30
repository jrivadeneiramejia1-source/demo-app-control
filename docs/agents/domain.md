# Documentos del dominio

Cómo deben leer las skills de ingeniería la documentación del dominio de este repo.

## Antes de explorar, leer

- **`GLOSSARY.md`** en la raíz del repo (las palabras de la app: Jefe, Gerente, Bodega, artículo, traslado, compra, pedido de material, etc.).
- **`docs/adr/`**: las decisiones que tocan la parte en la que se va a trabajar.
- Además, lo que ya tiene el repo: `CLAUDE.md` (reglas), `DESIGN.md` (diseño), `GUIA-DE-LA-APP.md`, `SEGURIDAD.md`, `SIGUIENTE.md` y `.planes/`.

Si `GLOSSARY.md` o `docs/adr/` no existen, **seguir sin decir nada**. No proponer crearlos de entrada: `/domain-modeling` (desde `/grill-with-docs` o `/improve-codebase-architecture`) los crea cuando de verdad se acuerda una palabra o una decisión.

## Estructura

Repo de un solo contexto:

```
/
├── GLOSSARY.md
├── docs/adr/
│   └── 0001-<decisión>.md
└── (código de la app en la raíz)
```

## Usar las palabras del glosario

Al nombrar algo del dominio (título de un issue, una propuesta, el nombre de una prueba), usar la palabra como está en `GLOSSARY.md`, en español, y no sinónimos que el glosario evita.

Si la palabra no está en el glosario: o se está inventando lenguaje que la app no usa (pensarlo de nuevo), o falta de verdad (anotarlo para `/domain-modeling`).

## Avisar si algo choca con un ADR

Si lo que se propone contradice un ADR, decirlo claramente en vez de pasarlo por encima:

> _Choca con ADR-0003 (las 3 bodegas fijas), pero vale la pena revisarlo porque…_
