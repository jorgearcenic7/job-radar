# Diseño de Job Radar

La persona viene a decidir rápido si una oferta merece su tiempo. Todo lo demás
se aparta: sin portada de bienvenida, sin cifras decorativas.

## Reglas

- **Las ofertas, primero.** En el móvil, la primera se ve sin desplazarse.
- **Un color de acción.** El verde marca lo pulsable principal y lo seleccionado. El
  resto son neutros. Ámbar, solo para avisos; rojo, solo para errores.
- **Una acción principal por zona** (`btn btn-primary`). Las demás son `btn` o
  `btn-quiet`.
- **Toda la fila abre la oferta.** Los botones de una fila hacen otra cosa.
- **Una navegación.** Cabecera en el ordenador; con la sesión abierta, barra inferior
  en el móvil.
- **Palabras corrientes.** «Encaja en parte», no «Stretch». Un botón dice lo que hace.
- **Sin adornos de plantilla:** ni rótulos en mayúsculas sobre los títulos, ni tarjetas
  de estadísticas, ni datos encadenados con puntos.

## Medidas

| | |
| --- | --- |
| Letra | Geist. Títulos 26 y 18 px; texto 14 a 16 px; mínimo 12 px |
| Zona pulsable | 44 px; 40 px en las opciones de filtro |
| Esquinas | 14 px tarjetas, 10 px botones y campos, 6 px etiquetas |
| Ancho | 72 rem de página; 70 caracteres en textos largos |
| Colores | Variables `--color-*` de `web/src/app/globals.css` |

Las piezas compartidas están en `globals.css`, dentro de `@layer components`. Un
estilo propio de una página va en su hoja (`web/src/app/ats/ats.css`).

## Comprobaciones

- 390 px de ancho sin desplazamiento horizontal.
- Contraste AA, foco visible y todo utilizable con teclado.
- Sin estilos en línea: la CSP los bloquea.
