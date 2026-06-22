# Dashboard Indicadores RESITER para Netlify

Este proyecto es un dashboard en JavaScript para consultar y alimentar indicadores mes a mes por año. Está preparado para Netlify gratis usando:

- Frontend estático: HTML, CSS y JS puro.
- Login con contraseña validada en Netlify Function.
- Guardado del JSON en Netlify Blobs.
- Exportación e importación manual de respaldo en JSON.
- Importación masiva desde Excel `.xlsx` usando la plantilla `datos-falsos-indicadores-resiter.xlsx`.

## Estructura

```txt
index.html
assets/app.js
assets/styles.css
data/dashboard-data.json
netlify/functions/login.mjs
netlify/functions/data.mjs
netlify/functions/_shared/auth.mjs
netlify.toml
package.json
```

## Indicadores incluidos

El JSON inicial fue armado con los indicadores del Excel entregado. Incluye los indicadores mensuales y el indicador trimestral que aparece en la hoja maestra.

## Probar local

1. Instala Node.js.
2. Abre una terminal en esta carpeta.
3. Instala dependencias:

```bash
npm install
```

4. Crea un archivo `.env` basado en `.env.example`:

```bash
ADMIN_PASS=TuClaveSegura
SESSION_SECRET=UnaCadenaLargaDificilDeAdivinar
```

5. Ejecuta:

```bash
npm run dev
```

6. Entra a la URL que muestre Netlify CLI e inicia sesión con `ADMIN_PASS`.

## Publicar en Netlify

1. Sube esta carpeta a un repositorio de GitHub.
2. En Netlify, crea un nuevo sitio conectado al repositorio.
3. Configura estas variables de entorno:
   - `ADMIN_PASS`: contraseña del panel.
   - `SESSION_SECRET`: secreto largo para firmar sesiones.
4. Deploy.

## Uso diario

1. Inicia sesión.
2. Selecciona año y mes.
3. Alimenta el indicador con porcentaje directo o con numerador y denominador.
4. Presiona **Aplicar al mes seleccionado**.
5. Presiona **Guardar cambios**.
6. Usa **Exportar JSON** como copia de seguridad.

## Importar Excel

El panel acepta un Excel con columnas como las de la plantilla de prueba:

- `Año`
- `Mes_Num` o `Mes`
- `Indicador_ID`
- `% Cumplimiento`
- `Numerador`
- `Denominador`
- `Observación`

Para importar, entra al panel y presiona **Importar Excel**. Después de cargar el archivo, revisa los datos en pantalla. El panel guardará los registros importados.

Nota: el lector de Excel usa una librería JavaScript cargada por CDN. Si trabajas sin internet, importa JSON o descarga esa librería y guárdala localmente en el proyecto.

## Nota de seguridad

No guardes contraseñas dentro de `app.js`, `index.html` o `dashboard-data.json`, porque esos archivos quedan públicos al publicar un sitio estático. La contraseña se valida en `netlify/functions/login.mjs` usando una variable de entorno privada.
